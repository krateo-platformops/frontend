import BlastRadiusConfirm from '../src/components/BlastRadius/BlastRadiusConfirm'
import { buildBlastRadius } from '../src/components/BlastRadius/buildBlastRadius'

import type { Fixtures } from './harness'

/**
 * `?fixture=blast-radius&width=<px>&lang=en|it`: the write confirmation's body for the three update cases, each in a box the width of
 * the confirm dialog's content:
 * - a PATCH with no current object (every action PATCH today): its body is the change to send, never "After";
 * - a merge PATCH with a current object: Current, then the patch applied to it;
 * - a PUT: its body is the whole object, so it is "After".
 */
const path = '/apis/selfservice.krateo.io/v1/namespaces/acme/breakglassrequests/req-42'
const current = { metadata: { name: 'req-42', namespace: 'acme' }, spec: { reason: 'Restore the payments database' }, status: { phase: 'Pending' } }
const patch = { status: { approvedBy: 'approver-2', phase: 'Approved' } }

const cases = [
  { id: 'patch-change', radius: buildBlastRadius({ mergePatch: true, path, payload: patch, verb: 'PATCH' }) },
  { id: 'patch-merged', radius: buildBlastRadius({ before: current, mergePatch: true, path, payload: patch, verb: 'PATCH' }) },
  { id: 'put', radius: buildBlastRadius({ before: current, path, payload: { ...current, spec: { reason: 'Restore the ledger' } }, verb: 'PUT' }) },
]

export const followsLang = ['blast-radius']

export const fixtures: Fixtures = {
  'blast-radius': (params) => (
    <div style={{ display: 'grid', gap: 16, width: Number(params.get('width') ?? 480) }}>
      {cases.map(({ id, radius }) => (
        <div data-testid={id} key={id} style={{ border: '1px solid var(--ant-color-border, #ddd)', borderRadius: 8, padding: 16 }}>
          <BlastRadiusConfirm radius={radius} />
        </div>
      ))}
    </div>
  ),
}
