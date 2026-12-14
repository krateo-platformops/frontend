// @vitest-environment jsdom
/**
 * Alert's optional `actions`: Buttons drawn inside the box, at its end. Each names a widget in the
 * refs; one the caller may not use is absent from the refs and draws nothing; without the field the
 * alert is the same markup as before.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The child is fetched by endpoint; here it is a button that says which one it is.
vi.mock('../../components/WidgetRenderer', () => ({
  default: ({ widgetEndpoint }: { widgetEndpoint: string }) => <button data-testid='action' type='button'>{widgetEndpoint}</button>,
}))

import Alert, { type AlertWidgetData } from './Alert'

afterEach(() => { cleanup() })

const refs = {
  items: [
    { allowed: true, id: 'recheck', path: '/call?b=recheck', payload: {}, verb: 'GET' as const },
    { allowed: true, id: 'edit', path: '/call?b=edit', payload: {}, verb: 'GET' as const },
  ],
}

const renderAlert = (widgetData: AlertWidgetData, resourcesRefs = refs) =>
  render(<Alert resourcesRefs={resourcesRefs} uid='a' widgetData={widgetData} />)

describe('Alert actions', () => {
  it('draws each named widget inside the alert box, in order', () => {
    const { container } = renderAlert({ actions: [{ resourceRefId: 'recheck' }, { resourceRefId: 'edit' }], title: 'Not reachable' })

    const slot = container.querySelector('.ant-alert-actions')
    expect(slot).not.toBeNull()
    expect(container.querySelector('.ant-alert')!.contains(slot)).toBe(true)
    expect(screen.getAllByTestId('action').map((el) => el.textContent)).toEqual(['/call?b=recheck', '/call?b=edit'])
  })

  it('also draws them when the alert has a tag, details or rows', () => {
    renderAlert({ actions: [{ resourceRefId: 'recheck' }], details: 'full text', rows: ['a'], tag: 'Down', title: 'T' })
    expect(screen.getAllByTestId('action')).toHaveLength(1)
  })

  it('draws nothing for an entry the caller may not use, and no slot when none is left', () => {
    const { container } = renderAlert({ actions: [{ resourceRefId: 'missing' }], title: 'T' })
    expect(screen.queryByTestId('action')).toBeNull()
    expect(container.querySelector('.ant-alert-actions')).toBeNull()
  })

  it('without the field it is the alert it was: no action slot', () => {
    const { container } = renderAlert({ title: 'T' })
    expect(container.querySelector('.ant-alert-actions')).toBeNull()
  })
})
