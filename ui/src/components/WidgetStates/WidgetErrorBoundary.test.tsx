// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import WidgetErrorBoundary from './WidgetErrorBoundary'

const copied = vi.hoisted(() => vi.fn())
vi.mock('../../utils/writeClipboard', () => ({
  writeClipboard: (text: string) => {
    copied(text)

    return Promise.resolve(true)
  },
}))

/**
 * The app shipped with NO error boundary anywhere — zero `componentDidCatch` /
 * `getDerivedStateFromError` in the tree — on React 19, whose default for an uncaught render
 * error is to unmount the whole tree. A widget handed malformed `widgetDataTemplate` output
 * (which `--dry-run=server` never validates) therefore blanked the PAGE rather than failing in
 * place. These tests pin the two properties that fix depends on: it catches, and it stays scoped.
 */

const Boom = ({ message }: { message: string }): React.ReactElement => {
  throw new Error(message)
}

describe('WidgetErrorBoundary', () => {
  beforeEach(() => {
    // React logs caught render errors to console.error; silence it so the suite output stays
    // readable, but keep the spy so a test can assert we logged.
    vi.spyOn(console, 'error').mockImplementation(() => { /* silenced */ })
  })
  // No global auto-cleanup in this suite, so unmount between tests — otherwise the
  // accumulated DOM makes every getByTestId('widget-error') ambiguous.
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('catches a render throw and shows the widget error card instead of unmounting', () => {
    render(
      <WidgetErrorBoundary>
        <Boom message='legend expected an array, received a string' />
      </WidgetErrorBoundary>,
    )

    expect(screen.getByTestId('widget-error')).toBeTruthy()
    // A plain sentence, never the thrown message: that is the exception's text, not the reader's.
    expect(screen.getByText('This part of the page could not be shown. The rest of the page still works.')).toBeTruthy()
    expect(screen.queryByText(/legend expected an array/)).toBeNull()
  })

  it('a part whose file could not be fetched has its own words and ONE button, Reload page', () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    const Missing = (): React.ReactElement => { throw new TypeError('Failed to fetch dynamically imported module: https://p/assets/A-1.js') }
    window.sessionStorage.setItem('krateo:stale-chunk-reload:https://p/assets/A-1.js', '1')
    render(<WidgetErrorBoundary><Missing /></WidgetErrorBoundary>)

    expect(screen.getByText('This part of the page couldn’t be loaded')).toBeTruthy()
    expect(screen.getByText('The rest of the page still works. Reload the page to try again.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
    expect(screen.getAllByRole('button', { name: /Reload page/ })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Reload page' }))
    expect(reload).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it('contains the failure — siblings outside the boundary still render', () => {
    render(
      <div>
        <WidgetErrorBoundary>
          <Boom message='bad shape' />
        </WidgetErrorBoundary>
        <p>sibling widget</p>
      </div>,
    )

    expect(screen.getByTestId('widget-error')).toBeTruthy()
    // This is the property that keeps "3 failing widgets among 10" showing the other 7.
    expect(screen.getByText('sibling widget')).toBeTruthy()
  })

  it('renders children untouched when nothing throws', () => {
    render(
      <WidgetErrorBoundary>
        <p>healthy widget</p>
      </WidgetErrorBoundary>,
    )

    expect(screen.getByText('healthy widget')).toBeTruthy()
    expect(screen.queryByTestId('widget-error')).toBeNull()
  })

  it('un-latches when resetKey changes, so a refetch that fixes the data recovers', () => {
    // Without this, a transiently-bad payload would leave the widget stuck on its first bad
    // render forever, even after a refetch delivered something valid.
    const Harness = () => {
      const [tick, setTick] = useState(0)
      return (
        <div>
          <button onClick={() => { setTick(1) }} type='button'>refetch</button>
          <WidgetErrorBoundary resetKey={tick}>
            {tick === 0 ? <Boom message='transient bad shape' /> : <p>recovered</p>}
          </WidgetErrorBoundary>
        </div>
      )
    }
    const { getByText, queryByTestId } = render(<Harness />)

    expect(queryByTestId('widget-error')).toBeTruthy()
    // fireEvent, not a raw DOM .click() — the latter bypasses React's act() batching so the
    // state update never flushes before the assertion.
    fireEvent.click(getByText('refetch'))
    expect(getByText('recovered')).toBeTruthy()
    expect(queryByTestId('widget-error')).toBeNull()
  })

  it('logs the component stack so the offending widget is identifiable', () => {
    render(
      <WidgetErrorBoundary widgetId='Card alerts-summary'>
        <Boom message='bad shape' />
      </WidgetErrorBoundary>,
    )

    const logged = (console.error as unknown as { mock: { calls: unknown[][] } }).mock.calls
    expect(logged.some((args) => String(args[0]).includes('Card alerts-summary'))).toBe(true)
  })
})

describe('WidgetErrorBoundary stale chunk', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  const run = (error: Error): ReturnType<typeof vi.fn> => {
    window.sessionStorage.clear()
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    vi.spyOn(console, 'error').mockImplementation(() => { /* silenced */ })
    vi.spyOn(console, 'info').mockImplementation(() => { /* silenced */ })
    const Throw = (): React.ReactElement => { throw error }
    render(<WidgetErrorBoundary><Throw /></WidgetErrorBoundary>)
    return reload
  }
  it('reloads once when the lazy widget chunk is missing', () => {
    const reload = run(new TypeError('Failed to fetch dynamically imported module: https://p/assets/BarChart-X.js'))
    expect(reload).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('widget-error')).toBeTruthy()
  })
  it('does not reload for an ordinary widget error', () => {
    expect(run(new Error('boom')).mock.calls.length).toBe(0)
  })

  describe('what a person can do (FE-D2)', () => {
    it('offers Retry, Reload page and Copy details, and Retry draws the widget again', () => {
      const flag = { fail: true }
      const Flaky = () => {
        if (flag.fail) { throw new Error('boom') }
        return <p>recovered</p>
      }
      render(<WidgetErrorBoundary><Flaky /></WidgetErrorBoundary>)
      expect(screen.getByRole('button', { name: 'Reload page' })).toBeTruthy()
      expect(screen.getByRole('button', { name: /Copy details/ })).toBeTruthy()
      flag.fail = false
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
      expect(screen.getByText('recovered')).toBeTruthy()
    })

    it('copies the technical message with the details, and never draws it', async () => {
      render(<WidgetErrorBoundary widgetId='alerts-summary'><Boom message='legend expected an array' /></WidgetErrorBoundary>)
      expect(screen.queryByText(/legend expected an array/)).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: /Copy details/ }))
      await waitFor(() => { expect(copied).toHaveBeenCalled() })
      const text = String(copied.mock.calls.at(-1)?.[0])
      expect(text).toContain('alerts-summary')
      expect(text).toContain('legend expected an array')
    })
  })
})
