#!/usr/bin/env python3
"""lint-result-jobs: every workflow that runs in the merge queue and has two or more jobs ends in `<name>-result`.

WHY. The merge queue's required checks are the `<name>-result` jobs, one per workflow, not every job by name. A
job added to a workflow later is then covered only if the result job lists it in `needs:`; without it the job runs,
is not required, and nothing notices. This fails the pull request that adds a job and forgets that line.

Runs its own controls first (a job missing from needs fails, a missing result job fails, a result job without
always() fails, a workflow outside the merge queue is not judged). Usage: lint-result-jobs.py [root]. Exit code = findings.
"""
import glob
import os
import sys

import yaml

def triggers(doc):
    on = doc.get('on', doc.get(True))
    return set(on) if isinstance(on, (dict, list)) else {on}


def result_job_findings(path, doc):
    """A workflow that runs in the merge queue and has two or more jobs must end in `<name>-result`: it needs
    EVERY other job, runs `if: always()`, and judges `toJSON(needs)`. Else a job added later runs but is not
    required, and nothing says so."""
    if 'merge_group' not in triggers(doc):
        return []
    jobs = doc.get('jobs') or {}
    result = f"{doc['name']}-result"
    others = [j for j in jobs if j != result]
    if result not in jobs and len(others) < 2:
        return []   # a single-job workflow: that job's own name is its required check
    if result not in jobs:
        return [f'{path}: no job `{result}` (a merge_group workflow with {len(others)} jobs needs one that needs: {", ".join(others)})']
    job, found = jobs[result], []
    needs = job.get('needs') or []
    needs = {needs} if isinstance(needs, str) else set(needs)
    for j in sorted(set(others) - needs):
        found.append(f'{path}: job `{j}` is not in `{result}` needs: it would run but never be required')
    for j in sorted(needs - set(others)):
        found.append(f'{path}: `{result}` needs `{j}`, which is not a job of this workflow')
    if 'always()' not in str(job.get('if')):
        found.append(f'{path}: `{result}` must be `if: always()`, or a failed job leaves it skipped (a pass)')
    if 'toJSON(needs)' not in str(job.get('steps')):
        found.append(f'{path}: `{result}` must judge `toJSON(needs)` so every needed job is read, and printed')
    if 'name' in job:
        found.append(f'{path}: `{result}` must not set `name:`: the required check is the job id')
    return found


GOOD = {'name': 'w', 'on': {'merge_group': None, 'pull_request': None}, 'jobs': {
    'a': {}, 'b': {}, 'w-result': {'if': 'always()', 'needs': ['a', 'b'], 'steps': [{'env': {'N': '${{ toJSON(needs) }}'}}]}}}


def result_controls():
    import copy
    bad = []
    if result_job_findings('c', GOOD):
        bad.append('control: a complete result job must pass')
    planted = copy.deepcopy(GOOD); planted['jobs']['c'] = {}
    if not any('`c` is not in' in f for f in result_job_findings('c', planted)):
        bad.append('control: a job missing from needs must fail')
    nores = copy.deepcopy(GOOD); del nores['jobs']['w-result']
    if not result_job_findings('c', nores):
        bad.append('control: a missing result job must fail')
    noalways = copy.deepcopy(GOOD); noalways['jobs']['w-result']['if'] = 'success()'
    if not result_job_findings('c', noalways):
        bad.append('control: a result job without always() must fail')
    nopr = copy.deepcopy(GOOD); nopr['on'] = {'pull_request': None}; del nopr['jobs']['w-result']
    if result_job_findings('c', nopr):
        bad.append('control: a workflow outside the merge queue is not judged')
    return bad


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    bad = result_controls()
    if bad:
        print('\n'.join(bad))
        return len(bad)
    findings, n = [], 0
    for p in sorted(glob.glob(os.path.join(root, '.github', 'workflows', '*.y*ml'))):
        doc = yaml.safe_load(open(p, encoding='utf-8'))
        if 'merge_group' in triggers(doc):
            n += 1
            findings += result_job_findings(os.path.relpath(p, root), doc)
    for f in findings:
        print(f'FAIL: {f}')
    print(f'{"FAIL" if findings else "ok"}: {n} merge_group workflows, {len(findings)} findings')
    return len(findings)


if __name__ == '__main__':
    sys.exit(main())
