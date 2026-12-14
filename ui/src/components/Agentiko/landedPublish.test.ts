import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as StatusModule from './builderPublishStatus'
import { landedPublish } from './landedPublish'
import type { AgentikoActionChip } from './types'

const trackPublishStatus = vi.hoisted(() => vi.fn())
vi.mock('./builderPublishStatus', async (importOriginal) => ({ ...await importOriginal<typeof StatusModule>(), trackPublishStatus }))

const claim = { namespace: 'krateo-system', paths: ['Chart.yaml'], publishName: 'publish-x', target: { branch: 'builder/x', owner: 'o', repo: 'x' } }
const landed: AgentikoActionChip = { label: 'Publish', readOnly: false, verb: 'applyResourceSet' }
const held = { files: {}, kind: 'blueprint' } as never

describe('landedPublish — the agent path watches only a claim that landed', () => {
  const draftAutosave = { markPublishCommitted: vi.fn(() => Promise.resolve()), markPublished: vi.fn(() => Promise.resolve()) }
  const run = (chip: AgentikoActionChip | null) => landedPublish({ chip, claim, config: undefined, deepLink: null, draftAutosave, held, randomId: () => 'id', setMessages: vi.fn() })
  beforeEach(() => { vi.clearAllMocks() })
  afterEach(() => { vi.clearAllMocks() })

  it('a refused write (chip carries the failure) starts no watch and marks nothing', () => {
    run({ ...landed, failure: 'HTTP 403 — forbidden' })
    expect(trackPublishStatus).not.toHaveBeenCalled()
    expect(draftAutosave.markPublished).not.toHaveBeenCalled()
  })

  it('a declined write (no chip) starts no watch', () => {
    run(null)
    expect(trackPublishStatus).not.toHaveBeenCalled()
  })

  it('a landed write marks the record published and starts the watch; its commit callback marks the record committed', () => {
    run(landed)
    expect(draftAutosave.markPublished).toHaveBeenCalledWith(held, claim, null)
    expect(trackPublishStatus).toHaveBeenCalledTimes(1)
    const options = trackPublishStatus.mock.calls[0][4] as { onCommitted: () => void }
    options.onCommitted()
    expect(draftAutosave.markPublishCommitted).toHaveBeenCalledWith(held)
  })
})
