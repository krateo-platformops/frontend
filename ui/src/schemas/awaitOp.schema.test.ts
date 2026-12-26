/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq DSL). */
import Ajv from 'ajv'
import { describe, expect, it } from 'vitest'

import actions from './actions.schema.json'

const rest = (actions as { properties: { rest: { items: Record<string, unknown> } } }).properties.rest.items
const validate = new Ajv({ strict: false }).compile(rest)
const action = (ops: unknown[]) => ({ headers: [], id: 'a', ops, resourceRefId: 'r', type: 'rest' })
const waiting = { path: '/call?resource=restactions&name=left', until: '${ (.read | length) == 0 }' }

describe('an ops entry that waits', () => {
  it('is an entry with `await` and no resourceRefId, beside entries that write', () => {
    expect(validate(action([{ resourceRefId: 'delete' }, { await: waiting }, { resourceRefId: 'delete-last' }]))).toBe(true)
  })

  it('needs a path; `until` and the three list expressions are each optional (the code asks for one of the two ways), and it takes nothing it does not declare', () => {
    expect(validate(action([{ await: { path: waiting.path } }])), 'without until').toBe(true)
    expect(validate(action([{ await: { expected: '${ .a }', listed: '${ .b }', path: waiting.path, seen: '${ .c }' } }])), 'a wait over a list').toBe(true)
    expect(validate(action([{ await: { until: waiting.until } }])), 'without path').toBe(false)
    expect(validate(action([{ await: { ...waiting, everyMs: 1000 } }])), 'a timer is not a thing it takes').toBe(false)
    expect(validate(action([{ await: { ...waiting, timeoutSeconds: 60 } }])), 'neither is a time limit').toBe(false)
  })

  it('says its words as text with their catalog keys and parameters', () => {
    const words = { doneLabel: 'Done', doneLabelKey: 'k.done', keepOpenMessage: 'Keep this page open.', keepOpenMessageKey: 'k.keep', message: 'x', messageKey: 'k.m', messageParams: { count: 1, name: 'a' }, stopLabel: 'Stop', stopLabelKey: 'k.stop', stoppedMessage: 's', stoppedMessageKey: 'k.s', stoppedMessageParams: { n: '3' }, waitingLabel: 'Waiting', waitingLabelKey: 'k.w' }
    expect(validate(action([{ await: { ...waiting, ...words } }]))).toBe(true)
    expect(validate(action([{ await: { ...waiting, message: 5 } }])), 'a number is not a sentence').toBe(false)
  })

  it('also says the window\'s titles and the words of an entry that is listed but not waited for', () => {
    const titles = { note: 'Removed only when none is left.', noteKey: 'k.n', otherLabel: 'New, not deleted', otherLabelKey: 'k.o', progress: '2 of 3 deleted', progressKey: 'k.p', progressParams: { done: 2, total: '${ .read.total }' }, refusedTitle: 'Refused', refusedTitleKey: 'k.r', stoppedNote: 'checkout is still being deleted.', stoppedNoteKey: 'k.sn', stoppedNoteParams: { count: 1 }, stoppedTitle: 'Stopped', stoppedTitleKey: 'k.st', title: 'Waiting', titleKey: 'k.t', titleParams: { name: 'a' } }
    expect(validate(action([{ await: { ...waiting, ...titles } }]))).toBe(true)
    expect(validate(action([{ await: { ...waiting, title: 5 } }])), 'a number is not a title').toBe(false)
  })

  it('a write entry still takes its own fields, and `resourceRefId` is no longer required by the schema (the code asks for exactly one of the two)', () => {
    expect(validate(action([{ okStatuses: ['404'], resourceRefId: 'delete' }]))).toBe(true)
    expect(validate(action([{ resourceRefId: 'delete', unknownField: 1 }]))).toBe(false)
  })

  it('declares no default for any field of an awaiting entry', () => {
    const { ops } = rest.properties as Record<string, { items: { properties: Record<string, unknown> } }>
    expect(JSON.stringify(ops.items.properties.await)).not.toContain('"default"')
  })
})
