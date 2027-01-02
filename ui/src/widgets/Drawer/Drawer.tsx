import { Drawer as AntdDrawer } from 'antd'
import { useState, useSyncExternalStore } from 'react'

import { DrawerHeader, drawerCloseProps } from '../../components/DrawerHeader/DrawerHeader'
import WidgetRenderer from '../../components/WidgetRenderer'
import { StaleNoteScope } from '../../context/StaleNoteContext'
import { WidgetExtrasProvider } from '../../context/WidgetExtrasContext'
import { LAYER } from '../../theme/layers'
import { askToLeave } from '../../utils/leaveGuard'
import { focusReturn, useFocusReturn } from '../../utils/returnFocus'

import { type DrawerData, DrawerProvider } from './DrawerContext'

interface DrawerProps {
  /** request extras for the opened widget, from the row a row action was fired for (see actionNavigate.ts `rowExtras`) */
  extras?: Record<string, unknown> | undefined
  widgetEndpoint: string
  size?: 'default' | 'large' | undefined
  title?: string | undefined
}

// --- module-level open-state store (survives every React remount). #37 -----------------------------
// The Drawer is mounted inside the ShellRoute subtree, which React unmounts+remounts whenever the
// server-driven Layout refreshes (and, until frontend 1.8.75, on every route registration through
// <RouterProvider key={routerVersion}>; the router is now built once). A React `useState` for isOpen
// would reset to false on any such remount, so an open drawer (e.g. Deploy-to-fleet) would vanish
// under the user within ~30-90s. Keeping {isOpen, properties} OUTSIDE the React tree means no
// remount at any level can close it — the component re-reads the live store on mount. Mirrors the Notifications drawer store (NotificationsContext.tsx).
interface DrawerState {
  isOpen: boolean
  properties: DrawerProps | null
}

let drawerState: DrawerState = { isOpen: false, properties: null }
const listeners = new Set<() => void>()

const store = {
  getSnapshot: (): DrawerState => drawerState,
  set: (next: DrawerState): void => {
    drawerState = next
    listeners.forEach((listener) => { listener() })
  },
  subscribe: (callback: () => void): (() => void) => {
    listeners.add(callback)
    return () => { listeners.delete(callback) }
  },
}
// ---------------------------------------------------------------------------------------------------

const returning = focusReturn()

export const openDrawer = (properties: DrawerProps) => {
  // A drawer that replaces its own content keeps the opener it had.
  if (!drawerState.isOpen) { returning.remember() }
  store.set({ isOpen: true, properties })
}

export const closeDrawer = () => {
  // Keep the last properties (matches the pre-#37 behaviour: closing never cleared them) so the panel's
  // close transition still renders; `destroyOnHidden` tears the content down, the next openDrawer replaces.
  store.set({ isOpen: false, properties: drawerState.properties })
}

const Drawer = () => {
  const { isOpen, properties } = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const [drawerData, setDrawerData] = useState<DrawerData>({})
  const [footerSlot, setFooterSlot] = useState<HTMLElement | null>(null)
  useFocusReturn(isOpen, returning)

  if (!properties) {
    return null
  }

  const { extras, size, title, widgetEndpoint } = properties
  const close = () => {
    closeDrawer()
    setDrawerData({})
  }
  // The ONE way a person leaves the drawer: the X, the mask, Escape, and the Cancel a form in it offers
  // (DrawerContext's `close`). A form in the drawer that holds changes asks first (utils/leaveGuard.ts). A
  // finished write closes the drawer through closeDrawer itself, not through here, so it is never asked.
  const leave = () => {
    if (!askToLeave('drawer', close)) { close() }
  }

  return (
    <AntdDrawer
      // #86 §0.10: shared close placement (X at the END), from the one drawerCloseProps source.
      closable={drawerCloseProps.closable}
      destroyOnHidden
      extra={drawerData.extra}
      // No focus trap: antd's default pulls focus back into the drawer, and the Agentiko rail beside it
      // (never overlaid, see rootStyle) could then not be typed in while the drawer is open.
      focusable={{ trap: false }}
      // A form's actions sit under its fields, in a footer it fills (DrawerData.footer): none is drawn for a
      // drawer whose content asks for none, which would be a blank strip.
      footer={drawerData.footer ? <div ref={setFooterSlot} /> : undefined}
      key={
        /* This make sure that the content of the drawer is destroyed and recreated when
        the drawer is closed and reopened, to prevent the form from showing stale data
        */
        isOpen ? 'open' : 'closed'
      }
      onClose={leave}
      open={isOpen}
      // Inset the drawer's right edge by the docked Agentiko rail width (a :root var the rail
      // publishes; 0 when the rail is closed/absent) so the mask + panel cover the content and
      // never sit over the rail — honouring "the rail is never overlaid".
      rootStyle={{ right: 'var(--agentiko-rail-width, 0px)' }}
      size={size || 'default'}
      // #86 §0.10: title via the shared DrawerHeader (default 16px tier) — consistent typography
      // across every drawer. The title string is unchanged (openDrawer dispatch untouched).
      title={<DrawerHeader tag={drawerData.tag} title={drawerData.title || title} />}
      // C23: page content, at antd's own base. Declared rather than inherited — this drawer and
      // Notifications both used to land on zIndexPopupBase and let DOM order decide which won.
      zIndex={LAYER.DRAWER}
    >
      <DrawerProvider close={leave} footerSlot={footerSlot} setDrawerData={setDrawerData}>
        <WidgetExtrasProvider extras={extras}>
          <StaleNoteScope>
            <WidgetRenderer alone key={'drawer'} widgetEndpoint={widgetEndpoint} />
          </StaleNoteScope>
        </WidgetExtrasProvider>
      </DrawerProvider>
    </AntdDrawer>
  )
}

export default Drawer
