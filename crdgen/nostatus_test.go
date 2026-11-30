package main

import (
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"sigs.k8s.io/yaml"
)

// A CRD manifest must not carry `status`: it is owned by the apiserver, and the generator used to
// emit `{acceptedNames: {kind: ”, plural: ”}, conditions: null, storedVersions: null}` on every
// widget CRD. helm keeps rendered null maps through its three-way diff, so those nulls made the
// chart a perpetual diff for anything that re-applies it.
//
// Reads the chart's templates and the generator's output directory, like TestNoRequiredPropertyIsUndefined,
// because the committed chart is what ships and the generated tree is what the next release proposes.
// The chart carries no helm directives in templates/, so the files parse as plain YAML.
func TestNoStatusAndNoNullsInCRDs(t *testing.T) {
	roots := map[string]int{
		filepath.Join("..", "helm", "frontend-crds", "templates"): 53,
		filepath.Join("..", "ui", "scripts", "generated-crds"):    0, // absent unless generated
	}
	for root, want := range roots {
		n := 0
		err := filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				if os.IsNotExist(err) {
					return fs.SkipDir
				}
				return err
			}
			if d.IsDir() || !strings.HasSuffix(path, ".yaml") {
				return nil
			}
			raw, err := os.ReadFile(path)
			if err != nil {
				return err
			}
			var doc map[string]any
			if err := yaml.Unmarshal(raw, &doc); err != nil {
				t.Errorf("%s: %v", path, err)
				return nil
			}
			n++
			if _, ok := doc["status"]; ok {
				t.Errorf("%s: carries a top-level `status`, which the apiserver owns", path)
			}
			if p, found := findNull(doc, ""); found {
				t.Errorf("%s: null value at %s", path, p)
			}
			return nil
		})
		if err != nil {
			t.Fatalf("walking %s: %v", root, err)
		}
		// A guard on the guard: an empty walk would pass having checked nothing.
		if want > 0 && n != want {
			t.Errorf("%s: checked %d manifests, expected %d", root, n, want)
		}
	}
}

func findNull(v any, path string) (string, bool) {
	switch x := v.(type) {
	case nil:
		return path, true
	case map[string]any:
		for k, c := range x {
			if p, ok := findNull(c, path+"."+k); ok {
				return p, true
			}
		}
	case []any:
		for _, c := range x {
			if p, ok := findNull(c, path+"[]"); ok {
				return p, true
			}
		}
	}
	return "", false
}
