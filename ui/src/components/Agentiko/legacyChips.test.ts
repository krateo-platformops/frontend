/**
 * The one English read of a refusal chip: a chip saved before `refused` / `reason` existed is given them
 * when its conversation is read back — and nothing else reads that sentence.
 */
import { describe, expect, it } from 'vitest'

import { isRefusedChip, refused } from './actionBridge'
import { refusalReason } from './claimCheck'
import { settleRestoredMessages } from './conversationStore'
import { chipReason, restoreChip } from './legacyChips'
import type { AgentikoActionChip, AgentikoMessage } from './types'

const legacy = (verb: string, reason?: string): AgentikoActionChip => ({
  label: reason ? `${verb} — this portal did not run it (${reason})` : `${verb} — this portal did not run it`,
  readOnly: true,
  verb,
})

describe('a refusal chip says so in fields', () => {
  it('a chip built now carries refused and the reason, without the full stop', () => {
    const chip = refused('controllerMapVerb', 'GET /pets/{petId} is not an operation of the document.')
    expect(chip).toMatchObject({ reason: 'GET /pets/{petId} is not an operation of the document', refused: true })
    expect(isRefusedChip(chip)).toBe(true)
    expect(refusalReason(chip)).toBe('GET /pets/{petId} is not an operation of the document')
  })

  it('a chip with only its sentence is NOT read as refused by the readers — they read the fields', () => {
    expect(isRefusedChip(legacy('controllerMapVerb', 'nope'))).toBe(false)
    expect(refusalReason(legacy('controllerMapVerb', 'nope'))).toBeUndefined()
  })
})

describe('a restored conversation is given the fields once', () => {
  it('turns the legacy sentence into refused + reason', () => {
    expect(restoreChip(legacy('controllerMapVerb', 'nope.'))).toMatchObject({ reason: 'nope', refused: true })
    expect(restoreChip(legacy('openDrawer'))).toMatchObject({ refused: true })
    expect(restoreChip(legacy('openDrawer')).reason).toBeUndefined()
  })

  it('leaves every other chip as it is — the same object', () => {
    const applied: AgentikoActionChip = { label: 'Opened the drawer', readOnly: true, verb: 'openDrawer' }
    expect(restoreChip(applied)).toBe(applied)
    const named: AgentikoActionChip = { label: 'previewRestDef — this portal did not run it (x)', readOnly: true, verb: 'other' }
    expect(restoreChip(named)).toBe(named)
    const done = refused('x', 'y')
    expect(restoreChip(done)).toBe(done)
  })

  it('settleRestoredMessages applies it to the actions of each message, and returns an untouched list as it was', () => {
    const messages: AgentikoMessage[] = [
      { actions: [legacy('controllerPlace', 'no group')], createdAt: 1, id: 'a', role: 'assistant', text: 'x' },
      { createdAt: 2, id: 'b', role: 'user', text: 'y' },
    ]
    const settled = settleRestoredMessages(messages)
    expect(settled[0].actions?.[0]).toMatchObject({ reason: 'no group', refused: true })
    expect(settled[1]).toBe(messages[1])
    expect(chipReason('  a. ')).toBe('a')
    expect(chipReason('')).toBeUndefined()
  })
})
