#!/usr/bin/env python3
"""check-test-literals — a refactor may edit how a test READS a value, never what the test EXPECTS.

WHY (issue #317, decision C). The ControllerBuilder's sentences became structured diagnostics, and a
test that compared `mapping.conflicts` to English had to read it through `englishOf(...)` instead. That
edit is legitimate only while every expected string stays byte-for-byte what it was; a literal that
changes along the way is a test rewritten to pass. So: for each test file the change touches, every
string literal on a REMOVED line must reappear, unchanged, on an ADDED line of the same file (as
often as it was removed). A literal that does not is reported, and the run fails.

A change that alters agent-visible text ON PURPOSE may remove an expected literal only if scripts/test-literal-changes.allow
names that exact literal and gives the reason; the run then reports it as allowed, not changed. An entry with "file"
(the test file's path from the repository root) allows the literal in that file only; without it, in every test file.

Usage: check-test-literals.py [base-ref]   (default origin/main; the diff is base...HEAD)
       check-test-literals.py --self-test  (a changed literal MUST be found, an unchanged one must not)
Prints files, removed lines, literals checked and literals changed. Exit code = literals changed.
"""
import collections
import hashlib
import json
import os
import re
import subprocess
import sys

LITERAL = re.compile(r"""'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\\n]|\\.)*`""")
TEST_FILE = re.compile(r'\.test\.tsx?$')


def literals(line):
    return [text for text in LITERAL.findall(line) if len(text) > 2]


ALLOW_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'test-literal-changes.allow')


def allowed_literals():
    """The literals a change may remove, each with a reason (an entry without one is refused)."""
    found = {}
    if os.path.exists(ALLOW_FILE):
        for line in open(ALLOW_FILE, encoding='utf8'):
            if line.strip() and not line.startswith('#'):
                entry = json.loads(line)
                assert len(entry.get('reason', '').strip()) >= 20, f'an allowed literal needs a reason: {line.strip()}'
                # An entry names the literal as written, or by `literal_sha256` (the sha256 of that text) when the
                # literal itself must not appear in this repository (see scripts/lint-no-personal-names.py).
                text = entry.get('literal') or 'sha256:' + entry['literal_sha256']
                found[(entry['file'], text) if entry.get('file') else text] = entry['reason']
    return found


def check(diff, allowed=None):
    """-> (files, removed_lines, checked, missing: list of (file, literal), allowed_count)"""
    allowed = allowed or {}
    removed, added, files = collections.defaultdict(list), collections.defaultdict(list), set()
    current = None
    for line in diff.splitlines():
        if line.startswith('+++ '):
            current = line[6:] if line.startswith('+++ b/') else None
            if current and TEST_FILE.search(current):
                files.add(current)
            else:
                current = None
        elif current and line.startswith('-') and not line.startswith('---'):
            removed[current].append(line[1:])
        elif current and line.startswith('+') and not line.startswith('+++'):
            added[current].append(line[1:])
    missing, checked, lines, permitted = [], 0, 0, 0
    for name in sorted(files):
        lines += len(removed[name])
        pool = collections.Counter(text for line in added[name] for text in literals(line))
        for line in removed[name]:
            for text in literals(line):
                checked += 1
                if pool[text] > 0:
                    pool[text] -= 1
                elif any(key in allowed or (name, key) in allowed for key in (text, 'sha256:' + hashlib.sha256(text.encode('utf8')).hexdigest())):
                    permitted += 1
                else:
                    missing.append((name, text))
    return len(files), lines, checked, missing, permitted


def self_test():
    unchanged = '--- a/x.test.ts\n+++ b/x.test.ts\n-  expect(a).toBe(\'one\')\n+  expect(englishOf(a)).toBe(\'one\')\n'
    changed = '--- a/x.test.ts\n+++ b/x.test.ts\n-  expect(a).toBe(\'one\')\n+  expect(englishOf(a)).toBe(\'One\')\n'
    ignored = '--- a/x.ts\n+++ b/x.ts\n-  const a = \'one\'\n+  const a = \'two\'\n'
    assert check(unchanged)[3] == [], 'an unchanged literal was reported'
    assert check(changed, {"'one'": 'a reason that is long enough'})[3] == [], 'an allowed literal was reported'
    assert check(changed, {"'other'": 'a reason that is long enough'})[3], 'an unrelated allowance hid a change'
    digest = 'sha256:' + hashlib.sha256(b"'one'").hexdigest()
    assert check(changed, {digest: 'a reason that is long enough'})[3] == [], 'a hashed allowance was not honoured'
    here = {('x.test.ts', "'one'"): 'a reason that is long enough'}
    assert check(changed, here)[3] == [], 'an allowance for this file was not honoured'
    assert check(changed.replace('x.test.ts', 'y.test.ts'), here)[3], 'an allowance for one file allowed the literal in another'
    assert check(changed, {('x.test.ts', digest): 'a reason that is long enough'})[3] == [], 'a hashed allowance for this file was not honoured'
    assert len(check(changed)[3]) == 1, 'a changed literal was NOT found — this check cannot see'
    assert check(ignored)[3] == [], 'a source file was read as a test file'


def main():
    if '--self-test' in sys.argv:
        self_test()
        print('self-test ok')
        return 0
    self_test()
    base = next((arg for arg in sys.argv[1:] if not arg.startswith('--')), 'origin/main')
    diff = subprocess.run(['git', 'diff', '-U0', f'{base}...HEAD', '--', '*.test.ts', '*.test.tsx'],
                          check=True, capture_output=True, text=True).stdout
    allowed = allowed_literals()
    files, lines, checked, missing, permitted = check(diff, allowed)
    for name, text in missing:
        print(f'CHANGED  {name}: {text}')
    print(f'test files edited: {files}; removed lines: {lines}; literals checked: {checked}; literals changed: {len(missing)}' + (f'; literals changed on purpose, allowed with a reason: {permitted}' if permitted else ''))
    return len(missing)


if __name__ == '__main__':
    sys.exit(main())
