import Form, { type FormWidgetData } from '../src/widgets/Form/Form'

import type { Fixtures } from './harness'

/**
 * `?fixture=form-disabled-option`: a closed choice with an option that is listed but cannot be chosen, and its reason. As a Select (the list is opened
 * by a click), and below it as radio cards.
 */
const schema = (plan: object) => JSON.stringify({ properties: { plan: { title: 'Plan', type: 'string', ...plan } }, type: 'object' })
const options = [
  { label: 'Free', value: 'free' },
  { label: 'Team', value: 'team' },
  { disabled: true, disabledReason: 'Needs the premium tier', label: 'Scale', value: 'scale' },
]
const cards = [
  { description: 'One project', label: 'Free', value: 'free' },
  { description: 'Ten projects', label: 'Team', value: 'team' },
  { description: 'Unlimited projects', disabled: true, disabledReason: 'Needs the premium tier', label: 'Scale', value: 'scale' },
]
const draw = (uid: string, plan: object, optionLabels: object[]) => (
  <div style={{ marginBottom: 24 }}>
    <Form resourcesRefs={{ items: [] }} uid={uid} widgetData={{ optionLabels: [{ name: 'plan', options: optionLabels }], stringSchema: schema(plan), submitPost: { path: '/intake/api/v1/plans', responses: [{ result: { status: 'success', title: 'Plan chosen' }, when: { status: [201] } }] } } as unknown as FormWidgetData} />
  </div>
)

export const formDisabledOption = () => (
  <>
    {draw('select', { enum: ['free', 'team', 'scale'] }, options)}
    {draw('cards', { enum: ['free', 'team', 'scale'] }, cards)}
  </>
)

export const fixtures: Fixtures = { 'form-disabled-option': formDisabledOption }
