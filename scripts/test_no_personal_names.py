#!/usr/bin/env python3
"""Tests for lint-no-personal-names. The blocked tokens are BUILT AT RUNTIME from fragments, so this file
holds no name in plain text and passes its own lint."""
import importlib.util
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = importlib.util.spec_from_file_location('lint', os.path.join(HERE, 'lint-no-personal-names.py'))
LINT = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(LINT)

FIRST = 'di' + 'ego'
LAST = 'bra' + 'ga'


def run(*cases):
    for name, lines, want in cases:
        got = len(LINT.findings(lines, 'f'))
        assert got == want, f'{name}: expected {want} finding(s), got {got}'


def test_findings():
    run(
        ('plain token', [f'// decided by {FIRST.capitalize()}, 2026-11-14'], 1),
        ('lower case', [f'const user = "{FIRST}"'], 1),
        ('dotted', [f'{FIRST}.{LAST}@example.test'], 1),
        ('camelCase', [f'const approved{FIRST.capitalize()} = 1', f'const by{LAST.capitalize()}Name = 1'], 2),
        ('hyphenated', [f'draft-page-{FIRST}-{LAST}-fleet'], 1),
        ('snake case', [f'{LAST.upper()}_NAME = 1'], 1),
        ('joined', [f'/Users/{FIRST}{LAST}/x'], 1),
        ('initial plus surname', [f'/Users/d{LAST}/x'], 1),
        ('clean', ['const user = "jordan.lee"', 'draft-page-jordan-lee-fleet', 'Good morning, Jordan'], 0),
        ('unrelated words that share letters', ['dieting', 'bragging', 'a diesel'], 0),
        ('long digest line is skipped', ['"integrity": "sha512-' + 'A' * 40 + FIRST + 'B' * 40 + '"'], 0),
    )


def test_not_echoed():
    out = LINT.findings([f'x {FIRST} y'], 'f')
    assert out and FIRST not in out[0].lower() and 'f:1:3' in out[0], out


def test_script_over_a_repo():
    with tempfile.TemporaryDirectory() as root:
        def git(*args):
            subprocess.run(['git', '-C', root, *args], check=True, capture_output=True)
        git('init', '-q')
        with open(os.path.join(root, 'clean.txt'), 'w') as fh:
            fh.write('nothing here\n')
        git('add', '.')
        assert subprocess.run([sys.executable, '-I', os.path.join(HERE, 'lint-no-personal-names.py'), root]).returncode == 0
        with open(os.path.join(root, 'dirty.txt'), 'w') as fh:
            fh.write(f'ok\nby {LAST.capitalize()}\n')
        git('add', '.')
        done = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'lint-no-personal-names.py'), root], capture_output=True, text=True)
        assert done.returncode == 1 and 'dirty.txt:2:4' in done.stdout and LAST not in done.stdout.lower(), done.stdout


if __name__ == '__main__':
    for name, fn in sorted(globals().items()):
        if name.startswith('test_'):
            fn()
            print(f'ok  {name}')
