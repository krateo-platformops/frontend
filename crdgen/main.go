package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/krateo-platformops/plumbing/crdgen"
	"sigs.k8s.io/yaml"
)

const (
	widgetsGroup = "widgets.templates.krateo.io"

	// A widget's `status` is whatever its data source resolved to, so the CRD cannot describe it
	// and must not prune it. This is the one place preserve-unknown is correct for a widget CRD:
	// `spec` stays strict (an undeclared key there is a mistake worth refusing), `status` stays open.
	statusSchema = `{"type": "object", "additionalProperties": true,"x-kubernetes-preserve-unknown-fields": true}`
)

func main() {
	out := flag.String("out", "", "where to write the CRD (default: <schema-dir>/<name>.crd.yaml)")
	flag.Usage = func() {
		fmt.Fprintf(flag.CommandLine.Output(), `gencrd — generate a Krateo widget CRD from a widget JSON schema

usage:
  gencrd [-out FILE] PATH/TO/Widget.schema.json

The CRD is validated by the apiserver's own structural check before it is written, so a
generation that succeeds cannot produce a CRD the apiserver would reject.
`)
		flag.PrintDefaults()
	}
	flag.Parse()

	if flag.NArg() != 1 {
		flag.Usage()
		// 64 is EX_USAGE. A usage error must not share an exit code with a generation failure:
		// a caller that treats any non-zero as "the schema is bad" would report the wrong thing.
		os.Exit(64)
	}

	if err := run(flag.Arg(0), *out); err != nil {
		fmt.Fprintf(os.Stderr, "gencrd: %v\n", err)
		os.Exit(1)
	}
}

func run(schemaPath, outPath string) error {
	content, err := os.ReadFile(schemaPath)
	if err != nil {
		return err
	}

	var src map[string]any
	// UseNumber so an integer bound (maxLength, minimum) survives as written rather than becoming
	// a float64 and re-marshalling as 1e+06, which the apiserver rejects for an integer field.
	dec := json.NewDecoder(strings.NewReader(string(content)))
	dec.UseNumber()
	if err := dec.Decode(&src); err != nil {
		return fmt.Errorf("%s: %w", schemaPath, err)
	}

	kind, version, err := kindAndVersion(src)
	if err != nil {
		return fmt.Errorf("%s: %w", schemaPath, err)
	}
	if kind == "" {
		return fmt.Errorf("%s: no Kind — properties.kind needs a `default`", schemaPath)
	}

	spec, err := specSchema(src)
	if err != nil {
		return fmt.Errorf("%s: %w", schemaPath, err)
	}
	if err := narrowResources(spec, declaredResources(src)); err != nil {
		return fmt.Errorf("%s: %w", schemaPath, err)
	}

	specJSON, err := json.Marshal(spec)
	if err != nil {
		return fmt.Errorf("%s: re-encoding the spec schema: %w", schemaPath, err)
	}

	crd, err := crdgen.Generate(crdgen.Options{
		Group:        widgetsGroup,
		Version:      version,
		Kind:         kind,
		Categories:   []string{"widgets", "krateo"},
		SpecSchema:   specJSON,
		StatusSchema: []byte(statusSchema),
	})
	if err != nil {
		return fmt.Errorf("%s: %w", schemaPath, err)
	}
	// crdgen returns the error from the apiserver's validator, so reaching here means the CRD is
	// one the apiserver accepts. An empty result would therefore be a library change, not a bad
	// schema — check it rather than writing a file that would apply as nothing.
	if len(crd) == 0 {
		return fmt.Errorf("%s: crdgen returned no error and no CRD", schemaPath)
	}

	crd, err = withoutStatus(crd)
	if err != nil {
		return fmt.Errorf("%s: %w", schemaPath, err)
	}

	if outPath == "" {
		base := filepath.Base(schemaPath)
		base = strings.TrimSuffix(base, filepath.Ext(base))
		outPath = filepath.Join(filepath.Dir(schemaPath), base+".crd.yaml")
	}
	if dir := filepath.Dir(outPath); dir != "" {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return err
		}
	}
	return os.WriteFile(outPath, crd, 0o644)
}

// withoutStatus removes the top-level `status` of a generated CRD.
//
// A CRD's `status` belongs to the apiserver (acceptedNames, conditions, storedVersions). crdgen
// serialises the whole apiextensions object, whose Status field has no omitempty, so every CRD it
// returns carries
//
//	status: {acceptedNames: {kind: '', plural: ''}, conditions: null, storedVersions: null}
//
// Nothing reads it, and the nulls in it are not harmless: helm keeps rendered null maps through its
// three-way diff, which turns a chart carrying them into a perpetual diff. The document is parsed
// and re-encoded rather than edited as text, so what is removed is the key and nothing else.
func withoutStatus(crd []byte) ([]byte, error) {
	var doc map[string]any
	if err := yaml.Unmarshal(crd, &doc); err != nil {
		return nil, fmt.Errorf("parsing the generated CRD: %w", err)
	}
	delete(doc, "status")
	out, err := yaml.Marshal(doc)
	if err != nil {
		return nil, fmt.Errorf("re-encoding the generated CRD: %w", err)
	}
	return append([]byte("---\n"), out...), nil
}
