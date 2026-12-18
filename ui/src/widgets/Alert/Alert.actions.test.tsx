// @vitest-environment jsdom
/**
 * Alert's optional `actions`: Buttons drawn inside the box, at its end. Each names a widget in the
 * refs; one the caller may not use is absent from the refs and draws nothing; without the field the
 * alert is the same markup as before.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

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

describe('Alert rowItems', () => {
  it('draws keyed lines after the plain rows, in the viewer language', async () => {
    const { i18n, resolveMessageKeys, setLocale } = await import('../../i18n')
    i18n.addResourceBundle('en', 'translation', { 'test.alert.step': 'Check {name}' }, true, true)
    i18n.addResourceBundle('it', 'translation', { 'test.alert.step': 'Controlla {name}' }, true, true)
    const data = () => resolveMessageKeys({ rowItems: [{ text: 'Check x', textKey: 'test.alert.step', textParams: { name: 'x' } }], rows: ['first'], title: 'T' }) as AlertWidgetData
    const en = renderAlert(data())
    expect([...en.container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['first', 'Check x'])
    cleanup()
    await setLocale('it')
    const it = renderAlert(data())
    expect([...it.container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['first', 'Controlla x'])
    await setLocale('en')
  })

  it('lets the buttons wrap under the text in a narrow box: the alert wraps, and only an alert with buttons', () => {
    const withButtons = renderAlert({ actions: [{ resourceRefId: 'recheck' }], title: 'T' })
    expect(withButtons.container.querySelector('.ant-alert')!.className).toMatch(/withActions/)
    cleanup()
    // The compact alert with buttons wraps the same way, and stays the compact one.
    const compact = renderAlert({ actions: [{ resourceRefId: 'recheck' }], compact: true, description: 'text', title: 'T' })
    expect(compact.container.querySelector('.ant-alert')!.className).toMatch(/compact.*withActions|withActions.*compact/)
    cleanup()
    const plain = renderAlert({ title: 'T' })
    expect(plain.container.querySelector('.ant-alert')!.className).not.toMatch(/withActions/)
    const css = readFileSync(join(__dirname, 'Alert.module.css'), 'utf8')
    expect(css).toMatch(/\.withActions\s*\{[^}]*flex-wrap:\s*wrap;/)
    expect(css).toMatch(/\.ant-alert-content\)\s*\{[^}]*flex:\s*1 1 16em;/)
  })
})
