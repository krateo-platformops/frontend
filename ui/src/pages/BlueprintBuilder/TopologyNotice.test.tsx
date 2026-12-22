// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { ARCHITECTURE_TEMPLATE_PATH, serializeArchitecture, wrapAsConfigMapTemplate, type ResourceNode } from './architecture'
import TopologyNotice from './TopologyNotice'
import { annotationLine, TOPOLOGY_TEMPLATE_PATH } from './topology'

beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
  }))
})
afterEach(cleanup)

const node = (id: string, extra: Partial<ResourceNode> = {}): ResourceNode => ({
  apiVersion: 'v1', class: 'native', id, kind: 'ConfigMap', name: `printf "%s-${id}" .Release.Name`, template: `templates/${id}.yaml`, ...extra,
})
const chart = (annotated: string[], extra: Record<string, string> = {}): Record<string, string> => {
  const resources = [node('c'), node('b', { dependsOn: [{ ref: 'c' }] }), node('a', { dependsOn: [{ ref: 'b' }] })]
  const files: Record<string, string> = {
    [ARCHITECTURE_TEMPLATE_PATH]: wrapAsConfigMapTemplate(serializeArchitecture({ apiVersion: 'architecture.krateo.io/v1alpha1', chart: 'demo', kind: 'ChartArchitecture', resources }), 'demo'),
    ...extra,
  }
  for (const each of resources) { files[each.template] = annotated.includes(each.id) ? `metadata:\n  annotations:\n    ${annotationLine(each.id)}\n` : 'metadata:\n  name: x\n' }
  return files
}

describe('TopologyNotice', () => {
  it('names the resource left out, its template and the one line to add, and the gap it leaves', () => {
    render(<TopologyNotice files={chart(['a', 'c'])} />)
    const notice = screen.getByTestId('topology-notice').textContent ?? ''
    expect(notice).toContain('b is not in the topology file')
    expect(notice).toContain('templates/b.yaml')
    expect(notice).toContain('krateo.io/topology-node: b')
    expect(notice).toContain('no edge is drawn across it')
  })

  it('says nothing when every node is bound (CONTROL), and nothing without a descriptor', () => {
    render(<TopologyNotice files={chart(['a', 'b', 'c'])} />)
    expect(screen.queryByTestId('topology-notice')).toBeNull()
    cleanup()
    render(<TopologyNotice files={{ 'templates/x.yaml': 'kind: ConfigMap\n' }} />)
    expect(screen.queryByTestId('topology-notice')).toBeNull()
  })

  it('says a hand-written topology file is left as it is', () => {
    render(<TopologyNotice files={chart(['a', 'b', 'c'], { [TOPOLOGY_TEMPLATE_PATH]: 'kind: ConfigMap\n' })} />)
    expect(screen.getByTestId('topology-notice').textContent).toContain('templates/krateo-topology.yaml was written by hand')
  })
})
