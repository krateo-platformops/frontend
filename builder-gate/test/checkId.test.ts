/**
 * Every verdict that judged a draft names it by `checkId`, the portal's own draftCheckId, so the portal can
 * take a passing draft from the call itself (ui/src/components/Agentiko/chartCheck.ts).
 */
import { describe, expect, it } from 'vitest'

import { example, run } from './helpers'

describe('checkId', () => {
  it('names the example draft by the value the portal pins for it', async () => {
    const envelope = await run(example())
    expect(envelope.ok).toBe(true)
    expect(envelope.checkId).toBe('7c0309f3359ca502')
  })

  it('is the same whatever order the keys came in, and changes with the draft', async () => {
    const reordered = example().map((object) => Object.fromEntries(Object.entries(object).reverse()))
    expect((await run(reordered)).checkId).toBe('7c0309f3359ca502')
    const edited = example()
    edited[0] = { ...edited[0], metadata: { ...(edited[0].metadata as Record<string, unknown>), labels: { edited: 'yes' } } }
    expect((await run(edited)).checkId).not.toBe('7c0309f3359ca502')
  })

  it('is on a failing verdict too, and absent when the Builder step refused the draft before any check', async () => {
    const failing = example().filter((object) => object.kind !== 'Flex')
    const verdict = await run(failing)
    expect(verdict.ok).toBe(false)
    expect(verdict.checkId).toMatch(/^[0-9a-f]{16}$/)
    expect((await run(example(), undefined, 'no-such-builder')).checkId).toBeUndefined()
  })
})
