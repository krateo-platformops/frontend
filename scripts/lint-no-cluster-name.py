#!/usr/bin/env python3
"""lint-no-cluster-name: no tracked text file names the old demo cluster.

WHY. This repository is public. A comment, a fixture note or a test value that says which cluster something was measured
on ties it to a cluster that no longer exists and tells a reader nothing they can use. Write "the demo cluster" or "a
cluster", or a placeholder such as <cluster-context>; test data uses a neutral value such as demo-platform.

HOW. Every tracked text file is searched, case-insensitively, for the name. The pattern is built from two parts so this
file does not hold the name itself. A hit is reported as file:line and the lint exits 1.

Usage: lint-no-cluster-name.py [repo-root]. scripts/test_no_cluster_name.py proves the lint sees: it plants the name in a
scratch repository and expects the failure, and expects a clean repository to pass.
"""
import os
import re
import subprocess
import sys

# The test-literal allow list quotes the old test titles it lets change, so it must hold the name.
EXEMPT = {'scripts/lint-no-cluster-name.py', 'scripts/test_no_cluster_name.py', 'scripts/test-literal-changes.allow'}
NAME = re.compile('krateo' + '-0' + r'\s?57', re.I)


def tracked(root):
    out = subprocess.run(['git', '-C', root, 'ls-files', '-z'], capture_output=True, check=True).stdout.decode()
    return [p for p in out.split('\0') if p]


def scan(root):
    hits = []
    for rel in tracked(root):
        if rel in EXEMPT:
            continue
        try:
            with open(os.path.join(root, rel), encoding='utf-8') as handle:
                for number, line in enumerate(handle, 1):
                    if NAME.search(line):
                        hits.append(f'{rel}:{number}')
        except (UnicodeDecodeError, FileNotFoundError, IsADirectoryError):
            continue
    return hits


def main(argv):
    root = argv[1] if len(argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
    hits = scan(root)
    for hit in hits:
        print(f'FAIL {hit}: names the old demo cluster; write "the demo cluster" or a placeholder')
    print(f'lint-no-cluster-name: {len(hits)} hit(s)')
    return 1 if hits else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
