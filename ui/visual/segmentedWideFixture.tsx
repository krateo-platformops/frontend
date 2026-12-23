import Segmented, { type SegmentedWidgetData } from '../src/widgets/Segmented/Segmented'

import { type Fixtures, params } from './harness'

/**
 * `?fixture=segmented-wide&width=<n>`: a filter of long labels in a card as narrow as a phone's (the Italian "Tutte (4) / Abilitati / Rifiutate (1) /
 * Richiedono attenzione (0)"), the last one chosen. It must scroll inside its own box, the chosen segment in view, and never move the page sideways.
 * segmentedWide.spec.ts measures it.
 */
const width = Number(params.get('width') ?? 358)
const labels = ['Tutte (4)', 'Abilitati', 'Rifiutate (1)', 'Richiedono attenzione (0)']
const widgetData = {
  ariaLabel: 'Filtro',
  block: true,
  defaultValue: 'attention',
  options: labels.map((label, index) => ({ label, value: ['all', 'enabled', 'denied', 'attention'][index] })),
  queryParam: 'view',
} as unknown as SegmentedWidgetData

export const fixtures: Fixtures = {
  'segmented-wide': () => (
    <div data-testid='card' style={{ border: '1px solid #ccc', boxSizing: 'border-box', padding: 16, width }}>
      <Segmented resourcesRefs={{ items: [] }} uid='fixture-segmented-wide' widget={{} as never} widgetData={widgetData} />
    </div>
  ),
}
