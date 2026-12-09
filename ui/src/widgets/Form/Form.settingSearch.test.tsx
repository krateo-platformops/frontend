// @vitest-environment jsdom
/**
/**
 * Long flat forms: find a setting (mockup screen 05). A fold of more than 12 optional settings gains a
 * filter over title, key and description with an "All | Changed" toggle; a setting the filter
 * hides stays mounted, keeps its value and is still sent. The schema is shaped like the AWS RDS one:
 * 3 required fields and the rest flat, snake_case keys, some with a title and some without.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'
import { humanizeKey } from './humanize'

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: () => undefined, info: () => undefined, success: () => undefined } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => () => undefined }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
  window.HTMLElement.prototype.scrollIntoView = noop
})
afterEach(cleanup)

type Props = Record<string, unknown>
/** `count` optional settings, the first few named like the RDS module's inputs. */
const flat = (count: number): Props => {
  const named: Props = {
    backup_retention_period: { default: 7, description: 'The days to retain backups for.', type: 'integer' },
    backup_window: { description: 'The daily time range (in UTC) during which automated backups are created.', type: 'string' },
    deletion_protection: { default: false, description: 'The database can not be deleted when this value is set to true.', type: 'boolean' },
    multi_az: { default: false, description: 'Specifies if the RDS instance is multi-AZ.', title: 'Multi-AZ', type: 'boolean' },
  }
  const filler: Props = {}
  for (let index = named ? Object.keys(named).length : 0; index < count; index += 1) {
    filler[`setting_number_${index}`] = { description: `Filler setting ${index}.`, type: 'string' }
  }
  return { ...named, ...filler }
}
const schema = (count: number) => ({
  properties: { engine: { type: 'string' }, identifier: { type: 'string' }, instance_class: { type: 'string' }, ...flat(count) },
  required: ['identifier', 'engine', 'instance_class'],
  type: 'object',
})

const open = (count: number, extra: Partial<FormWidgetData> = {}) => render(
  <Form
    resourcesRefs={{ items: [] }}
    uid='u'
    widgetData={{ actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] }, schema: schema(count), submitActionId: 'submit', ...extra }}
  />,
)
const search = () => screen.queryByRole('textbox', { name: 'Find a setting' })
const type = (value: string) => { fireEvent.change(search() as HTMLInputElement, { target: { value } }) }
const shownLabels = () => [...document.querySelectorAll<HTMLElement>('[class*="optionalFold"] label')]
  .filter((label) => !label.closest('[hidden]'))
  .map((label) => label.textContent)

describe('the threshold', () => {
  it('has no filter at 12 optional settings', () => {
    open(12)
    expect(search()).toBeNull()
  })

  it('has a filter at 13', () => {
    open(13)
    expect(search()).toBeTruthy()
    expect(screen.getByText('13 optional settings')).toBeTruthy()
  })
})

describe('finding a setting', () => {
  it('humanises snake_case keys into labels', () => {
    open(51)
    expect(humanizeKey('backup_retention_period')).toBe('Backup retention period')
    expect(document.getElementById('backup_retention_period')).toBeTruthy()
    expect(screen.getByText('Backup retention period')).toBeTruthy()
  })

  it('matches the title, the key and the description', () => {
    open(51)
    type('multi-az')
    expect(shownLabels()).toEqual(['Multi-AZ'])
    type('deletion_protection')
    expect(shownLabels()).toEqual(['Deletion protection'])
    type('IN UTC')
    expect(shownLabels()).toEqual(['Backup window'])
  })

  it('counts what it shows against all of them, and says how to get them back', () => {
    open(51)
    type('backup')
    expect(shownLabels()).toEqual(['Backup retention period', 'Backup window'])
    expect(screen.getByText('2 of 48')).toBeTruthy()
    expect(screen.getByText('Clear the search to see all 48.')).toBeTruthy()
  })

  it('says so when nothing matches, with the way back, and clearing the search brings every setting back', () => {
    open(51)
    type('zzz-nothing')
    expect(screen.getByRole('status').textContent).toBe('No settings match “zzz-nothing”.')
    expect(screen.getByText('Clear the search to see all 48.')).toBeTruthy()
    type('')
    expect(shownLabels()).toHaveLength(48)
  })
})

describe('the Changed toggle', () => {
  it('shows only the settings changed from their defaults, and counts them', async () => {
    open(51)
    fireEvent.click(document.getElementById('multi_az') as HTMLElement)
    await waitFor(() => { expect(screen.getByText('Changed · 1')).toBeTruthy() })
    fireEvent.click(screen.getByText('Changed · 1'))
    expect(shownLabels()).toEqual(['Multi-AZ'])
    expect(screen.getByText('Multi-AZ is the 1 changed setting.', { exact: false })).toBeTruthy()
  })

  it('names the changed and the unchanged settings in the folded row', async () => {
    open(51)
    expect(screen.getByText('48 at defaults or not set')).toBeTruthy()
    fireEvent.click(document.getElementById('multi_az') as HTMLElement)
    await waitFor(() => { expect(screen.getByText('1 changed')).toBeTruthy() })
    expect(screen.getByText('47 at defaults or not set')).toBeTruthy()
  })
})

describe('there is no Required toggle', () => {
  it('offers All and Changed only: the fold holds no required fields', () => {
    open(51)
    expect(screen.queryByText('Required')).toBeNull()
  })
})

describe('a setting the filter hides', () => {
  it('stays mounted, keeps its value and is still sent', async () => {
    open(51, { initialValues: { engine: 'postgres', identifier: 'orders', instance_class: 'db.t4g.medium' }, reviewBeforeSubmit: true })
    fireEvent.change(document.getElementById('backup_window') as HTMLInputElement, { target: { value: '09:46-10:16' } })
    type('multi-az')
    const hidden = document.getElementById('backup_window') as HTMLInputElement
    expect(hidden.closest('[hidden]')).toBeTruthy()
    expect(hidden.value).toBe('09:46-10:16')
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await waitFor(() => {
      const rows = [...document.querySelectorAll<HTMLElement>('[class*="reviewRow"]')].map((row) => row.textContent ?? '')
      expect(rows.some((row) => row.includes('Backup window') && row.includes('09:46-10:16'))).toBe(true)
    })
  })
})
