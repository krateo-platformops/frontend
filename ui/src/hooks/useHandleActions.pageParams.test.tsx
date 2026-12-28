// @vitest-environment jsdom
/* eslint-disable no-template-curly-in-string -- `${id}` is the placeholder syntax under test */
/**
 * THE PAGE'S PARAMS IN A DRAWER AND IN A DIALOG. Both are mounted once, beside the page, outside the route that
 * serves it, so react-router's `useParams()` is empty there. An action written for `/groups/:id` must still
 * send its request to that group's address, from the form in the drawer or the dialog as from the page.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App, Modal } from 'antd'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PageParamsProvider } from '../context/PageParamsContext'
import { createServiceCall } from '../transport/serviceCall'
import { type WidgetTransport, WidgetTransportProvider } from '../transport/widgetTransport'
import type { WidgetAction } from '../types/Widget'
import { DrawerProvider } from '../widgets/Drawer/DrawerContext'
import { ModalProvider } from '../widgets/Modal/ModalContext'

import { useHandleAction } from './useHandleActions'

// under vitest the hook's `antd/es/app/useApp` and the `antd` App mounted below are different module instances
vi.mock('antd/es/app/useApp', async () => {
  const antd = await import('antd')
  return { default: () => antd.App.useApp() }
})
vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' }, params: {} }, isLoading: false }),
}))
vi.mock('../context/RoutesContext', () => ({
  useRoutesContext: () => ({ reloadRoutes: vi.fn(), routes: [] }),
}))

const add: WidgetAction = { id: 'add', method: 'POST', path: '/${id}/people', service: 'groups', type: 'service' }
const describeGroup: WidgetAction = { id: 'describe', method: 'PATCH', path: '/${id}', service: 'groups', type: 'service' }

const Send = ({ action }: { action: WidgetAction }) => {
  const { handleAction } = useHandleAction()
  return <button onClick={() => { void handleAction(action, { items: [] }, { name: 'ada' }) }} type='button'>send</button>
}

const HOSTS: [string, (children: ReactNode) => ReactNode][] = [
  ['a drawer', (children) => <DrawerProvider close={() => undefined} footerSlot={document.body} setDrawerData={() => undefined}><aside>{children}</aside></DrawerProvider>],
  ['a dialog', (children) => <Modal footer={null} open><ModalProvider>{children}</ModalProvider></Modal>],
]

afterEach(() => { vi.restoreAllMocks() })

describe.each(HOSTS)('an action sent from %s opened over /groups/:id', (_host, open) => {
  it.each([
    ['POST', add, '/identity/v1/groups/g-7/people'],
    ['PATCH', describeGroup, '/identity/v1/groups/g-7'],
  ])('%s goes to the address of the group on screen', async (method, action, address) => {
    const sent = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(new Response(null, { status: 204 })))
    const transport = {
      fetch: vi.fn(),
      identity: 'signed-in',
      live: false,
      onUnauthorized: vi.fn(),
      service: createServiceCall({ groups: { prefix: '/identity/v1/groups' } }, { tokenFor: () => Promise.resolve('SESSION') }, sent),
      session: { getAccessToken: () => 'SESSION', subscribeSse: () => () => undefined },
      writes: true,
    } as unknown as WidgetTransport

    render(
      <QueryClientProvider client={new QueryClient()}>
        <App>
          <WidgetTransportProvider value={transport}>
            <MemoryRouter initialEntries={['/groups/g-7']}>
              {/* beside the page, not inside the route that serves it */}
              <PageParamsProvider routes={[{ element: null, path: '/groups/:id' }]}>{open(<Send action={action} />)}</PageParamsProvider>
            </MemoryRouter>
          </WidgetTransportProvider>
        </App>
      </QueryClientProvider>
    )
    fireEvent.click(screen.getByRole('button', { name: 'send' }))
    // every change is confirmed first: the dialog's last button is the one that sends
    const confirm = await waitFor(() => {
      const buttons = document.querySelectorAll<HTMLButtonElement>('.ant-modal-confirm-btns button')
      expect(buttons.length).toBeGreaterThan(0)
      return buttons[buttons.length - 1]
    })
    fireEvent.click(confirm)

    await waitFor(() => { expect(sent).toHaveBeenCalledTimes(1) })
    const [[url, init]] = sent.mock.calls
    expect(url).toBe(address)
    expect(init?.method).toBe(method)
  })
})
