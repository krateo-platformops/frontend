#!/usr/bin/env python3
"""Render tests for helm/builder-gate's per-instance `remoteMCPServerUrl`.

WHY: each instance's RemoteMCPServer may point at a front (an agentgateway) instead of the gate's
own Service, so tool RBAC and access logs apply. The knob is optional, and an install that does not
set it must be untouched:

- default identity: instances that do not set the key render BYTE-IDENTICAL to the chart at the base
  ref (BASE_REF, default origin/main) with the same values;
- override: an instance that sets the key gets exactly that spec.url, a sibling without it keeps
  http://<name>.<namespace>:8080/mcp;
- schema: "" passes, a non-http(s) value is refused, and an unknown instance key is still refused.

USAGE: `python3 scripts/test_chart_builder_gate.py` (needs helm, git and pyyaml). The base ref must be
fetched (CI: .github/workflows/chart-render.yaml). CI: chart-render.
"""
import json
import os
import pathlib
import shutil
import subprocess
import tempfile
import unittest

import yaml

ROOT = pathlib.Path(__file__).resolve().parents[1]
CHART_REL = "helm/builder-gate"
BASE_REF = os.environ.get("BASE_REF", "origin/main")
FRONT = "http://builder-gate-x-front.krateo-system:8080/mcp"


def stamp(chart):
    # Chart.yaml carries the release workflow's placeholder, which helm refuses.
    f = chart / "Chart.yaml"
    f.write_text(f.read_text().replace("CHART_VERSION", "0.0.0"))


class BuilderGate(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = pathlib.Path(tempfile.mkdtemp())
        cls.chart = cls.tmp / "head" / "builder-gate"
        shutil.copytree(ROOT / CHART_REL, cls.chart)
        stamp(cls.chart)
        # The base chart, read from git, never from the working tree.
        cls.base = cls.tmp / "base" / "builder-gate"
        cls.base.parent.mkdir()
        tar = subprocess.run(["git", "-C", str(ROOT), "archive", BASE_REF, CHART_REL],
                             capture_output=True)
        if tar.returncode != 0:
            raise RuntimeError(f"cannot read {CHART_REL} at {BASE_REF}: {tar.stderr.decode()}")
        subprocess.run(["tar", "-x", "-C", str(cls.base.parent)], input=tar.stdout, check=True)
        shutil.move(str(cls.base.parent / CHART_REL), str(cls.base))
        stamp(cls.base)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def helm(self, chart, instances, extra=None, flags=()):
        vf = self.tmp / "values.yaml"
        vf.write_text(yaml.safe_dump({"instances": instances, **(extra or {})}))
        return subprocess.run(
            ["helm", "template", "smoke", str(chart), "--namespace", "krateo-system", "-f", str(vf), *flags],
            capture_output=True, text=True)

    def render(self, instances):
        done = self.helm(self.chart, instances)
        self.assertEqual(done.returncode, 0, f"helm template failed: {done.stderr}")
        return done.stdout

    def urls(self, out):
        return {d["metadata"]["name"]: d["spec"]["url"]
                for d in yaml.safe_load_all(out) if d and d.get("kind") == "RemoteMCPServer"}

    def test_default_render_is_identical_to_base(self):
        instances = [{"name": "a", "builders": ["b1"]}, {"name": "c", "builders": ["b2", "b3"]}]
        base = self.helm(self.base, instances)
        self.assertEqual(base.returncode, 0, f"base render failed: {base.stderr}")
        self.assertEqual(self.render(instances), base.stdout)

    def test_declared_api_version_without_a_cluster_renders(self):
        # What the release gate does: declare the Builder API version the chart's literal `Has` names. There is no
        # cluster behind `helm template`, so every lookup is empty and the existence assert must stay off.
        instances = [{"name": "portal-builder", "builders": ["portal-builder"]}]
        done = self.helm(self.chart, instances, flags=["--api-versions", "builders.templates.krateo.io/v1alpha1"])
        self.assertEqual(done.returncode, 0, f"a declared API version with no cluster must render: {done.stderr}")
        self.assertIn("kind: Deployment", done.stdout)

    def test_declared_api_version_render_matches_the_undeclared_one(self):
        instances = [{"name": "a", "builders": ["b1"]}]
        declared = self.helm(self.chart, instances, flags=["--api-versions", "builders.templates.krateo.io/v1alpha1"])
        self.assertEqual(declared.stdout, self.render(instances))

    def test_override_and_sibling_default(self):
        out = self.render([
            {"name": "x", "builders": ["b"], "remoteMCPServerUrl": FRONT},
            {"name": "sibling", "builders": ["b"]},
        ])
        self.assertEqual(self.urls(out), {
            "builder-gate-x": FRONT,
            "builder-gate-sibling": "http://builder-gate-sibling.krateo-system:8080/mcp",
        })

    def test_empty_string_is_the_default(self):
        out = self.render([{"name": "x", "builders": ["b"], "remoteMCPServerUrl": ""}])
        self.assertEqual(self.urls(out), {"builder-gate-x": "http://builder-gate-x.krateo-system:8080/mcp"})

    def test_disabled_remote_mcp_server_ignores_the_url(self):
        inst = [{"name": "x", "builders": ["b"], "remoteMCPServerUrl": FRONT}]
        done = self.helm(self.chart, inst, {"remoteMCPServer": {"enabled": False}})
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(self.urls(done.stdout), {})
        self.assertIn("kind: Deployment", done.stdout)

    def test_key_is_not_required(self):
        done = self.helm(self.chart, [{"name": "x", "builders": ["b"]}])
        self.assertEqual(done.returncode, 0, done.stderr)
        schema = json.loads((ROOT / CHART_REL / "values.schema.json").read_text())
        self.assertNotIn("remoteMCPServerUrl", schema["properties"]["instances"]["items"]["required"])

    def test_schema(self):
        for bad in ("ftp://x", "not-a-url", "http://"):
            done = self.helm(self.chart, [{"name": "x", "builders": ["b"], "remoteMCPServerUrl": bad}])
            self.assertNotEqual(done.returncode, 0, f"{bad!r} must be refused")
            self.assertIn("remoteMCPServerUrl", done.stderr)
        done = self.helm(self.chart, [{"name": "x", "builders": ["b"], "remoteMCPServerUrlz": FRONT}])
        self.assertNotEqual(done.returncode, 0, "an unknown instance key must still be refused")


if __name__ == "__main__":
    unittest.main()
