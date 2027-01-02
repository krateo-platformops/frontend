// @vitest-environment jsdom
/**
 * The builders' dialogs: every visible label is the accessible name of its field (WCAG 1.3.1, 2.5.3).
 * Read by role AND name, so a field named only by its placeholder fails here.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { SPEC_BUDGET_BYTES } from '../ControllerBuilder/controllerChart'
import { StartControllerModal } from '../ControllerBuilder/StartControllerModal'

import { BindDataModal } from './BindDataModal'
import { installAntdShims } from './builderTestHarness'
import { DataBindingModal } from './DataBindingModal'
import { StartDraftModal } from './StartDraftModal'

vi.mock('./placeableWidgets', () => ({
  listPlaceableActions: () => Promise.resolve({ ok: true, widgets: [] }),
  listPlaceableWidgets: () => Promise.resolve({ ok: true, widgets: [] }),
}))

beforeAll(installAntdShims)

describe('the builders’ fields are named by their labels', () => {
  it('Start a page', () => {
    render(<StartDraftModal namespace='demo' onCancel={vi.fn()} onStart={vi.fn()} open />)
    expect(screen.getByRole('textbox', { name: 'Page slug' })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Title' })).toBeTruthy()
  })

  it('Bind data, with the extra fields a chart needs', () => {
    render(<BindDataModal namespace='demo' onCancel={vi.fn()} onGenerate={vi.fn()} open />)
    const kind = screen.getByRole('combobox', { name: 'Widget kind' })
    for (const name of ['Name', 'Where does the data come from?', 'The list is at', 'Columns']) {
      expect(screen.getByRole('textbox', { name }), name).toBeTruthy()
    }
    fireEvent.mouseDown(kind)
    fireEvent.change(kind, { target: { value: 'LineChart' } })
    fireEvent.click(screen.getByTitle('LineChart'))
    expect(screen.getByRole('textbox', { name: 'LineChart also needs xField, yField' })).toBeTruthy()
  })

  it('Write a new RESTAction: the fields, and the group of steps with each step’s own fields', () => {
    render(<DataBindingModal namespace='demo' onCancel={vi.fn()} onDone={vi.fn()} open snowplowBaseUrl='http://snowplow.test' widgetName='w' widgetYaml='kind: Table' />)
    fireEvent.click(screen.getByText('Write a new one'))
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Filter' })).toBeTruthy()
    const steps = within(screen.getByRole('group', { name: 'API steps' }))
    fireEvent.click(steps.getByRole('button', { name: 'Add a step' }))
    for (const index of [1, 2]) {
      expect(steps.getByRole('textbox', { name: `name of step ${index}` })).toBeTruthy()
      expect(steps.getByRole('textbox', { name: `path of step ${index}` })).toBeTruthy()
      expect(steps.getByRole('combobox', { name: `what step ${index} runs after` })).toBeTruthy()
    }
  })

  it('Start a controller: the checkboxes for the paths are a named group', () => {
    render(<StartControllerModal fields={[]} onCancel={vi.fn()} onStart={vi.fn()} open pending={false} refusal={null} />)
    const document = JSON.stringify({
      info: { description: 'x'.repeat(SPEC_BUDGET_BYTES), title: 'Things', version: '1' },
      openapi: '3.0.0',
      paths: { '/things': { get: { responses: { 200: { description: 'ok' } } } } },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'OpenAPI spec' }), { target: { value: document } })
    const group = screen.getByRole('group', { name: 'Paths this controller serves' })
    expect(within(group).getByRole('checkbox', { name: '/things' })).toBeTruthy()
  })
})
