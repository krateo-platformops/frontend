import { describe, expect, it, vi } from 'vitest'

import { refusalNotice, refusalTitle } from './refusalTitle'

describe('refusalTitle', () => {
  it('uses the reason when present, else the phrase for the code', () => {
    expect(refusalTitle(403, { reason: 'Forbidden' })).toBe('403 - Forbidden')
    expect(refusalTitle(400, {})).toBe('400 - Bad Request')
    expect(refusalTitle(503, { reason: '  ' })).toBe('503 - Service Unavailable')
    expect(refusalTitle(599, {})).toBe('599 - Server Error')
  })
})

describe('refusalNotice', () => {
  const scrub = (text: string) => text.replace('secret', '***')
  const body = { message: 'denied secret', status: 'Failure' }

  it('describes with the scrubbed body message by default', async () => {
    const render = vi.fn()
    expect(await refusalNotice(400, body, scrub, undefined, render)).toEqual({ description: 'denied ***', message: '400 - Bad Request', own: false })
    expect(render).not.toHaveBeenCalled()
  })

  it('a literal errorMessage replaces the description; a jq one is rendered', async () => {
    expect((await refusalNotice(403, body, scrub, 'No.', vi.fn())).description).toBe('No.')
    const jq = ['$', '{.x}'].join('')
    const render = vi.fn(() => Promise.resolve('rendered'))
    expect((await refusalNotice(403, body, scrub, jq, render)).description).toBe('rendered')
    expect(render).toHaveBeenCalledWith(jq)
  })
})
