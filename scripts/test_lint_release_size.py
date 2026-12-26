#!/usr/bin/env python3
"""The release-size gate is red for a chart that is too big and green for one that fits."""
import os
import random
import string
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))


def gate(size):
    """Run the gate over one chart holding `size` characters that do not compress."""
    with tempfile.TemporaryDirectory() as root:
        chart = os.path.join(root, 'sample')
        os.makedirs(os.path.join(chart, 'templates'))
        with open(os.path.join(chart, 'Chart.yaml'), 'w', encoding='utf-8') as handle:
            handle.write('apiVersion: v2\nname: sample\nversion: CHART_VERSION\n')
        random.seed(1)
        text = ''.join(random.choices(string.ascii_letters + string.digits, k=size))
        with open(os.path.join(chart, 'templates', 'config.yaml'), 'w', encoding='utf-8') as handle:
            handle.write(f'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: sample\ndata:\n  text: {text}\n')
        return subprocess.run([sys.executable, os.path.join(HERE, 'lint-release-size.py'), root], capture_output=True, text=True)


class ReleaseSize(unittest.TestCase):
    def test_a_chart_that_fits_passes(self):
        result = gate(10_000)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_a_chart_that_is_too_big_is_named_and_fails(self):
        result = gate(700_000)
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn('sample', result.stdout)
        self.assertIn('TOO BIG', result.stdout)


if __name__ == '__main__':
    unittest.main()
