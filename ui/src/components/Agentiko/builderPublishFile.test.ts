// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import { readLocalResource, waitingOn, type LocalResourceStatus, type ReadResult } from './builderPublishFile'
import table from './publishStateCases.json'

const ok = (object: unknown): ReadResult => ({ kind: 'ok', object })
const refusedBy = (message: string) => ok({ status: { conditions: [{ message, status: 'False', type: 'Synced' }] } })

describe('one file of a publish', () => {
  it('Synced=True without Ready is still being written; a number behind is not published', () => {
    expect(readLocalResource(ok({ status: { conditions: [{ status: 'True', type: 'Synced' }] } }))).toMatchObject({ ok: null, state: 'writing' })
    const behind = { metadata: { generation: 3 }, status: { conditions: [{ observedGeneration: 2, status: 'True', type: 'Ready' }] } }
    expect(readLocalResource(ok(behind))).toMatchObject({ ok: null })
  })
  it('the details of a refused file are the provider’s first line, without the runtime’s prefix and payload', () => {
    const read = readLocalResource(refusedBy('create failed: authentication required: {"code":401}\nmore'))
    expect(read.details).toBe('authentication required.')
  })
})

/** The table the portal's builders page can run too: the two must say the same of the same objects. */
describe('publishStateCases.json', () => {
  interface Part { read?: 'not-found' | 'forbidden' | 'error'; generation?: number; ready?: string; readyObserved?: number; statusObserved?: number; synced?: string; reason?: string }
  const resultOf = (part: Part): ReadResult => {
    if (part.read === 'error') { return { kind: 'error', status: 500 } }
    if (part.read) { return { kind: part.read } }
    const conditions = [
      ...(part.ready ? [{ observedGeneration: part.readyObserved, status: part.ready, type: 'Ready' }] : []),
      ...(part.synced ? [{ reason: part.reason, status: part.synced, type: 'Synced' }] : []),
    ]
    return ok({ metadata: { generation: part.generation ?? 1 }, status: { conditions, observedGeneration: part.statusObserved } })
  }

  it.each(table.cases)('$name', (row) => {
    const files = (row.parts as Part[]).map((part, index): LocalResourceStatus => ({ ...readLocalResource(resultOf(part), row.blockingReasons ?? []), name: `p-00${index}`, path: `f${index}` }))
    const published = files.filter((file) => file.ok === true).length
    let state = waitingOn(files) ? 'waiting' : 'publishing'
    if (published === files.length) { state = 'published' }
    if (files.some((file) => file.ok === false)) { state = 'failed' }
    expect({ published, state }).toEqual({ published: row.published, state: row.state })
  })
})
