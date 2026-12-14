// @vitest-environment jsdom
/**
 * A page that ignores the header's scope (FE-C6): the root widget's `krateo.io/scope-ignored: "true"` is read
 * when the page root answers, offered to the header, and cleared when the page goes.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { Widget } from '../types/Widget'

import { PageRootProvider, usePageRoot } from './PageRootContext'
import { PageScopeProvider, scopeIgnoredOf, usePageScopeIgnored } from './PageScopeContext'

const rootWith = (value?: unknown) => ({ metadata: { annotations: value === undefined ? undefined : { 'krateo.io/scope-ignored': value }, uid: 'u' } }) as unknown as Widget

afterEach(cleanup)

describe('scopeIgnoredOf', () => {
  it('is true only for an explicit "true"', () => {
    expect(scopeIgnoredOf(rootWith('true'))).toBe(true)
    for (const value of ['false', '', 'yes', true, 1, undefined]) {
      expect(scopeIgnoredOf(rootWith(value))).toBe(false)
    }
    expect(scopeIgnoredOf(undefined)).toBe(false)
  })
})

const Header = () => <span data-testid='state'>{usePageScopeIgnored() ? 'ignored' : 'used'}</span>
const Root = ({ widget }: { widget: Widget }) => {
  const root = usePageRoot()
  return <button onClick={() => root?.resolved(widget)} type='button'>answer</button>
}

const shell = (widget: Widget, mounted = true) => (
  <PageScopeProvider>
    <Header />
    {mounted ? <PageRootProvider endpoint='/call?x'><Root widget={widget} /></PageRootProvider> : null}
  </PageScopeProvider>
)

describe('the page root reports into the header', () => {
  it('a page that declares it ignores the scope turns the header state on, and leaving the page turns it off', () => {
    const { rerender } = render(shell(rootWith('true')))
    expect(screen.getByTestId('state').textContent).toBe('used')
    act(() => { screen.getByRole('button', { name: 'answer' }).click() })
    expect(screen.getByTestId('state').textContent).toBe('ignored')
    rerender(shell(rootWith('true'), false))
    expect(screen.getByTestId('state').textContent).toBe('used')
  })

  it('a page that says nothing uses the scope', () => {
    render(shell(rootWith()))
    act(() => { screen.getByRole('button', { name: 'answer' }).click() })
    expect(screen.getByTestId('state').textContent).toBe('used')
  })

  it('outside the shell (no provider) reporting is a no-op', () => {
    render(<PageRootProvider endpoint='/call?x'><Root widget={rootWith('true')} /></PageRootProvider>)
    act(() => { screen.getByRole('button', { name: 'answer' }).click() })
    expect(screen.getByRole('button', { name: 'answer' })).toBeTruthy()
  })
})
