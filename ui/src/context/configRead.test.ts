import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fetchConfig } from './ConfigContext'
import { CONFIG_LIMIT_MS, readConfig, startEarlyConfigRead, takeEarlyConfigRead } from './configRead'

const PRESET = { api: { INIT: '/init' }, login: { name: 'Preset' }, params: {} }
let answers: Record<string, () => Response>
let asked: string[]

beforeEach(() => {
  asked = []
  answers = {
    '/config/brand.json': () => new Response('not found', { status: 404 }),
    '/config/config.json': () => new Response(JSON.stringify(PRESET), { status: 200 }),
  }
  vi.stubGlobal('fetch', vi.fn((path: string) => {
    asked.push(path)

    return Promise.resolve(answers[path]())
  }))
  takeEarlyConfigRead()
})
afterEach(() => { vi.unstubAllGlobals() })

describe('the start-up read of config.json and brand.json', () => {
  it('asks for BOTH in the same tick: brand.json does not wait for config.json', () => {
    readConfig()
    expect(asked).toEqual(['/config/config.json', '/config/brand.json'])
  })

  it('a brand.json that is absent leaves config.json as it came, silently', async () => {
    const read = readConfig()
    expect(await read.full).toEqual(PRESET)
    expect(await read.configJson).toEqual(PRESET)
  })

  it('a saved brand wins over the preset, key by key', async () => {
    answers['/config/brand.json'] = () => new Response(JSON.stringify({ login: { name: 'Own' } }), { status: 200 })
    const config = await readConfig().full
    expect((config.login as { name?: string }).name).toBe('Own')
  })

  it('a config.json that cannot be read is an error for whoever awaits it, once', async () => {
    answers['/config/config.json'] = () => new Response('', { status: 500, statusText: 'boom' })
    const read = readConfig()
    await expect(read.configJson).rejects.toThrow('Failed to fetch config')
    await expect(read.full).rejects.toThrow('Failed to fetch config')
  })

  it('a config.json that holds no settings is an error, not a portal without services', async () => {
    for (const body of ['{}', 'null', '"text"', '<!DOCTYPE html>']) {
      answers['/config/config.json'] = () => new Response(body, { status: 200 })
      // eslint-disable-next-line no-await-in-loop -- one answer after the other, on purpose
      await expect(readConfig().full).rejects.toThrow()
    }
  })

  it('a config.json that never answers is given up, and its request ended; a brand.json that never answers is the default look', async () => {
    vi.useFakeTimers()
    try {
      const signals: (AbortSignal | undefined)[] = []
      let hangs = '/config/config.json'
      vi.stubGlobal('fetch', vi.fn((path: string, init?: RequestInit) => {
        if (path !== hangs) { return Promise.resolve(answers[path]()) }
        signals.push(init?.signal ?? undefined)
        return new Promise(() => undefined)
      }))
      const given = expect(readConfig().full).rejects.toThrow('no answer in time')
      await vi.advanceTimersByTimeAsync(CONFIG_LIMIT_MS)
      await given
      expect(signals[0]?.aborted).toBe(true)
      hangs = '/config/brand.json'
      const read = readConfig().full
      await vi.advanceTimersByTimeAsync(CONFIG_LIMIT_MS)
      expect(await read).toEqual(PRESET)
    } finally {
      vi.useRealTimers()
    }
  })

  it('the provider takes the early read once: two files for start-up and the provider together, and a later ask reads again', async () => {
    startEarlyConfigRead()
    startEarlyConfigRead()
    expect(asked).toHaveLength(2)
    await fetchConfig()
    expect(asked).toHaveLength(2)
    await fetchConfig()
    expect(asked).toHaveLength(4)
  })
})
