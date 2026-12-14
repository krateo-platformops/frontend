// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { JSONSchema4 } from 'json-schema'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { ReviewSummary, agentAuthoredKeys } from './Form'

/**
 * "The agent fills, the human submits" is only a safeguard if the human can tell WHICH values
 * came from the agent. Without the mark the review reads as the user's own form and an
 * agent-authored value is approved on the strength of a glance. These pin that the mark lands on
 * exactly the authored rows and nowhere else.
 */
beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({
      addEventListener: noop,
      addListener: noop,
      dispatchEvent: () => false,
      matches: false,
      media: query,
      onchange: null,
      removeEventListener: noop,
      removeListener: noop,
    }),
    writable: true,
  })
})

// Explicit: without it renders accumulate across cases and the counts pass only by ordering.
afterEach(() => { cleanup() })

const values = { name: 'my-db', namespace: 'krateo-system', replicas: 3 }

describe('ReviewSummary — provenance of each value', () => {
  it('marks only the fields Agentiko authored', () => {
    render(<ReviewSummary agentKeys={['name', 'replicas']} values={values} />)
    const tags = screen.getAllByText('Agentiko')
    expect(tags).toHaveLength(2)
  })

  it('says how many of the values the agent drafted', () => {
    render(<ReviewSummary agentKeys={['name']} values={values} />)
    expect(screen.getByText(/Agentiko drafted 1 of 3/)).toBeTruthy()
  })

  it('marks nothing, and claims nothing, for a form the human filled alone', () => {
    const { container } = render(<ReviewSummary values={values} />)
    expect(container.textContent).not.toContain('Agentiko')
  })

  it('does not count a key the agent sent that is not on screen', () => {
    // narrowAgentDraft already drops hidden/invented keys, but the count must be of what the
    // human can SEE — otherwise the header promises a row that is not there.
    render(<ReviewSummary agentKeys={['name', 'ghost']} values={values} />)
    expect(screen.getByText(/Agentiko drafted 1 of 3/)).toBeTruthy()
  })
})

describe('agentAuthoredKeys — the mark survives a second prefill, not a human correction', () => {
  it('marks every field the agent authored ACROSS prefills, not just the last one', () => {
    // Turn 1 drafted name+namespace, turn 2 drafted replicas. The provider REPLACES agentDraft
    // while the form MERGES, so all three are in the review — and all three are the agent's.
    const authored = { name: 'prod-db', namespace: 'krateo-system', replicas: 3 }
    const values = { name: 'prod-db', namespace: 'krateo-system', replicas: 3 }

    expect(agentAuthoredKeys(authored, values).sort()).toEqual(['name', 'namespace', 'replicas'])
  })

  it('DROPS the mark on a field the human corrected after the agent filled it', () => {
    const authored = { name: 'prod-db', namespace: 'krateo-system' }
    const values = { name: 'staging-db', namespace: 'krateo-system' }

    expect(agentAuthoredKeys(authored, values)).toEqual(['namespace'])
  })

  it('never claims a key the human typed themselves', () => {
    expect(agentAuthoredKeys({}, { name: 'typed-by-hand' })).toEqual([])
  })

  it('ignores an authored key that is absent from the submitted values', () => {
    expect(agentAuthoredKeys({ ghost: 1 }, { name: 'x' })).toEqual([])
  })

  it('compares by shape, so an equal array or object still counts', () => {
    const authored = { cfg: { x: 1 }, tags: ['a', 'b'] }

    expect(agentAuthoredKeys(authored, { cfg: { x: 1 }, tags: ['a', 'b'] }).sort()).toEqual(['cfg', 'tags'])
    expect(agentAuthoredKeys(authored, { cfg: { x: 1 }, tags: ['a'] })).toEqual(['cfg'])
  })
})

describe('ReviewSummary — secret fields are masked, never redisplayed', () => {
  const schema = {
    properties: {
      apiKey: { title: 'API key', type: 'string', writeOnly: true },
      auth: { properties: { token: { format: 'password', type: 'string' } }, type: 'object' },
      password: { format: 'password', title: 'Password', type: 'string' },
      username: { title: 'Username', type: 'string' },
    },
    type: 'object',
  } as JSONSchema4

  it('shows a mask in place of each secret, nested ones included', () => {
    const { container } = render(
      <ReviewSummary
        schema={schema}
        values={{ apiKey: 'k-123', auth: { token: 'tok-456' }, password: 'hunter2', username: 'alice' }}
      />,
    )
    const text = container.textContent ?? ''
    expect(text).not.toContain('hunter2')
    expect(text).not.toContain('k-123')
    expect(text).not.toContain('tok-456')
    expect(text).toContain('alice')
    // apiKey, password, and auth.token — the nested one, a row under its object's sub-heading.
    expect(screen.getAllByText('••••••')).toHaveLength(3)
    expect(screen.getByText('Token').closest('dt')?.nextElementSibling?.textContent).toBe('••••••')
  })
})

describe('ReviewSummary — what reaches the review', () => {
  afterEach(() => { cleanup() })

  it('shows an object as rows under a sub-heading and leaves out sections nothing was entered in', () => {
    const { container } = render(
      <ReviewSummary values={{ ingress: { hosts: [{ host: 'b.example.io', paths: [] }] }, name: 'demo', service: {}, serviceAccount: { create: undefined, name: '' }, tags: [] }} />,
    )
    const text = container.textContent ?? ''
    expect(screen.getByText('ingress · hosts · 1')).toBeTruthy()
    expect(screen.getByText('host').closest('dt')?.nextElementSibling?.textContent).toBe('b.example.io')
    expect(text).not.toContain('{"')
    expect(text).not.toContain('service')
    expect(text).not.toContain('tags')
    // A section never opened arrives with its keys undefined — still nothing entered.
    expect(text).not.toContain('serviceAccount')
    expect(text).not.toContain('paths')
  })
})

describe('ReviewSummary — sections nothing was set in', () => {
  const schema: JSONSchema4 = {
    properties: {
      childKrateo: {
        properties: {
          authn: { properties: { name: { title: 'Name', type: 'string' }, repo: { title: 'Repo', type: 'string' } }, title: 'Authn', type: 'object' },
          snowplow: { properties: { name: { title: 'Name', type: 'string' }, repo: { title: 'Repo', type: 'string' } }, title: 'Snowplow', type: 'object' },
        },
        title: 'Child krateo',
        type: 'object',
      },
      name: { title: 'Name', type: 'string' },
    },
    type: 'object',
  }
  const folded = (container: HTMLElement) => container.querySelector('[data-review-group="childKrateo"]') as HTMLElement

  it('is one line that says so, with its fields counted and not listed', () => {
    const { container } = render(<ReviewSummary schema={schema} values={{ name: 'a' }} />)
    expect(folded(container).textContent).toContain('Child krateo')
    expect(folded(container).textContent).toContain('4 fields · none set — defaults from the blueprint apply')
    expect(container.querySelector('[data-review-unset-list]')).toBeNull()
    expect(screen.getByRole('button', { name: /Child krateo/ }).getAttribute('aria-expanded')).toBe('false')
  })

  it('opens to its fields grouped by the object they sit in, a name never alone', async () => {
    const { container } = render(<ReviewSummary schema={schema} values={{ name: 'a' }} />)
    await userEvent.click(screen.getByRole('button', { name: /Child krateo/ }))
    expect(screen.getByRole('button', { name: /Child krateo/ }).getAttribute('aria-expanded')).toBe('true')
    const groups = [...folded(container).querySelectorAll('[data-review-unset-group]')]
    expect(groups.map((each) => each.getAttribute('data-review-unset-group'))).toEqual(['childKrateo.authn', 'childKrateo.snowplow'])
    expect(groups[0].textContent).toContain('Authn')
    expect(groups[0].textContent).toContain('childKrateo.authn.name')
    expect(groups[1].textContent).toContain('childKrateo.snowplow.name')
    // no comma wall: every field is a row of its own
    expect(folded(container).textContent).not.toContain('Name, Repo')
    await userEvent.click(screen.getByRole('button', { name: /Child krateo/ }))
    expect(container.querySelector('[data-review-unset-list]')).toBeNull()
  })

  it('shows the key path of a row that has a value', () => {
    const { container } = render(<ReviewSummary schema={schema} values={{ name: 'a' }} />)
    expect(container.querySelector('[data-review-group="__location__"] code')?.textContent).toBe('name')
  })
})

describe('ReviewSummary — a partly filled section with duplicate leaf names (the blueprint\'s Child krateo)', () => {
  const component = (title: string): JSONSchema4 => ({ properties: { name: { title: 'Name', type: 'string' }, repo: { title: 'Repo', type: 'string' }, version: { title: 'Version', type: 'string' } }, title, type: 'object' })
  const schema: JSONSchema4 = {
    properties: {
      childKrateo: {
        properties: { authn: component('Authn'), coreProvider: component('Core provider'), snowplow: component('Snowplow'), watchNamespaces: { title: 'Watch namespaces', type: 'string' } },
        title: 'Child krateo',
        type: 'object',
      },
      name: { title: 'Name', type: 'string' },
    },
    type: 'object',
  }
  const values = { childKrateo: { authn: { name: 'authn' }, snowplow: { repo: 'https://charts.example/snowplow', version: '1.2.3' } }, name: 'probe' }
  const child = (container: HTMLElement) => container.querySelector('[data-review-group="childKrateo"]') as HTMLElement

  it('shows the set values with their paths and the rest as one line, never a joined list of names', () => {
    const { container } = render(<ReviewSummary schema={schema} values={values} />)
    const text = child(container).textContent ?? ''
    expect(text).toContain('childKrateo.authn.name')
    expect(text).toContain('childKrateo.snowplow.version')
    expect(screen.getByRole('button', { name: '7 fields not set' })).toBeTruthy()
    expect(text).not.toMatch(/Name, Repo|Repo, Version|Name, Name/)
  })

  it('opens to the unset fields grouped by parent, each Name told apart by its path', async () => {
    const { container } = render(<ReviewSummary schema={schema} values={values} />)
    await userEvent.click(screen.getByRole('button', { name: '7 fields not set' }))
    const groups = [...child(container).querySelectorAll('[data-review-unset-group]')]
    expect(groups.map((each) => each.getAttribute('data-review-unset-group'))).toEqual(['childKrateo.authn', 'childKrateo.coreProvider', 'childKrateo.snowplow', 'childKrateo'])
    expect(groups[0].textContent).toContain('childKrateo.authn.repo')
    expect(groups[1].textContent).toContain('childKrateo.coreProvider.name')
    expect(groups[2].textContent).toContain('childKrateo.snowplow.name')
    expect(groups[3].textContent).toContain('Watch namespaces')
    expect(groups.reduce((total, each) => total + each.querySelectorAll('[class*="reviewUnsetLeaf"] code').length, 0)).toBe(7)
  })

  it('drops the unset line under Hide defaults', () => {
    const { container } = render(<ReviewSummary schema={schema} showDefaults={false} values={values} />)
    expect(screen.queryByRole('button', { name: /not set$/ })).toBeNull()
    expect(child(container).textContent).toContain('childKrateo.authn.name')
  })
})

describe('ReviewSummary — keys the portal added itself', () => {
  it('shows a portal key\'s value and label but not the key, and still shows an author\'s key', () => {
    const schema: JSONSchema4 = {
      properties: {
        __composition_name__: { title: 'Name', type: 'string' },
        replicas: { title: 'Replicas', type: 'integer' },
      },
      type: 'object',
    }
    const { container } = render(<ReviewSummary schema={schema} values={{ __composition_name__: 'billing', replicas: 3 }} />)
    expect(screen.getByText('billing')).toBeTruthy()
    expect(container.textContent).not.toContain('__composition_name__')
    expect(container.textContent).toContain('replicas')
  })
})
