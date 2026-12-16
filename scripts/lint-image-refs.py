#!/usr/bin/env python3
"""No container image is pulled from Docker Hub; a Docker Hub image comes through Google's mirror, digest-pinned.

Docker Hub refuses anonymous pulls from shared CI runners (429 "too many failed login attempts for
username or IP address", 2026-12-16), which failed the merge queue on a green PR. Every image this
repository builds FROM or runs in CI therefore names a registry host that is not Docker Hub. A Docker Hub
image comes through Google's mirror, mirror.gcr.io/<hub path>, and carries @sha256:<digest>: the digest
is the one Docker Hub serves for that tag, so the mirror hands over exactly those bytes. Other registries
(ghcr.io, mcr.microsoft.com) are not this lint's concern. Checked:
  - every FROM in a tracked Dockerfile (stage names, `scratch` and $VARIABLE refs are not images);
  - every `image:` / `node_image:` value in .github/workflows (expressions `${{ }}` are skipped);
  - every helm/kind-action step sets `node_image` (without it, kind pulls kindest/node from Docker Hub).
Runs its own control first: refs it must refuse and refs it must accept.
"""
import os
import re
import subprocess
import sys

HUB_HOSTS = {'docker.io', 'index.docker.io', 'registry-1.docker.io'}
HUB_MIRROR = 'mirror.gcr.io'


def ref_problem(ref):
    """Why `ref` is not allowed, or None."""
    first = ref.split('/', 1)[0]
    has_host = '/' in ref and ('.' in first or ':' in first or first == 'localhost')
    if not has_host:
        return 'no registry host, so it is pulled from Docker Hub'
    if first in HUB_HOSTS:
        return 'pulled from Docker Hub'
    if first == HUB_MIRROR and '@sha256:' not in ref:
        return 'a mirrored Docker Hub image without @sha256:<the digest Docker Hub serves for that tag>'
    return None


def dockerfile_problems(text, where):
    out, stages = [], set()
    for n, line in enumerate(text.splitlines(), 1):
        m = re.match(r'\s*FROM\s+(.*)$', line, re.I)
        if not m:
            continue
        words = [w for w in m.group(1).split() if not w.startswith('--')]
        if not words:
            continue
        ref = words[0]
        if len(words) >= 3 and words[1].lower() == 'as':
            stages.add(words[2].lower())
        if ref.lower() == 'scratch' or ref.lower() in stages or '$' in ref:
            continue
        why = ref_problem(ref)
        if why:
            out.append(f'{where}:{n}: FROM {ref}: {why}')
    return out


def workflow_problems(text, where):
    out = []
    lines = text.splitlines()
    for n, line in enumerate(lines, 1):
        m = re.match(r'\s*(?:-\s*)?(image|node_image):\s*["\']?([^"\'#\s]+)', line)
        if m and '${{' not in line:
            why = ref_problem(m.group(2))
            if why:
                out.append(f'{where}:{n}: {m.group(1)}: {m.group(2)}: {why}')
        if re.search(r'uses:\s*helm/kind-action@', line):
            indent = len(line) - len(line.lstrip(' -'))
            block = []
            for nxt in lines[n:]:
                if nxt.strip() and (len(nxt) - len(nxt.lstrip(' -'))) <= indent and nxt.lstrip().startswith('-'):
                    break
                block.append(nxt)
            if not any(re.match(r'\s*node_image:', b) for b in block):
                out.append(f'{where}:{n}: helm/kind-action without node_image: kind pulls kindest/node from Docker Hub')
    return out


def control():
    problems = []
    refuse_df = ['FROM node:22-alpine', 'FROM docker.io/library/node:22-alpine@sha256:' + 'a' * 64,
                 'FROM mirror.gcr.io/library/node:22-alpine', 'FROM --platform=$BUILDPLATFORM nginxinc/nginx-unprivileged:1.30-alpine']
    accept_df = ['FROM mirror.gcr.io/library/node:22-alpine@sha256:' + 'a' * 64 + ' AS build\nFROM build',
                 'FROM scratch', 'FROM $BASE', 'FROM --platform=$BUILDPLATFORM ghcr.io/x/y:1 as s']
    for t in refuse_df:
        if not dockerfile_problems(t, 'control'):
            problems.append(f'control: refused nothing in {t!r}')
    for t in accept_df:
        if dockerfile_problems(t, 'control'):
            problems.append(f'control: refused {t!r}: {dockerfile_problems(t, "control")}')
    refuse_wf = ['    container:\n      image: node:22', '      - uses: helm/kind-action@abc\n        with:\n          cluster_name: x\n      - run: true',
                 '          node_image: kindest/node:v1.37.0']
    accept_wf = ['      image: mcr.microsoft.com/playwright:v1.63.0-noble', '      image: ${{ matrix.image }}',
                 '      - uses: helm/kind-action@abc\n        with:\n          node_image: mirror.gcr.io/kindest/node:v1@sha256:' + 'd' * 64 + '\n      - run: true']
    for t in refuse_wf:
        if not workflow_problems(t, 'control'):
            problems.append(f'control: refused nothing in {t!r}')
    for t in accept_wf:
        if workflow_problems(t, 'control'):
            problems.append(f'control: refused {t!r}: {workflow_problems(t, "control")}')
    return problems


def main():
    problems = control()
    if problems:
        print('\n'.join(problems))
        print('the lint itself is wrong; nothing else was checked')
        return 1
    root = subprocess.run(['git', 'rev-parse', '--show-toplevel'], capture_output=True, text=True, check=True).stdout.strip()
    files = subprocess.run(['git', 'ls-files'], cwd=root, capture_output=True, text=True, check=True).stdout.split('\n')
    checked = 0
    for f in files:
        base = os.path.basename(f)
        p = os.path.join(root, f)
        if base == 'Dockerfile' or base.endswith('.Dockerfile'):
            problems += dockerfile_problems(open(p, encoding='utf-8').read(), f)
            checked += 1
        elif f.startswith('.github/workflows/') and f.endswith(('.yaml', '.yml')):
            problems += workflow_problems(open(p, encoding='utf-8').read(), f)
            checked += 1
    print('\n'.join(problems) if problems else f'{checked} files: no image is pulled from Docker Hub; mirrored ones are digest-pinned')
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
