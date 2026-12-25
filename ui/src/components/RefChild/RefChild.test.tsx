// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs } from '../../types/Widget'

import RefChild, { refChildState } from './RefChild'

vi.mock('../WidgetRenderer', () => ({
  default: ({ widgetEndpoint }: { widgetEndpoint: string }) => <div data-testid='rendered'>{widgetEndpoint}</div>,
}))

const refs = (items: { allowed?: boolean; id: string; path?: string }[]): ResourcesRefs =>
  ({ items } as unknown as ResourcesRefs)

// The list a container actually receives: WidgetRenderer has ALREADY filtered allowed:false out,
// and the ids it removed arrive separately. Both fixtures below mirror that shape exactly.
const ALLOWED = refs([{ id: 'good', path: '/widgets/good' }])

describe('RefChild — X4: one visible result for one authoring mistake', () => {
  it('renders the widget when the ref resolves', () => {
    render(<RefChild resourceRefId='good' resourcesRefs={ALLOWED} />)
    expect(screen.getByTestId('rendered').textContent).toBe('/widgets/good')
  })

  it('renders a VISIBLE error for a dangling ref, in plain words: no field name, no doubled noun; the id goes to the console only', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { container } = render(<RefChild label='column' resourceRefId='typo-ref-id' resourcesRefs={ALLOWED} />)
    expect(screen.getByText('This part of the page can’t be shown')).toBeTruthy()
    expect(screen.getByText('The rest of the page works. If this stays after a reload, tell an administrator.')).toBeTruthy()
    expect(container.textContent).not.toContain('typo-ref-id')
    expect(container.textContent).not.toContain('resourceRefId')
    expect(warn.mock.calls.some((call) => String(call[0]).includes('typo-ref-id'))).toBe(true)
    warn.mockRestore()
  })

  it('renders a COMPACT marker at inline density, not a full Result', () => {
    const { container } = render(
      <RefChild density='inline' label='cell' resourceRefId='typo' resourcesRefs={ALLOWED} />,
    )
    // A Result inside a table cell would destroy row height.
    expect(container.querySelector('.ant-result')).toBeNull()
    expect(container.querySelector('.anticon-warning')).toBeTruthy()
  })
})

describe('RefChild: every part without an address says so once', () => {
  const NO_PATH = { items: [{ allowed: true, id: 'a' }, { allowed: true, id: 'b' }, { allowed: true, id: 'c' }] } as unknown as ResourcesRefs
  const SOME_PATH = { items: [{ allowed: true, id: 'a' }, { allowed: true, id: 'b', path: '/widgets/b' }, { allowed: true, id: 'c' }] } as unknown as ResourcesRefs

  it('three children, none with an address: the sentence appears once, in the place of the first', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { container } = render(<>{['a', 'b', 'c'].map((id) => <RefChild key={id} resourceRefId={id} resourcesRefs={NO_PATH} />)}</>)
    expect(screen.getAllByText('This part of the page can’t be shown')).toHaveLength(1)
    expect(container.textContent).not.toContain('resourceRefId')
    warn.mockRestore()
  })

  it('the later ones are state "repeat", so a Row drops their column', () => {
    expect(refChildState('a', NO_PATH)).toBe('dangling')
    expect(refChildState('b', NO_PATH)).toBe('repeat')
  })

  it('CONTROL: when some child has an address, each one without it is shown', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    render(<>{['a', 'c'].map((id) => <RefChild key={id} resourceRefId={id} resourcesRefs={SOME_PATH} />)}</>)
    expect(screen.getAllByText('This part of the page can’t be shown')).toHaveLength(2)
    expect(refChildState('c', SOME_PATH)).toBe('dangling')
    warn.mockRestore()
  })
})

describe('RefChild — X2: a denial reads as absence', () => {
  it('renders NOTHING for an RBAC-denied ref, not an error', () => {
    const { container } = render(
      <RefChild deniedRefIds={['secret']} resourceRefId='secret' resourcesRefs={ALLOWED} />,
    )
    expect(container.innerHTML).toBe('')
  })

  it('does not leak the denied id into the DOM in any form', () => {
    const { container } = render(
      <RefChild deniedRefIds={['secret']} resourceRefId='secret' resourcesRefs={ALLOWED} />,
    )
    expect(container.innerHTML).not.toContain('secret')
  })

  it('stays silent at inline density too — density must not change the disclosure decision', () => {
    const { container } = render(
      <RefChild deniedRefIds={['secret']} density='inline' resourceRefId='secret' resourcesRefs={ALLOWED} />,
    )
    expect(container.innerHTML).toBe('')
  })
})

describe('refChildState — what Row needs to know before it renders a column', () => {
  it('reports ok for a resolvable ref', () => {
    expect(refChildState('good', ALLOWED)).toBe('ok')
  })

  it('reports denied ONLY when the id is in the denied list', () => {
    expect(refChildState('secret', ALLOWED, ['secret'])).toBe('denied')
  })

  it('reports dangling for an unknown id with no denial recorded', () => {
    expect(refChildState('typo', ALLOWED, ['secret'])).toBe('dangling')
  })

  it('treats an absent denied list as "nothing was denied", never as "everything was"', () => {
    expect(refChildState('typo', ALLOWED)).toBe('dangling')
  })
})
