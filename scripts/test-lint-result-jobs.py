#!/usr/bin/env python3
"""The lint on the real workflows: it passes on them as committed, and fails, naming the job, once a job is
planted in a copy of test.yaml without being put in test-result's needs. Usage: test-lint-result-jobs.py"""
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LINT = os.path.join(HERE, 'lint-result-jobs.py')


def run(root):
    p = subprocess.run([sys.executable, '-I', LINT, root], capture_output=True, text=True)
    return p.returncode, p.stdout


def main():
    code, out = run(ROOT)
    assert code == 0, f'the real workflows must pass:\n{out}'
    with tempfile.TemporaryDirectory() as tmp:
        shutil.copytree(os.path.join(ROOT, '.github'), os.path.join(tmp, '.github'))
        path = os.path.join(tmp, '.github', 'workflows', 'test.yaml')
        text = open(path, encoding='utf-8').read()
        marker = '\n  test-result:'
        assert marker in text
        planted = '\n  planted-job:\n    runs-on: ubuntu-latest\n    steps:\n      - run: "true"\n'
        open(path, 'w', encoding='utf-8').write(text.replace(marker, planted + marker, 1))
        code, out = run(tmp)
        assert code != 0 and '`planted-job` is not in `test-result` needs' in out, f'a planted job must fail the lint:\n{out}'
    print('ok: real workflows pass; a job planted outside test-result needs fails')


if __name__ == '__main__':
    main()
