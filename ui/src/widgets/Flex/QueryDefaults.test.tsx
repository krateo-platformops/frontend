// @vitest-environment jsdom
/**
 * `queryDefaults` of a Flex: a page opened without a parameter is given the person's default, once
 * per session, never over what the address already says, and never again after they have changed it.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { QueryDefaults } from './QueryDefaults'

const Where = () => <span data-testid='where'>{useLocation().search}</span>
const Path = () => <span data-testid='path'>{useLocation().pathname}</span>
let go: ReturnType<typeof useNavigate>
const Nav = () => {
  go = useNavigate()
  return null
}

const mount = (search: string, defaults = [{ name: 'projects', value: 'team-a,team-b' }]) => render(
  <MemoryRouter initialEntries={[`/dashboard${search}`]}>
    <QueryDefaults defaults={defaults} />
    <Nav />
    <Where />
  </MemoryRouter>,
)

beforeEach(() => { sessionStorage.clear() })
afterEach(() => { cleanup() })

describe('QueryDefaults', () => {
  it('fills a parameter the address does not carry', () => {
    mount('')
    expect(screen.getByTestId('where').textContent).toBe('?projects=team-a%2Cteam-b')
  })

  it('leaves a parameter the address already carries', () => {
    mount('?projects=team-c')
    expect(screen.getByTestId('where').textContent).toBe('?projects=team-c')
  })

  it('keeps the other parameters of the address', () => {
    mount('?source=alerts')
    expect(screen.getByTestId('where').textContent).toBe('?source=alerts&projects=team-a%2Cteam-b')
  })

  it('does not apply again once the session has landed: a cleared scope stays cleared', () => {
    mount('')
    cleanup()
    mount('')
    expect(screen.getByTestId('where').textContent).toBe('')
  })

  it('settles a parameter that was already in the address, so clearing it later is respected', () => {
    mount('?projects=team-c')
    cleanup()
    mount('')
    expect(screen.getByTestId('where').textContent).toBe('')
  })

  it('applies nothing for an empty default, and does not touch the address', () => {
    mount('', [{ name: 'projects', value: '' }])
    expect(screen.getByTestId('where').textContent).toBe('')
  })

  it('replaces the entry instead of pushing one: Back leaves the page, it does not step through the default', async () => {
    render(
      <MemoryRouter initialEntries={['/prev', '/dashboard']} initialIndex={1}>
        <QueryDefaults defaults={[{ name: 'projects', value: 'team-a' }]} />
        <Nav />
        <Path />
        <Where />
      </MemoryRouter>,
    )
    expect(screen.getByTestId('where').textContent).toBe('?projects=team-a')
    await act(async () => { await go(-1) })
    expect(screen.getByTestId('path').textContent).toBe('/prev')
  })
})
