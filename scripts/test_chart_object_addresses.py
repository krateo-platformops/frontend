#!/usr/bin/env python3
"""Render test for where the frontend chart's default addresses point: each one names the namespace of the chart that creates the object.

WHY: TENANT_CREDIT named krateo-system while the tenant-trial RESTAction is created by the dashboard-page chart in its own namespace (its
`namespace` value, krateo-dashboard by default), so the Agentiko rail never learned that the credit was used up. The expected strings below are
written out on purpose, each with the reason beside it: a change of a default has to change them here, in the open.

- TENANT_CREDIT: tenant-trial, created by the dashboard-page chart in its `namespace` value (default krateo-dashboard);
- USER_LOCALE: user-locale, created by the portal chart in its release namespace (krateo-system where the installer puts the portal);
- LICENCE_ACCESS: agentiko-licence-access, created by the portal chart in its release namespace (krateo-system, as above);
- STEP_UP_GATED_ACTIONS: the ConfigMap krateo-gated-actions, which the installer renders in krateo-system (a contract the installer's chart states);
- an installation's own value wins over the default.

USAGE: `python3 scripts/test_chart_object_addresses.py` (needs helm and pyyaml). CI: .github/workflows/chart-render.yaml.
"""
import json
import pathlib
import shutil
import subprocess
import tempfile
import unittest

import yaml

ROOT = pathlib.Path(__file__).resolve().parents[1]
CHART = ROOT / "helm" / "frontend"
CALL = "/call?resource={resource}&apiVersion={api}&name={name}&namespace={namespace}"

EXPECTED = {
    # created by the dashboard-page chart, in that chart's `namespace` value (krateo-dashboard by default)
    "TENANT_CREDIT": CALL.format(resource="restactions", api="templates.krateo.io/v1", name="tenant-trial", namespace="krateo-dashboard"),
    # created by the portal chart, in its release namespace
    "USER_LOCALE": CALL.format(resource="restactions", api="templates.krateo.io/v1", name="user-locale", namespace="krateo-system"),
    "LICENCE_ACCESS": CALL.format(resource="restactions", api="templates.krateo.io/v1", name="agentiko-licence-access", namespace="krateo-system"),
    # rendered by the installer in krateo-system
    "STEP_UP_GATED_ACTIONS": CALL.format(resource="configmaps", api="v1", name="krateo-gated-actions", namespace="krateo-system"),
}


class ChartObjectAddresses(unittest.TestCase):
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

    def api(self, values):
        values_file = self.tmp / "values.yaml"
        values_file.write_text(yaml.safe_dump(values))
        done = subprocess.run(["helm", "template", "smoke", str(self.chart), "-f", str(values_file)], capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, f"helm template failed: {done.stderr}")
        docs = [doc for doc in yaml.safe_load_all(done.stdout) if doc]
        config_map = next(doc for doc in docs if doc["kind"] == "ConfigMap" and doc["metadata"]["name"].endswith("-config-vars"))
        return json.loads(config_map["data"]["config.json"])["api"]

    def test_each_default_names_the_namespace_of_the_chart_that_creates_the_object(self):
        api = self.api({})
        for key, expected in EXPECTED.items():
            with self.subTest(key=key):
                self.assertEqual(api[key], expected)

    def test_an_installations_own_value_wins(self):
        own = CALL.format(resource="restactions", api="templates.krateo.io/v1", name="tenant-trial", namespace="team-dashboard")
        self.assertEqual(self.api({"config": {"TENANT_CREDIT": own}})["TENANT_CREDIT"], own)

    def test_the_schema_gives_none_of_them_a_default(self):
        properties = json.loads((CHART / "values.schema.json").read_text())["properties"]["config"]["properties"]
        for key in EXPECTED:
            with self.subTest(key=key):
                self.assertNotIn("default", properties[key])


if __name__ == "__main__":
    unittest.main(verbosity=2)
