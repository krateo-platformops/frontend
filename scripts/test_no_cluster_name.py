#!/usr/bin/env python3
"""The cluster-name lint sees what it guards against: a planted hit fails it, a clean tree passes it."""
import importlib.util
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('lint', os.path.join(HERE, 'lint-no-cluster-name.py'))
lint = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lint)


def repo(text):
    tmp = tempfile.mkdtemp()
    subprocess.run(['git', '-C', tmp, 'init', '-q'], check=True)
    with open(os.path.join(tmp, 'notes.md'), 'w', encoding='utf-8') as handle:
        handle.write(text)
    subprocess.run(['git', '-C', tmp, 'add', 'notes.md'], check=True)
    return tmp


def main():
    name = 'krateo' + '-0' + '57'
    failures = []
    if lint.scan(repo(f'a clean line\nmeasured on {name} once\n')) != ['notes.md:2']:
        failures.append('a planted hit was not reported at notes.md:2')
    if lint.scan(repo(f'Measured on {name.upper()}\n')) != ['notes.md:1']:
        failures.append('the upper-case spelling was not reported')
    if lint.scan(repo('measured on the demo cluster\n')) != []:
        failures.append('a clean tree was refused')
    for failure in failures:
        print('FAIL', failure)
    print(f'test_no_cluster_name: {len(failures)} failure(s)')
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
