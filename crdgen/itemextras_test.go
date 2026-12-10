package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	apiextensions "k8s.io/apiextensions-apiserver/pkg/apis/apiextensions"
	apiextensionsv1 "k8s.io/apiextensions-apiserver/pkg/apis/apiextensions/v1"
	structuralschema "k8s.io/apiextensions-apiserver/pkg/apiserver/schema"
	"k8s.io/apiextensions-apiserver/pkg/apiserver/schema/pruning"
	"k8s.io/apiextensions-apiserver/pkg/apiserver/validation"
	"k8s.io/apimachinery/pkg/util/validation/field"
	"sigs.k8s.io/yaml"
)

// A resourcesRefs item, and a resourcesRefsTemplate template, may carry `extras` (snowplow #1792): an
// object of strings. The widget CRDs are strict, so the apiserver PRUNES a field the schema does not
// declare, silently: the CR is admitted, the extras are gone, and every item then reads the same cell.
// And a value that is not a string must be refused, not coerced.
//
// This asks the question the apiserver asks, of every CRD the chart ships: prune, then validate.
func TestEveryWidgetCRDKeepsAndChecksItemExtras(t *testing.T) {
	files, err := filepath.Glob(filepath.Join("..", "helm", "frontend-crds", "templates", "*.crd.yaml"))
	if err != nil || len(files) == 0 {
		t.Fatalf("no widget CRDs found (err %v): the test would pass vacuously", err)
	}
	for _, file := range files {
		raw, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		var crd apiextensionsv1.CustomResourceDefinition
		if err := yaml.Unmarshal([]byte(strings.ReplaceAll(string(raw), "CHART_VERSION", "0.0.0")), &crd); err != nil {
			t.Fatalf("%s: %v", file, err)
		}
		version := crd.Spec.Versions[0]
		var internal apiextensions.JSONSchemaProps
		if err := apiextensionsv1.Convert_v1_JSONSchemaProps_To_apiextensions_JSONSchemaProps(version.Schema.OpenAPIV3Schema, &internal, nil); err != nil {
			t.Fatalf("%s: %v", file, err)
		}
		structural, err := structuralschema.NewStructural(&internal)
		if err != nil {
			t.Fatalf("%s: %v", file, err)
		}
		validator, _, err := validation.NewSchemaValidator(&internal)
		if err != nil {
			t.Fatalf("%s: %v", file, err)
		}
		props := version.Schema.OpenAPIV3Schema.Properties["spec"].Properties
		if _, ok := props["resourcesRefs"]; !ok {
			continue // a widget that holds no children
		}

		cr := func(extras any) map[string]any {
			return map[string]any{
				"apiVersion": crd.Spec.Group + "/" + version.Name,
				"kind":       crd.Spec.Names.Kind,
				"spec": map[string]any{
					"resourcesRefs": map[string]any{"items": []any{map[string]any{"id": "a", "extras": extras}}},
					"resourcesRefsTemplate": []any{map[string]any{
						"iterator": "${ .x }",
						"template": map[string]any{"id": "b", "extras": extras},
					}},
				},
			}
		}

		kept := cr(map[string]any{"currency": "EUR", "tier": "${ .tier }"})
		pruning.Prune(kept, structural, true)
		spec := kept["spec"].(map[string]any)
		item := spec["resourcesRefs"].(map[string]any)["items"].([]any)[0].(map[string]any)
		tmpl := spec["resourcesRefsTemplate"].([]any)[0].(map[string]any)["template"].(map[string]any)
		for where, got := range map[string]any{"items[]": item["extras"], "template": tmpl["extras"]} {
			if m, ok := got.(map[string]any); !ok || m["currency"] != "EUR" || m["tier"] != "${ .tier }" {
				t.Errorf("%s: extras on %s did not survive pruning: %#v", file, where, got)
			}
		}
		if errs := refsErrors(validation.ValidateCustomResource(nil, kept, validator)); len(errs) > 0 {
			t.Errorf("%s: a CR with string extras was refused: %v", file, errs)
		}

		for name, bad := range map[string]any{"number": map[string]any{"limit": 5}, "object": map[string]any{"k": map[string]any{"n": "v"}}, "not an object": "EUR"} {
			cr := cr(bad)
			errs := refsErrors(validation.ValidateCustomResource(nil, cr, validator))
			// Both places refuse it: one error under resourcesRefs.items and one under the template.
			if len(errs) != 2 {
				t.Errorf("%s: extras that are a %s: want 2 refusals (item, template), got %v", file, name, errs)
			}
		}
	}
}

// refsErrors keeps what the schema says about the refs. A bare CR has no widgetData, which most kinds
// require: that is not what is asked here.
func refsErrors(all field.ErrorList) []string {
	var out []string
	for _, err := range all {
		if strings.Contains(err.Field, "resourcesRefs") {
			out = append(out, err.Error())
		}
	}
	return out
}
