// @vitest-environment jsdom
/**
 * One notice per page for the parts the read-loop guard stopped: the parts report themselves and stay
 * quiet, the page says it once with one "Try again" for all, and a part with no page says it itself.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PageLoopNotice, PageLoopNoticeProvider, usePageNoticeSlot, useReportStopped } from './PageLoopNoticeContext'

const Part = ({ retry, stopped }: { retry: () => void; stopped: boolean }) => {
  const pageSpeaks = useReportStopped(stopped, retry)
  return <div data-testid='part'>{pageSpeaks ? 'page-speaks' : 'alone'}</div>
}

// A page's title: it claims the slot and says the notice itself, under its own text.
const PageTop = ({ name }: { name: string }) => {
  const holds = usePageNoticeSlot()
  return <header data-testid={name}>{name}{holds ? <PageLoopNotice /> : null}</header>
}

describe('PageLoopNoticeProvider', () => {
  afterEach(cleanup)

  it('says nothing while no part is stopped', () => {
    render(<PageLoopNoticeProvider><Part retry={vi.fn()} stopped={false} /></PageLoopNoticeProvider>)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('says it once for three stopped parts, and one Try again lifts all three', () => {
    const retries = [vi.fn(), vi.fn(), vi.fn()]
    render(
      <PageLoopNoticeProvider>
        {retries.map((retry, index) => <Part key={index} retry={retry} stopped />)}
      </PageLoopNoticeProvider>,
    )
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getAllByTestId('part').every((part) => part.textContent === 'page-speaks')).toBe(true)
    fireEvent.click(screen.getByRole('button'))
    retries.forEach((retry) => { expect(retry).toHaveBeenCalledTimes(1) })
  })

  it('the notice goes when the last stopped part is not stopped any more', () => {
    const retry = vi.fn()
    const { rerender } = render(<PageLoopNoticeProvider><Part retry={retry} stopped /></PageLoopNoticeProvider>)
    expect(screen.getAllByRole('status')).toHaveLength(1)
    rerender(<PageLoopNoticeProvider><Part retry={retry} stopped={false} /></PageLoopNoticeProvider>)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('is said under the first title on the page, and nowhere else', () => {
    render(<PageLoopNoticeProvider><PageTop name='first' /><PageTop name='second' /><Part retry={vi.fn()} stopped /></PageLoopNoticeProvider>)
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByTestId('first').querySelector('[role="status"]')).not.toBeNull()
    expect(screen.getByTestId('second').querySelector('[role="status"]')).toBeNull()
    expect(screen.getByText('Some parts of this page stopped updating')).toBeTruthy()
  })

  it('is said at the top when the page has no title', () => {
    const { container } = render(<PageLoopNoticeProvider><Part retry={vi.fn()} stopped /></PageLoopNoticeProvider>)
    expect(container.firstElementChild?.getAttribute('role')).toBe('status')
  })

  it('CONTROL: a part with no page around it does not report, so it says it under itself', () => {
    render(<Part retry={vi.fn()} stopped />)
    expect(screen.getByTestId('part').textContent).toBe('alone')
  })
})
