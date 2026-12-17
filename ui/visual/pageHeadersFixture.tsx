import { ReloadOutlined } from '@ant-design/icons'
import { Button, Space } from 'antd'

import AgentikoBrandScope from '../src/components/Agentiko/AgentikoBrandScope'
import DismissButton from '../src/components/DismissButton'
import ScreenHeader from '../src/components/ScreenHeader'
import StatusPill from '../src/components/StatusPill'
import { Menu } from '../src/widgets/Menu/Menu'
import PageHeader from '../src/widgets/PageHeader/PageHeader'

import { buttonRef, type Fixtures } from './harness'

/** The PageHeader widget with the Autopilot entry point (A4) and one page action, with or without a subtitle. */
const pageHeader = (subtitle?: string) => (
  <PageHeader
    resourcesRefs={{ items: [buttonRef('ask-autopilot'), buttonRef('page-action')] } as never}
    uid='fixture'
    widgetData={{
      allowedResources: ['buttons'],
      items: [{ resourceRefId: 'ask-autopilot' }, { resourceRefId: 'page-action' }],
      subtitle,
      title: 'Controller Builder',
    }}
  />
)
const screenHeader = (subtitle?: string) => (
  <ScreenHeader
    actions={(
      <Space wrap>
        <Button>Preview</Button>
        <Button>Undo</Button>
        <Button type='primary'>Publish</Button>
        <DismissButton>Close draft</DismissButton>
      </Space>
    )}
    meta='0.1.0 · Pet · cbv2202610021.example.io'
    status={<><span data-testid='status'>Saved · 23:00</span><StatusPill color='warning' label='Preview needed' /></>}
    subtitle={subtitle}
    title='cb-v2-20261002-1'
  />
)
/**
 * `?fixture=focus-ring`: one antd Button of every type, after a plain <button> that only the
 * universal `*:focus-visible` rule styles, on the page ground and again on a panel. focus.spec.ts
 * Tabs through them and checks every Button wears the reference's ring.
 */
const focusRow = (where: string) => (
  <Space data-testid={where} wrap>
    <button data-testid={`reference-${where}`} type='button'>Plain button</button>
    <Button type='primary'>Primary</Button>
    <Button>Default</Button>
    <Button type='dashed'>Dashed</Button>
    <Button type='text'>Text</Button>
    <Button type='link'>Link</Button>
    <Button danger type='primary'>Delete</Button>
    <Button danger>Remove</Button>
    <Button aria-label='Refresh' icon={<ReloadOutlined />} />
  </Space>
)
const focusRing = () => (
  <Space orientation='vertical' size='large'>
    {focusRow('ground')}
    <div data-testid='panel-surface' style={{ background: 'var(--panelbg-color)', padding: 'var(--spacing-md)' }}>{focusRow('panel')}</div>
  </Space>
)
/**
 * `?fixture=primary-button`: a primary Button, enabled and disabled, in the portal's theme and inside
 * an agent surface's nested theme (AgentikoBrandScope), on the page ground and on a panel.
 * primaryButton.spec.ts reads the fill and label the browser paints at rest, on hover and pressed.
 */
const primaryRow = (where: string) => (
  <Space data-testid={where} wrap>
    <Button type='primary'>Primary</Button>
    <Button disabled type='primary'>Disabled</Button>
    <AgentikoBrandScope><Button type='primary'>Agent primary</Button></AgentikoBrandScope>
  </Space>
)
const primaryButton = () => (
  <Space orientation='vertical' size='large'>
    {primaryRow('ground')}
    <div data-testid='panel-surface' style={{ background: 'var(--panelbg-color)', padding: 'var(--spacing-md)' }}>{primaryRow('panel')}</div>
  </Space>
)
/**
 * `?fixture=nav-menu`: the sidebar nav Menu widget, its labels in sentence case and one starting
 * lower-case, so menu.spec.ts can check each renders exactly as declared. No refs and nothing
 * denied: the Menu shows every entry (navModel.isNavEntryAllowed's fail-open).
 */
const NAV_LABELS = ['Raise a ticket', 'Platform review', 'kubectl access']
const navMenu = () => (
  <div style={{ width: 240 }}>
    <Menu
      deniedRefIds={[]}
      resourcesRefs={{ items: [] }}
      uid='fixture-nav'
      widgetData={{ items: NAV_LABELS.map((label, index) => ({ label, order: index, path: `/nav-${index}` })) } as never}
    />
  </div>
)

export const fixtures: Fixtures = {
  'focus-ring': focusRing,
  'nav-menu': navMenu,
  'page-header': () => pageHeader('Turn an OpenAPI document into Kubernetes kinds: which operations each kind maps, how it is identified, and the credentials it calls with.'),
  'page-header-no-subtitle': () => pageHeader(),
  'primary-button': primaryButton,
  'screen-header': () => screenHeader('Author a page and everything it needs, then publish the whole set as one change request.'),
  'screen-header-no-subtitle': () => screenHeader(),
}
