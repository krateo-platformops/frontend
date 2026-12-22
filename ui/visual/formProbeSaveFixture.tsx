import { type ReactNode, useEffect } from 'react'

import { PageActionExtrasProvider, usePageActionExtras, usePageActionExtrasWriter } from '../src/context/PageActionExtrasContext'
import Alert from '../src/widgets/Alert/Alert'
import Form, { type FormWidgetData } from '../src/widgets/Form/Form'

import type { Fixtures } from './harness'

/**
 * `?fixture=form-probe-save`: the "Add a registry" page in the three states of its test. A Form with "Test fetch" (a secondary action) beside
 * Save, and the result panel beside it, both read from the page's action extras: before any test (Save disabled), after a passing test
 * (Save enabled) and after a failing one (Save disabled, the reason in the panel). The page would get the panel's text and Save's state from
 * the extras through `widgetDataTemplate`; here the two are written the way that template would, from the same extras.
 */
const probe = { id: 'probe', resourceRefId: 'probe', type: 'rest' }
const save = { id: 'save', resourceRefId: 'save', type: 'rest' }
const refs = { items: [{ allowed: true, id: 'probe', path: '/call/probe', verb: 'POST' }, { allowed: true, id: 'save', path: '/call/save', verb: 'POST' }] }

const Page = ({ id }: { id: string }) => {
  const extras = usePageActionExtras()
  const passed = extras.probeOk === 'true'
  const failed = extras.probeOk === 'false'
  let panel: Record<string, unknown> = { description: 'Press Test fetch to check the registry before saving.', title: 'Not tested yet', type: 'info' }
  if (passed) { panel = { description: extras.probeMessage, title: 'Registry reachable', type: 'success' } }
  if (failed) { panel = { description: extras.probeMessage, title: 'Test failed', type: 'error' } }
  const widgetData = {
    actions: { rest: [probe, save] },
    buttonConfig: { primary: { label: 'Save registry' } },
    initialValues: { url: 'https://registry.example/charts' },
    schema: { properties: { url: { title: 'Registry URL', type: 'string' } }, required: ['url'], type: 'object' },
    secondaryActions: [{ actionId: 'probe', label: 'Test fetch' }],
    submitActionId: 'save',
    submitDisabled: !passed,
  } as unknown as FormWidgetData
  return (
    <div data-testid={id} style={{ display: 'grid', gap: 16, gridTemplateColumns: '1fr 1fr', marginBottom: 24 }}>
      <Form resourcesRefs={refs as never} uid={`${id}-form`} widgetData={widgetData} />
      <div><Alert resourcesRefs={{ items: [] }} uid={`${id}-panel`} widget={{} as never} widgetData={{ allowedResources: [], showIcon: true, ...panel } as never} /></div>
    </div>
  )
}

const Seed = ({ children, values }: { values: Record<string, unknown>; children: ReactNode }) => {
  const { set } = usePageActionExtrasWriter()
  useEffect(() => { set(values) }, [set, values])
  return <>{children}</>
}

const state = (id: string, values: Record<string, unknown>) => (
  <PageActionExtrasProvider key={id}>
    <Seed values={values}><Page id={id} /></Seed>
  </PageActionExtrasProvider>
)

export const formProbeSave = () => (
  <>
    {state('not-tested', {})}
    {state('passed', { probeMessage: 'Fetched the index: 14 charts found.', probeOk: true })}
    {state('failed', { probeMessage: 'no such host: registry.example', probeOk: false })}
  </>
)

export const fixtures: Fixtures = { 'form-probe-save': formProbeSave }
