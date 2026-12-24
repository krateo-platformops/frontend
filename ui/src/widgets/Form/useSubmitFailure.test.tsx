// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { PageActionExtrasProvider, PageActionExtrasReset } from '../../context/PageActionExtrasContext'
import type { ActionFailure } from '../../hooks/actionFailure'

import { useSubmitFailure } from './useSubmitFailure'

afterEach(cleanup)

const refused: ActionFailure = { kind: 'http', message: 'membership_changed', reason: 'Conflict', status: 409 }

type Failure = ReturnType<typeof useSubmitFailure>

/** One Form's hook, drawn in a mount of its own: `drawn.current` is the hook of the latest mount. */
const drawn: { current: Failure | null } = { current: null }
const Probe = ({ formKey }: { formKey: string }) => {
  drawn.current = useSubmitFailure(formKey)
  return <span>{drawn.current.failure?.message ?? 'none'}</span>
}

describe('the refusal of a Form is the state of its last submit, not of its mount', () => {
  it('a Form that mounts again on the same page shows the refusal it showed', () => {
    const view = render(<PageActionExtrasProvider><Probe formKey='uid-add' /></PageActionExtrasProvider>)
    act(() => { drawn.current?.show(refused) })
    expect(view.container.textContent).toBe('membership_changed')
    // The reread draws the loading state: the Form unmounts and mounts again, below the same page.
    view.rerender(<PageActionExtrasProvider><span /></PageActionExtrasProvider>)
    view.rerender(<PageActionExtrasProvider><Probe formKey='uid-add' /></PageActionExtrasProvider>)
    expect(view.container.textContent).toBe('membership_changed')
  })

  it('the next submit ends it, and a mount after that shows nothing', () => {
    const view = render(<PageActionExtrasProvider><Probe formKey='uid-add' /></PageActionExtrasProvider>)
    act(() => { drawn.current?.show(refused) })
    act(() => { drawn.current?.clear() })
    view.rerender(<PageActionExtrasProvider><span /></PageActionExtrasProvider>)
    view.rerender(<PageActionExtrasProvider><Probe formKey='uid-add' /></PageActionExtrasProvider>)
    expect(view.container.textContent).toBe('none')
  })

  it('it belongs to its own Form: another Form of the page does not show it', () => {
    const view = render(<PageActionExtrasProvider><Probe formKey='uid-add' /></PageActionExtrasProvider>)
    act(() => { drawn.current?.show(refused) })
    view.rerender(<PageActionExtrasProvider><span /></PageActionExtrasProvider>)
    view.rerender(<PageActionExtrasProvider><Probe formKey='uid-other' /></PageActionExtrasProvider>)
    expect(view.container.textContent).toBe('none')
  })

  it('leaving the page drops it: the next page root starts with no refusal', () => {
    const first = render(<PageActionExtrasProvider><Probe formKey='uid-add' /></PageActionExtrasProvider>)
    act(() => { drawn.current?.show(refused) })
    first.unmount()
    const second = render(<PageActionExtrasProvider><Probe formKey='uid-add' /></PageActionExtrasProvider>)
    expect(second.container.textContent).toBe('none')
  })

  it('a Form outside a page root (a drawer) keeps its refusal while it is mounted and nothing beyond', () => {
    const view = render(<PageActionExtrasReset><Probe formKey='uid-add' /></PageActionExtrasReset>)
    act(() => { drawn.current?.show(refused) })
    expect(view.container.textContent).toBe('membership_changed')
    view.rerender(<PageActionExtrasReset><span /></PageActionExtrasReset>)
    view.rerender(<PageActionExtrasReset><Probe formKey='uid-add' /></PageActionExtrasReset>)
    expect(view.container.textContent).toBe('none')
  })
})
