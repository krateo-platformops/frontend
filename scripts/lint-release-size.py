#!/usr/bin/env python3
"""lint-release-size — every chart's Helm release record must stay well under what Kubernetes stores.

Helm keeps a release (the chart's files and the rendered manifest) as base64(gzip(JSON)) in ONE Secret, and Kubernetes refuses a
Secret whose data is over 1 MiB. Over it, `helm upgrade` fails with `data: Too long` — and nothing else in CI notices: the chart
lints, renders and applies with kubectl. The widget schemas grow with each release, and their descriptions once took
frontend-crds past the limit.

The size is modelled from `helm template` with the chart's default values (and its ci/*-values.yaml, as lint.yaml renders it), then scaled by CALIBRATION, measured on a real
install: the release Secret of frontend-crds 1.8.245 after `helm upgrade` holds 957,940 bytes. Read a live one with
    kubectl get secret -n <ns> -l owner=helm,name=<release> -o jsonpath='{.items[-1].data.release}' | base64 -d | wc -c

Usage: lint-release-size.py [charts-dir]   (default helm/). Exit code = charts over the limit.
"""
import base64
import glob
import gzip
import json
import os
import shutil
import subprocess
import sys
import tempfile

SECRET_LIMIT = 1024 * 1024
# Red well before the limit: an installer's controller adds labels to every object, and a release grows from one version to the next.
FAIL_ABOVE = 850_000
CALIBRATION = 1.01  # 957,940 measured / 948,420 modelled; the same factor puts 1.8.241, installed by the controller, within 100 bytes
# What the installer's controller adds to every document it applies, and so to the stored manifest.
CONTROLLER_LABELS = '''
  labels:
    krateo.io/composition-group: composition.krateo.io
    krateo.io/composition-id: 00000000-0000-0000-0000-000000000000
    krateo.io/composition-installed-version: v0-0-0
    krateo.io/composition-kind: FrontendCrds
    krateo.io/composition-name: frontend-crd
    krateo.io/composition-namespace: krateo-system
    krateo.io/krateo-namespace: krateo-system'''


def read(path):
    with open(path, 'rb') as handle:
        return handle.read()


def record_size(chart, labels=True):
    """The bytes of the release record Kubernetes would be asked to store for this chart."""
    with tempfile.TemporaryDirectory() as tmp:
        staged = os.path.join(tmp, os.path.basename(chart))
        shutil.copytree(chart, staged)
        meta = os.path.join(staged, 'Chart.yaml')
        text = read(meta).decode().replace('CHART_VERSION', '0.0.0').replace('APP_VERSION', '0.0.0')
        with open(meta, 'w', encoding='utf-8') as handle:
            handle.write(text)
        values = [arg for path in sorted(glob.glob(os.path.join(staged, 'ci', '*-values.yaml'))) for arg in ('-f', path)]
        rendered = subprocess.run(['helm', 'template', 'release', staged, '--namespace', 'krateo-system', *values], capture_output=True, text=True)
        if rendered.returncode != 0:
            raise SystemExit(f'helm template {chart} failed:\n{rendered.stderr.strip()}')
        manifest = rendered.stdout
        if labels:
            manifest = '\n---\n'.join(document + CONTROLLER_LABELS for document in manifest.split('\n---\n'))
        files = [
            {'name': os.path.relpath(path, staged), 'data': base64.b64encode(read(path)).decode()}
            for path in sorted(glob.glob(os.path.join(staged, '**', '*'), recursive=True))
            if os.path.isfile(path)
        ]
        release = {'name': 'release', 'namespace': 'krateo-system', 'manifest': manifest, 'chart': {'files': files}}
        return int(len(base64.b64encode(gzip.compress(json.dumps(release).encode(), 9))) * CALIBRATION)


def main(root):
    charts = sorted(os.path.dirname(path) for path in glob.glob(os.path.join(root, '*', 'Chart.yaml')))
    if not charts:
        print(f'lint-release-size: no chart under {root}', file=sys.stderr)
        return 1
    over = 0
    for chart in charts:
        size = record_size(chart)
        verdict = 'TOO BIG' if size > FAIL_ABOVE else 'ok'
        over += size > FAIL_ABOVE
        print(f'lint-release-size: {os.path.basename(chart)}: {size:,} B of {SECRET_LIMIT:,} (red above {FAIL_ABOVE:,}) {verdict}')
    if over:
        print('Shrink the chart before merging: over the limit it cannot be installed or upgraded.', file=sys.stderr)
    return over


if __name__ == '__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'helm')))
