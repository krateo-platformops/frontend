// @vitest-environment jsdom
/**
 * The refused page is named in the viewer's language. The nav's items carry `label` (English) beside `labelKey`;
 * the renderer resolves the key before the Menu sees the items, so the refused route's title is the translated label.
 * Here the real resolver and the real nav model feed the real page, for an Italian viewer. The page is reached through its own route (a refused page stays registered; its read answers 403), and a parameterised page is found by the router's matching.
 */
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n'
import { resolveWidgetKeys } from '../../i18n/resolveWidget'
import type { Widget } from '../../types/Widget'
import { buildNavModel, type InlineNavItem } from '../../widgets/Menu/navModel'

let mockDenied: Array<{ path: string; title: string }> = []
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ deniedRoutes: mockDenied, menuRoutes: [] }) }))

const { ForbiddenPage } = await import('./ForbiddenPage')

afterEach(async () => {
  cleanup()
  await setLocale('en')
})

describe('the refused page for an Italian viewer', () => {
  it('names the page with the translated label, not the English literal', async () => {
    await setLocale('it')
    const menu = {
      apiVersion: 'widgets.templates.krateo.io/v1beta1',
      kind: 'Menu',
      status: {
        resourcesRefs: { items: [{ allowed: true, id: 'ok', path: '/call?x', payload: {}, verb: 'GET' }] },
        widgetData: { items: [
          { label: 'Dashboard', order: 1, path: '/dashboard', resourceRefId: 'ok' },
          { label: 'Agents', labelKey: 'app.agents.nav.label', order: 2, path: '/agents/{name}', resourceRefId: 'refused' },
        ] },
      },
    } as unknown as Widget
    const { status } = resolveWidgetKeys(menu, 'Menu @ test')
    if (typeof status === 'string') { throw new Error('the menu has no status') }
    mockDenied = buildNavModel((status.widgetData as { items: InlineNavItem[] }).items, status.resourcesRefs ?? { items: [] }, 'ns', ['refused'], {}).denied

    render(<MemoryRouter initialEntries={['/agents/one']}><ForbiddenPage /></MemoryRouter>)
    expect(document.body.textContent).toMatch(/Agenti/)
    expect(document.body.textContent).not.toMatch(/Agents/)
  })
})
