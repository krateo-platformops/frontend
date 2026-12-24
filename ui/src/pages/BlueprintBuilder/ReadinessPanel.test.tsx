// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ResourceNode } from './architecture'
import { chartReadiness } from './chartReadiness'
import ReadinessPanel from './ReadinessPanel'

afterEach(cleanup)

const node = (id: string, extra: Partial<ResourceNode> = {}): ResourceNode => ({
  apiVersion: 'compute.cnrm.cloud.google.com/v1beta1',
  class: 'custom',
  id,
  kind: 'ComputeNetwork',
  template: `templates/${id}.yaml`,
  ...extra,
})

const draw = (onFixNode = vi.fn(), onFixForm = vi.fn(), onFixFile = vi.fn()) => {
  const readiness = chartReadiness({
    apiVersion: 'architecture.krateo.io/v1alpha1',
    chart: 'gcp-virtual-machine',
    kind: 'ChartArchitecture',
    resources: [node('network', { readyWhen: '.status.ready' }), node('instance', { dependsOn: [{ ref: 'network' }] })],
  }, {
    'Chart.yaml': 'name: demo\nversion: 0.1.0\n',
    'values.schema.json': JSON.stringify({ properties: { name: {} }, required: ['name'] }),
    'values.yaml': 'blueprintContract:\n  version: v2\n  blueprint: {}\n  identity: {}\n',
  })
  render(<ReadinessPanel {...readiness} onFixFile={onFixFile} onFixForm={onFixForm} onFixNode={onFixNode} />)
  return { onFixFile, onFixForm, onFixNode }
}

describe('ReadinessPanel', () => {
  it('says it is advice, lists the checks that exist, and sets contract v2 apart as optional', () => {
    draw()
    const panel = screen.getByTestId('readiness-panel')
    expect(within(panel).getByText('Certification readiness')).toBeTruthy()
    expect(panel.textContent).toContain('Nothing here blocks Publish.')
    for (const title of ['Delivers an outcome', 'Readiness declared', 'Prerequisites declared', 'Values schema authored']) {
      expect(within(panel).getByText(title)).toBeTruthy()
    }
    const text = panel.textContent ?? ''
    expect(text.indexOf('Optional, not part of a badge')).toBeGreaterThan(text.indexOf('Values schema authored'))
    expect(text.indexOf('Follows the platform contract (v2)')).toBeGreaterThan(text.indexOf('Optional, not part of a badge'))
    expect(text).toContain('2 resources wired together.')
    expect(text).toContain('1 input, 1 required.')
  })

  it('checks prerequisites and contract v2 from the draft, not "not checked"', () => {
    draw()
    const panel = screen.getByTestId('readiness-panel')
    const prerequisites = panel.querySelector('[data-criterion="prerequisites"]')!
    expect(prerequisites.getAttribute('data-state')).toBe('unmet')
    expect(prerequisites.textContent).toContain('compute.cnrm.cloud.google.com')
    expect(prerequisites.textContent).toContain('krateo.io/requires-*')
    const contract = panel.querySelector('[data-criterion="contract"]')!
    expect(contract.getAttribute('data-state')).toBe('partial')
    expect(contract.textContent).toContain('2 of 9 sections present')
    expect(panel.textContent).not.toContain('Not checked here')
  })

  it('opens Chart.yaml from the prerequisites row', () => {
    const { onFixFile } = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Open Chart.yaml' }))
    expect(onFixFile).toHaveBeenCalledWith('Chart.yaml')
  })

  it('selects the resource with no readyWhen from Fix it', () => {
    const { onFixNode } = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Fix it: select instance to say when it is ready' }))
    expect(onFixNode).toHaveBeenCalledWith('instance')
  })

  it('explains the badges are earned after Publish', () => {
    draw()
    expect(screen.getByTestId('readiness-panel').textContent).toContain('earned later, after Publish')
  })
})
