#!/usr/bin/env python3
"""Render tests for the namespace of the assistants (frontend `agentNamespace`, builder-gate `remoteMCPServer.namespace`).

- default identity: with neither value set, every document of both charts is BYTE-IDENTICAL to the chart at BASE_REF
  (default origin/main), with the agent gateway off and on and with the preview sandbox on;
- frontend, value set: config.json carries `/api/a2a/<value>/<agentName>` under both names with the gateway on, and the
  container gets FRONTEND_AGENT_NAMESPACE; nothing else changes;
- builder-gate, value set: only the RemoteMCPServer moves; its url stays the gate's own Service in the release namespace;
- schema: a value that is not a namespace name is refused at render time.

USAGE: `python3 scripts/test_chart_agent_namespace.py` (needs helm, git and pyyaml). CI: .github/workflows/chart-render.yaml.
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
BASE_REF = os.environ.get("BASE_REF", "origin/main")
GATEWAY = {"agentgateway": {"enabled": True}, "config": {"AUTOPILOT_API_BASE_URL": "https://gw.example"}}
INVALID = ["a;b", "Krateo", "-a", "a-", "a.b", "a b", "a\nb", "a" * 64]
GATE = {"instances": [{"name": "a", "builders": ["b1"]}]}


def stamp(chart):
    f = chart / "Chart.yaml"
    f.write_text(f.read_text().replace("CHART_VERSION", "0.0.0").replace("APP_VERSION", "0.0.0"))


class AgentNamespace(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = pathlib.Path(tempfile.mkdtemp())
        base = cls.tmp / "base"
        base.mkdir()
        tar = subprocess.run(["git", "-C", str(ROOT), "archive", BASE_REF, "helm"], capture_output=True)
        if tar.returncode != 0:
            raise RuntimeError(f"cannot read helm/ at {BASE_REF}: {tar.stderr.decode()}")
        subprocess.run(["tar", "-x", "-C", str(base)], input=tar.stdout, check=True)
        shutil.copytree(ROOT / "helm", cls.tmp / "head" / "helm")
        for side in ("base", "head"):
            for name in ("frontend", "builder-gate"):
                stamp(cls.tmp / side / "helm" / name)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def helm(self, side, chart, values):
        vf = self.tmp / "values.yaml"
        vf.write_text(yaml.safe_dump(values))
        return subprocess.run(["helm", "template", "smoke", str(self.tmp / side / "helm" / chart),
                               "--namespace", "krateo-system", "-f", str(vf)], capture_output=True, text=True)

    def render(self, side, chart, values):
        done = self.helm(side, chart, values)
        self.assertEqual(done.returncode, 0, f"helm template failed: {done.stderr}")
        docs = [d for d in yaml.safe_load_all(done.stdout) if d]
        self.assertGreater(len(docs), 1, "nothing rendered")
        return done.stdout, {(d["kind"], d["metadata"]["name"]): d for d in docs}

    def test_default_render_is_identical_to_base(self):
        cases = [("frontend", {}), ("frontend", GATEWAY), ("frontend", {"previewSandbox": {"enabled": True}}),
                 ("frontend", {"agentNamespace": ""}), ("builder-gate", GATE),
                 ("builder-gate", {**GATE, "remoteMCPServer": {"namespace": ""}})]
        for chart, values in cases:
            with self.subTest(chart=chart, values=values):
                base_values = {k: v for k, v in values.items() if k != "agentNamespace"}
                if chart == "builder-gate":
                    base_values = GATE
                self.assertEqual(self.render("head", chart, values)[0], self.render("base", chart, base_values)[0])

    def test_frontend_with_the_gateway(self):
        _, before = self.render("head", "frontend", GATEWAY)
        _, after = self.render("head", "frontend", {**GATEWAY, "agentNamespace": "krateo-assistants"})
        changed = sorted(k[0] for k in before if before[k] != after[k])
        self.assertEqual(changed, ["ConfigMap", "Deployment"])
        api = next(json.loads(d["data"]["config.json"])["api"] for d in after.values()
                   if d["kind"] == "ConfigMap" and "config.json" in d.get("data", {}))
        for key in ("AGENTIKO_API_BASE_URL", "AUTOPILOT_API_BASE_URL"):
            self.assertEqual(api[key], "https://gw.example/api/a2a/krateo-assistants/agentiko")
        env = next(d for d in after.values() if d["kind"] == "Deployment")["spec"]["template"]["spec"]["containers"][0]["env"]
        self.assertIn({"name": "FRONTEND_AGENT_NAMESPACE", "value": "krateo-assistants"}, env)

    def test_frontend_without_the_gateway_only_sets_the_variable(self):
        _, before = self.render("head", "frontend", {})
        _, after = self.render("head", "frontend", {"agentNamespace": "krateo-assistants"})
        self.assertEqual(sorted(k[0] for k in before if before[k] != after[k]), ["Deployment"])

    def test_builder_gate_moves_only_the_remote_mcp_server(self):
        _, before = self.render("head", "builder-gate", GATE)
        _, after = self.render("head", "builder-gate", {**GATE, "remoteMCPServer": {"namespace": "krateo-assistants"}})
        self.assertEqual(sorted(k[0] for k in before if before[k] != after[k]), ["RemoteMCPServer"])
        server = next(d for d in after.values() if d["kind"] == "RemoteMCPServer")
        self.assertEqual(server["metadata"]["namespace"], "krateo-assistants")
        self.assertEqual(server["spec"]["url"], "http://builder-gate-a.krateo-system:8080/mcp")

    def test_invalid_names_are_refused(self):
        for name in INVALID:
            for chart, values in (("frontend", {"agentNamespace": name}),
                                  ("builder-gate", {**GATE, "remoteMCPServer": {"namespace": name}})):
                with self.subTest(chart=chart, name=name):
                    done = self.helm("head", chart, values)
                    self.assertNotEqual(done.returncode, 0, "rendered an invalid namespace name")


if __name__ == "__main__":
    unittest.main()
