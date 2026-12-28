// @vitest-environment jsdom
/**
/**
 * Long flat forms: find a setting (mockup screen 05). A fold of more than 12 optional settings gains a
 * filter over title, key and description with an "All | Changed" toggle, and "Required" where a group
 * in it owes fields once used; a setting the filter
 * hides stays mounted, keeps its value and is still sent. The schema is shaped like the AWS RDS one:
 * 3 required fields and the rest flat, snake_case keys, some with a title and some without.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'
import { humanizeKey } from './humanize'

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: () => undefined, info: () => undefined, success: () => undefined } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => () => undefined }))

// 48 antd fields re-render on every keystroke; a loaded CI runner needs more than the default 30 s.
vi.setConfig({ testTimeout: 120_000 })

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
/** The optional settings after `namespace`, the first few named like the RDS module's inputs. */
/** `total` optional settings in all. */
const flat = (total: number): Props => {
  const named: Props = {
    backup_retention_period: { default: 7, description: 'The days to retain backups for.', type: 'integer' },
    backup_window: { description: 'The daily time range (in UTC) during which automated backups are created.', pattern: '^[0-9:-]+$', type: 'string' },
    deletion_protection: { default: false, description: 'The database can not be deleted when this value is set to true.', type: 'boolean' },
    multi_az: { default: false, description: 'Specifies if the RDS instance is multi-AZ.', title: 'Multi-AZ', type: 'boolean' },
  }
  const filler: Props = {}
  for (let index = named ? Object.keys(named).length : 0; index < total; index += 1) {
    filler[`setting_number_${index}`] = { description: `Filler setting ${index}.`, type: 'string' }
  }
  return { ...named, ...filler }
}
const schema = (count: number) => ({
  properties: { engine: { type: 'string' }, identifier: { type: 'string' }, instance_class: { type: 'string' }, name: { type: 'string' }, namespace: { type: 'string' }, ...flat(count) },
  required: ['name', 'identifier', 'engine', 'instance_class'],
  type: 'object',
})

const render_ = (count: number, extra: Partial<FormWidgetData> = {}) => render(
  <Form
    resourcesRefs={{ items: [] }}
    uid='u'
    widgetData={{ actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] }, schema: schema(count), submitActionId: 'submit', ...extra }}
  />,
)
/** The form with its optional fold open, as a person looking for a setting has it. */
const open = (count: number, extra: Partial<FormWidgetData> = {}) => {
  const view = render_(count, extra)
  fireEvent.click(document.querySelector('[class*="optionalFold"] .ant-collapse-header') as HTMLElement)
  return view
}
const search = () => screen.queryByRole('textbox', { name: 'Find a setting' })
const type = (value: string) => { fireEvent.change(search() as HTMLInputElement, { target: { value } }) }
/** The ids of the optional settings on view: a hidden one is still in the page, in a hidden wrapper. */
const shown = () => [...document.querySelectorAll<HTMLElement>('[class*="optionalFold"] .ant-form-item [id*="__setting_"], [class*="optionalFold"] .ant-form-item [id$="__multi_az"], [class*="optionalFold"] .ant-form-item [id*="__backup_"], [class*="optionalFold"] .ant-form-item [id$="__deletion_protection"]')]
  .filter((field) => !field.closest('[hidden]') && !field.id.endsWith('_help'))
  .map((field) => field.id.replace(/^.*?__/, ''))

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
    open(48)
    expect(humanizeKey('backup_retention_period')).toBe('Backup retention period')
    expect(document.querySelector<HTMLElement>('[id$="__backup_retention_period"]')).toBeTruthy()
    expect(screen.getByText('Backup retention period')).toBeTruthy()
  })

  it('matches the title', () => {
    open(48)
    type('multi-az')
    expect(shown()).toEqual(['multi_az'])
  })

  it('matches the key', () => {
    open(48)
    type('deletion_protection')
    expect(shown()).toEqual(['deletion_protection'])
  })

  it('matches the description, ignoring case', () => {
    open(48)
    type('IN UTC')
    expect(shown()).toEqual(['backup_window'])
  })

  it('counts what it shows against all of them, and says how to get them back', () => {
    open(48)
    type('backup')
    expect(shown()).toEqual(['backup_retention_period', 'backup_window'])
    expect(screen.getByText('2 of 48')).toBeTruthy()
    expect(screen.getByText('Clear the search to see all 48.')).toBeTruthy()
  })

  it('says so when nothing matches, with the way back, and clearing the search brings every setting back', () => {
    open(48)
    type('zzz-nothing')
    expect(screen.getByText('No settings match “zzz-nothing”.')).toBeTruthy()
    expect(screen.getByText('Clear the search to see all 48.')).toBeTruthy()
    type('')
    expect(shown()).toHaveLength(48)
  })
})

describe('the Changed toggle', () => {
  it('shows only the settings changed from their defaults, and counts them', async () => {
    open(48)
    fireEvent.click(document.querySelector<HTMLElement>('[id$="__multi_az"]') as HTMLElement)
    await waitFor(() => { expect(screen.getByText('Changed · 1')).toBeTruthy() })
    fireEvent.click(screen.getByText('Changed · 1'))
    expect(shown()).toEqual(['multi_az'])
    expect(screen.getByText('Multi-AZ is the only changed setting.', { exact: false })).toBeTruthy()
  })

  it('names the changed and the unchanged settings in the folded row', async () => {
    open(48)
    expect(screen.getByText('48 at defaults or not set')).toBeTruthy()
    fireEvent.click(document.querySelector<HTMLElement>('[id$="__multi_az"]') as HTMLElement)
    await waitFor(() => { expect(screen.getByText('1 changed')).toBeTruthy() })
    expect(screen.getByText('47 at defaults or not set')).toBeTruthy()
  })
})

describe('the Required toggle', () => {
  it('is not offered where no setting can be owed: All and Changed only', () => {
    open(48)
    expect(screen.queryByText(/^Required/)).toBeNull()
  })

  it('shows only the groups whose fields become required once used, and counts them', () => {
    const settings = flat(14)
    render(
      <Form
        resourcesRefs={{ items: [] }}
        uid='u'
        widgetData={{
          actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
          schema: {
            properties: {
              database: { properties: { engine: { type: 'string' }, ...settings, backup: { properties: { bucket: { type: 'string' } }, required: ['bucket'], title: 'Backup', type: 'object' } }, required: ['engine'], type: 'object' },
              name: { type: 'string' },
            },
            required: ['name', 'database'],
            type: 'object',
          },
          submitActionId: 'submit',
        }}
      />,
    )
    fireEvent.click(document.querySelector('[data-form-section="database"] [class*="optionalFold"] .ant-collapse-header') as HTMLElement)
    fireEvent.click(screen.getByText('Required · 1'))
    const onView = (id: string) => !(document.querySelector(`[id$="_${id}"]`) as HTMLElement).closest('[hidden]')
    expect(onView('database_backup_bucket')).toBe(true)
    expect(onView('database_multi_az')).toBe(false)
    expect(onView('database_setting_number_4')).toBe(false)
  })
})

describe('a setting the filter hides', () => {
  it('stays mounted, keeps its value and is still sent', async () => {
    open(48, { initialValues: { engine: 'postgres', identifier: 'orders', instance_class: 'db.t4g.medium', name: 'orders' }, reviewBeforeSubmit: true })
    fireEvent.change(document.querySelector<HTMLElement>('[id$="__backup_window"]') as HTMLInputElement, { target: { value: '09:46-10:16' } })
    type('multi-az')
    const hidden = document.querySelector<HTMLElement>('[id$="__backup_window"]') as HTMLInputElement
    expect(hidden.closest('[hidden]')).toBeTruthy()
    expect(hidden.value).toBe('09:46-10:16')
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await waitFor(() => {
      const rows = [...document.querySelectorAll<HTMLElement>('[class*="reviewRow"]')].map((row) => row.textContent ?? '')
      expect(rows.some((row) => row.includes('Backup window') && row.includes('09:46-10:16'))).toBe(true)
    })
  })
})

describe('the matched text', () => {
  it('is marked in the name and the description of each setting shown', () => {
    open(48)
    type('backup')
    const marked = [...document.querySelectorAll('[class*="optionalFold"] mark')].map((mark) => mark.textContent)
    expect(marked.length).toBeGreaterThanOrEqual(4)
    expect(new Set(marked.map((each) => each?.toLowerCase()))).toEqual(new Set(['backup']))
    type('')
    expect(document.querySelectorAll('[class*="optionalFold"] mark')).toHaveLength(0)
  })
})

describe('a hidden setting that fails validation', () => {
  it('lifts the filter, so the setting and its message are on view', async () => {
    open(48, { initialValues: { engine: 'postgres', identifier: 'orders', instance_class: 'db.t4g.medium', name: 'orders' } })
    fireEvent.change(document.querySelector<HTMLElement>('[id$="__backup_window"]') as HTMLInputElement, { target: { value: 'not a window' } })
    type('multi-az')
    expect(shown()).toEqual(['multi_az'])
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await waitFor(() => { expect((search() as HTMLInputElement).value).toBe('') })
    expect(shown()).toContain('backup_window')
    expect((document.querySelector<HTMLElement>('[id$="__backup_window"]') as HTMLElement).closest('[hidden]')).toBeNull()
  })
})
