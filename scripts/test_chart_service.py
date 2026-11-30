#!/usr/bin/env python3
"""Render tests for the Service helm/frontend renders.

WHY: a template that writes `annotations:` and only fills it inside a `with` renders a NULL
metadata.annotations when the value is empty (the default is {}). A chart tool that keeps the null
key then strips the annotations a cloud provider adds to the Service (on GKE cloud.google.com/neg,
networking.gke.io/target-pool), the provider puts them back, and the release self-heals in a loop.
So the key must be ABSENT, not null, when there is nothing to put in it:

- default values: metadata has no `annotations` key at all;
- `service.annotations` set: the Service carries exactly those annotations.

USAGE: `python3 scripts/test_chart_service.py` (needs helm and pyyaml). CI: .github/workflows/chart-render.yaml.
"""
import pathlib
import shutil
import subprocess
import tempfile
import unittest

import yaml

ROOT = pathlib.Path(__file__).resolve().parents[1]
CHART = ROOT / "helm" / "frontend"


class ChartService(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Chart.yaml carries the release workflow's placeholders, which helm refuses; render a copy.
        cls.tmp = pathlib.Path(tempfile.mkdtemp())
        cls.chart = cls.tmp / "frontend"
        shutil.copytree(CHART, cls.chart)
        chart_yaml = cls.chart / "Chart.yaml"
        chart_yaml.write_text(chart_yaml.read_text().replace("CHART_VERSION", "0.0.0").replace("APP_VERSION", "0.0.0"))

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def service(self, values):
        args = ["helm", "template", "smoke", str(self.chart), "--namespace", "krateo-system"]
        if values is not None:
            values_file = self.tmp / "values.yaml"
            values_file.write_text(yaml.safe_dump(values))
            args += ["-f", str(values_file)]
        done = subprocess.run(args, capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, f"helm template failed: {done.stderr}")
        services = [d for d in yaml.safe_load_all(done.stdout) if d and d.get("kind") == "Service"]
        self.assertEqual(len(services), 1, "expected exactly one Service")
        return services[0]

    def test_default_values_render_no_annotations_key(self):
        # `in`, not `.get() is None`: a null value and an absent key are different things to a
        # chart tool, and only the absent one is correct.
        self.assertNotIn("annotations", self.service(None)["metadata"])

    def test_empty_annotations_render_no_annotations_key(self):
        self.assertNotIn("annotations", self.service({"service": {"annotations": {}}})["metadata"])

    def test_set_annotations_are_rendered(self):
        want = {"example.com/a": "1", "example.com/b": "two"}
        self.assertEqual(self.service({"service": {"annotations": want}})["metadata"]["annotations"], want)


if __name__ == "__main__":
    unittest.main()
