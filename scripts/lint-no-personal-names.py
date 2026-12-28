#!/usr/bin/env python3
"""lint-no-personal-names — no tracked text file carries a person's or a customer's name.

WHY. This repository is public and its owner's rule is that no person's name appears in it: not in an
attribution comment, not in test data. Test data uses a neutral identity (jordan.lee); a decision is
dated and referenced ("decided 2026-11-14"), not signed.

HOW. Each tracked text file is split into lowercase alphanumeric tokens (camelCase and every
non-alphanumeric character are boundaries), and the sha256 of each token is compared with BLOCKED. A
token that STARTS or ENDS with a blocked 5-letter name is also a hit, which catches a joined spelling
("firstlast", "ffirst"). BLOCKED holds only hashes, so this file never contains a name in plain text, and a
failure reports file:line and the column, never the token.

Usage: lint-no-personal-names.py [repo-root]. Exit code 1 on any finding. The lint is proven to see by
scripts/test_no_personal_names.py, which builds the blocked tokens at runtime (a hit, camelCase, hyphenated,
joined, and a clean file).
"""
import hashlib
import os
import re
import subprocess
import sys

# sha256 of the lowercase token. Two person names of 5 letters (the affix check below relies on NAME_LEN) and one customer name, matched as a whole token only.
BLOCKED = frozenset({
    '00e48a815525529ba9d33f8761a167588fe00c47bc82f515cf791c482ed99ecc',
    'ef376b8f315b030ebdbe2a586de3d11052faa92b8a9c58c72c98324b2a54a6c6',
    'eea2b4be577127834ce30c5fecbee21878354f59d7d7713f2059945c127c6133',
})
NAME_LEN = 5
WORD = re.compile(r'[A-Za-z0-9]+')
CAMEL = re.compile(r'[A-Z]+(?![a-z])|[A-Z]?[a-z]+|[0-9]+')
# Lock files carry base64 integrity digests, whose random letters can spell anything.
DIGEST = re.compile(r'(integrity|sha\d+-|checksum|resolved)', re.I)


def digest(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def tokens(line):
    """Yield (column, lowercase token) for each word and each camelCase part of it."""
    for word in WORD.finditer(line):
        yield word.start(), word.group().lower()
        for part in CAMEL.finditer(word.group()):
            yield word.start() + part.start(), part.group().lower()


def blocked(token):
    if digest(token) in BLOCKED:
        return True
    return len(token) > NAME_LEN and (digest(token[:NAME_LEN]) in BLOCKED or digest(token[-NAME_LEN:]) in BLOCKED)


def findings(lines, name):
    out = []
    for number, line in enumerate(lines, 1):
        if DIGEST.search(line) and len(line) > 60:
            continue
        for column, token in tokens(line):
            if blocked(token):
                out.append(f'{name}:{number}:{column + 1}: a personal name (hash match; the token is not echoed)')
                break
    return out


def tracked_files(root):
    listing = subprocess.run(['git', '-C', root, 'ls-files', '-z'], check=True, capture_output=True).stdout
    return [p for p in listing.decode('utf-8').split('\0') if p]


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    found, checked = [], 0
    for rel in tracked_files(root):
        path = os.path.join(root, rel)
        if not os.path.isfile(path) or os.path.islink(path):
            continue
        try:
            with open(path, encoding='utf-8') as fh:
                lines = fh.read().splitlines()
        except (UnicodeDecodeError, OSError):
            continue  # binary
        checked += 1
        found += findings(lines, rel)
        found += findings([rel], rel + ' (file name)')
    for f in found:
        print(f'  {f}')
    print(f'lint-no-personal-names: {checked} file(s) checked, {len(found)} finding(s)')
    return 1 if found else 0


if __name__ == '__main__':
    sys.exit(main())
