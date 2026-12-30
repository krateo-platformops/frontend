// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { crashFactsOf, logCrash, rememberOpenedAddress } from './crashFacts'

describe('what is said about an error', () => {
  afterEach(() => {
    rememberOpenedAddress('')
    vi.restoreAllMocks()
  })

  it('the browser\'s own words, on one line', () => {
    expect(crashFactsOf(new TypeError('x is not a function\n    at a.js:1:2'), '/dashboard').error).toBe('x is not a function')
  })

  it('only the kind of any other error: its words can be an answer\'s, or a person\'s', () => {
    expect(crashFactsOf(new Error('user mario cannot list secrets')).error).toBe('Error')
    expect(crashFactsOf(new SyntaxError('Unexpected token in "mario"')).error).toBe('SyntaxError')
    expect(crashFactsOf('mario').error).toBe('Error')
    expect(crashFactsOf(undefined).error).toBe('Error')
  })

  it('no address, no query, and none of the values the page was opened with', () => {
    rememberOpenedAddress('?code=THE-CODE&kind=oidc')
    const said = crashFactsOf(new TypeError('Failed at https://portal.example/auth?code=abc for THE-CODE with ?state=xyz')).error
    expect(said).not.toMatch(/portal\.example|THE-CODE|abc|xyz|code=/)
  })

  it('the first part of the address only', () => {
    expect(crashFactsOf(new Error(''), '/compositions/a-team/a-name').page).toBe('/compositions')
    expect(crashFactsOf(new Error(''), '/').page).toBe('/')
  })

  it('writes the log line from the same facts', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    logCrash(new Error('user mario'))
    expect(log).toHaveBeenCalledTimes(1)
    expect(String(log.mock.calls[0][0])).not.toContain('mario')
  })
})
