#!/usr/bin/env python3
"""Render tests for the `agentikoNotice` block of helm/frontend: values -> config.json, and the schema's limits.

WHY: the notice above the Agentiko chat's message box is read from config.json's "agentikoNotice" object
(ui/src/context/ConfigContext.tsx), and the chart is the only way an install writes that file. These render the
real chart with `helm template` and parse the ConfigMap's config.json, so they test what a cluster receives:

- unset, config.json has no "agentikoNotice" object, byte for byte, and neither the values nor the schema carry a default;
- set, "agentikoNotice" holds exactly the languages that were set, JSON-escaped, and nothing else in config.json moves;
- the schema refuses what the chat must never get (a further language, an empty text, a text over 240 characters, a
  non-text value) and admits the limit itself.

USAGE: `python3 scripts/test_chart_agentiko_notice.py` (needs helm and pyyaml). CI: .github/workflows/chart-render.yaml.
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


class ChartAgentikoNotice(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # The committed Chart.yaml carries the release workflow's CHART_VERSION/APP_VERSION placeholders, which helm
        # refuses; lint.yaml rewrites them in place, this renders a copy.
        cls.tmp = pathlib.Path(tempfile.mkdtemp())
        cls.chart = cls.tmp / "frontend"
        shutil.copytree(CHART, cls.chart)
        chart_yaml = cls.chart / "Chart.yaml"
        chart_yaml.write_text(chart_yaml.read_text().replace("CHART_VERSION", "0.0.0").replace("APP_VERSION", "0.0.0"))

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def helm_template(self, values):
        args = ["helm", "template", "smoke", str(self.chart)]
        if values is not None:
            values_file = self.tmp / "values.yaml"
            values_file.write_text(yaml.safe_dump(values))
            args += ["-f", str(values_file)]
        done = subprocess.run(args, capture_output=True, text=True)
        return done.returncode, done.stdout, done.stderr

    def config_vars(self, values):
        code, out, err = self.helm_template(values)
        self.assertEqual(code, 0, f"helm template failed: {err}")
        maps = [
            doc for doc in yaml.safe_load_all(out)
            if doc and doc.get("kind") == "ConfigMap" and doc["metadata"]["name"].endswith("-config-vars")
        ]
        self.assertEqual(len(maps), 1, "expected exactly one <fullname>-config-vars ConfigMap")
        return maps[0]["data"]["config.json"]

    def config(self, values):
        return json.loads(self.config_vars(values))

    def assert_rejected(self, notice, why):
        code, _, err = self.helm_template({"agentikoNotice": notice})
        self.assertNotEqual(code, 0, f"schema admitted {why}: {notice!r}")
        self.assertIn("schema", err, f"{why}: failed, but not on the schema: {err}")

    # Unset: no "agentikoNotice" object, and nothing else moves.

    def test_unset_renders_no_notice_object(self):
        self.assertEqual(sorted(self.config(None)), ["api", "params"])

    def test_empty_block_is_byte_identical_to_unset(self):
        unset = self.config_vars(None)
        self.assertEqual(self.config_vars({"agentikoNotice": {}}), unset)

    def test_no_default_in_values_or_schema(self):
        values = yaml.safe_load((CHART / "values.yaml").read_text())
        self.assertNotIn("agentikoNotice", values)
        schema = json.loads((CHART / "values.schema.json").read_text())
        block = schema["properties"]["agentikoNotice"]
        self.assertEqual(self.keys_named(block, "default"), [], "agentikoNotice must carry no schema default")

    @staticmethod
    def keys_named(node, name, path="agentikoNotice"):
        """Where a schema node holds a KEY called `name` (a word in a description is not one)."""
        found = []
        if isinstance(node, dict):
            for key, value in node.items():
                if key == name:
                    found.append(f"{path}.{key}")
                found += ChartAgentikoNotice.keys_named(value, name, f"{path}.{key}")
        elif isinstance(node, list):
            for index, value in enumerate(node):
                found += ChartAgentikoNotice.keys_named(value, name, f"{path}[{index}]")
        return found

    # Set: exactly the languages that were set.

    def test_both_languages_render_as_given(self):
        notice = {"en": "This assistant is a trial.", "it": "Questo assistente è in prova."}
        config = self.config({"agentikoNotice": notice})
        self.assertEqual(config["agentikoNotice"], notice)
        self.assertEqual(sorted(config), ["agentikoNotice", "api", "params"])
        self.assertEqual(config["api"], self.config(None)["api"], "the notice moved an api key")
        self.assertEqual(config["params"], self.config(None)["params"], "the notice moved a params key")

    def test_one_language_renders_alone(self):
        for language in ("en", "it"):
            with self.subTest(language=language):
                self.assertEqual(self.config({"agentikoNotice": {language: "A neutral text."}})["agentikoNotice"], {language: "A neutral text."})

    def test_login_and_notice_render_together(self):
        config = self.config({"login": {"headline": "Hello"}, "agentikoNotice": {"en": "A neutral text."}})
        self.assertEqual(config["login"], {"headline": "Hello"})
        self.assertEqual(config["agentikoNotice"], {"en": "A neutral text."})

    def test_strings_are_json_escaped(self):
        tricky = 'Quote " backslash \\ angle <b> & dot · tab\tend’'
        self.assertEqual(self.config({"agentikoNotice": {"en": tricky}})["agentikoNotice"], {"en": tricky})

    # The schema's limits.

    def test_empty_texts_are_rejected(self):
        for language in ("en", "it"):
            with self.subTest(language=language):
                self.assert_rejected({language: ""}, "an empty text")

    def test_a_further_language_is_rejected(self):
        self.assert_rejected({"fr": "Un texte."}, "a further language")
        self.assert_rejected({"en": "A neutral text.", "de": "Ein Text."}, "a further language beside a good one")

    def test_length_limit_is_240_characters(self):
        limit = "x" * 240
        self.assertEqual(self.config({"agentikoNotice": {"en": limit}})["agentikoNotice"], {"en": limit})
        self.assert_rejected({"en": "x" * 241}, "a 241-character text")
        accented = "é" * 240
        self.assertEqual(self.config({"agentikoNotice": {"it": accented}})["agentikoNotice"], {"it": accented})

    def test_mistyped_values_are_rejected(self):
        self.assert_rejected({"en": 57}, "a number")
        self.assert_rejected({"en": ["a", "b"]}, "a list")
        self.assert_rejected("one string", "a string for the block")
        self.assert_rejected({"EN": "A neutral text."}, "a misspelt language")


if __name__ == "__main__":
    unittest.main(verbosity=2)
