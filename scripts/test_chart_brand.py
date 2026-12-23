#!/usr/bin/env python3
"""Render tests for the saved-brand volume of helm/frontend.

WHY: the brand an administrator saves in Settings lives in the portal's own `portal-brand` ConfigMap, and the frontend
reads it as /config/brand.json (ui/nginx.conf, ui/src/context/brandJson.ts). The chart is what mounts it, so these
render the real chart with `helm template` and read the Deployment, which is what a cluster receives:

- the ConfigMap is mounted as an OPTIONAL volume (a pod starts without it), read-only, as a DIRECTORY at /app/brand
  (never a subPath: a subPath mount does not follow a changed ConfigMap);
- the name is `portal-brand` by default and `brandConfigMapName` when set;
- the chart does not create it: the portal chart ships it, empty, and Settings is its only writer;
- the schema refuses a name that is not a ConfigMap name.

USAGE: `python3 scripts/test_chart_brand.py` (needs helm and pyyaml). CI: .github/workflows/chart-render.yaml.
"""
import pathlib
import shutil
import subprocess
import tempfile
import unittest

import yaml

ROOT = pathlib.Path(__file__).resolve().parents[1]
CHART = ROOT / "helm" / "frontend"


class ChartBrand(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = pathlib.Path(tempfile.mkdtemp())
        cls.chart = cls.tmp / "frontend"
        shutil.copytree(CHART, cls.chart)
        chart_yaml = cls.chart / "Chart.yaml"
        chart_yaml.write_text(chart_yaml.read_text().replace("CHART_VERSION", "0.0.0").replace("APP_VERSION", "0.0.0"))

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def render(self, values=None):
        args = ["helm", "template", "smoke", str(self.chart), "--namespace", "krateo-system"]
        if values is not None:
            values_file = self.tmp / "values.yaml"
            values_file.write_text(yaml.safe_dump(values))
            args += ["-f", str(values_file)]
        done = subprocess.run(args, capture_output=True, text=True)
        return done.returncode, done.stdout, done.stderr

    def deployment(self, values=None):
        code, out, err = self.render(values)
        self.assertEqual(code, 0, f"helm template failed: {err}")
        found = [d for d in yaml.safe_load_all(out) if d and d.get("kind") == "Deployment"]
        self.assertEqual(len(found), 1, "expected exactly one Deployment")
        return found[0]

    def test_the_saved_brand_is_an_optional_read_only_directory_mount(self):
        spec = self.deployment()["spec"]["template"]["spec"]
        volume = next(v for v in spec["volumes"] if v["name"] == "brand-volume")
        self.assertEqual(volume["configMap"]["name"], "portal-brand")
        self.assertIs(volume["configMap"]["optional"], True)
        mount = next(m for m in spec["containers"][0]["volumeMounts"] if m["name"] == "brand-volume")
        self.assertEqual(mount["mountPath"], "/app/brand")
        self.assertIs(mount["readOnly"], True)
        self.assertNotIn("subPath", mount)

    def test_config_json_is_still_mounted_where_it_was(self):
        spec = self.deployment()["spec"]["template"]["spec"]
        mount = next(m for m in spec["containers"][0]["volumeMounts"] if m["name"] == "config-volume")
        self.assertEqual(mount["mountPath"], "/app/config")

    def test_the_name_is_the_value_when_set(self):
        spec = self.deployment({"brandConfigMapName": "tenant-brand"})["spec"]["template"]["spec"]
        volume = next(v for v in spec["volumes"] if v["name"] == "brand-volume")
        self.assertEqual(volume["configMap"]["name"], "tenant-brand")

    def test_the_chart_does_not_create_it(self):
        code, out, err = self.render()
        self.assertEqual(code, 0, err)
        names = [d["metadata"]["name"] for d in yaml.safe_load_all(out) if d and d.get("kind") == "ConfigMap"]
        self.assertNotIn("portal-brand", names)

    def test_schema_refuses_a_name_that_is_not_a_configmap_name(self):
        for bad in ["", "Portal-Brand", "portal_brand", "-brand", "a" * 254]:
            code, _, _ = self.render({"brandConfigMapName": bad})
            self.assertNotEqual(code, 0, f"schema admitted brandConfigMapName {bad!r}")


if __name__ == "__main__":
    unittest.main()
