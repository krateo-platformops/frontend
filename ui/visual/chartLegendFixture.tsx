import BarChart from '../src/widgets/BarChart/BarChart'
import LineChart from '../src/widgets/LineChart/LineChart'
import PieChart from '../src/widgets/PieChart/PieChart'

import type { Fixtures } from './harness'

/**
 * `?fixture=chart-legend&kind=line|bar|pie&entries=<n>&width=<px>&height=<px>&lang=en|it`: a chart whose legend needs several rows.
 * Long names, so that a few of them already wrap in a phone-width card. `entries=0` is a chart with no legend.
 */
const NAMES = {
  en: [
    'Requests waiting for approval', 'Deployments rolled back last week', 'Clusters without a backup policy', 'Namespaces over their quota',
    'Certificates expiring this month', 'Workloads running as root', 'Pipelines failing for two days', 'Images with critical findings', 'Idle volumes still billed',
  ],
  it: [
    'Richieste in attesa di approvazione', 'Rilasci annullati la settimana scorsa', 'Cluster senza una politica di backup', 'Namespace oltre la loro quota',
    'Certificati in scadenza questo mese', 'Carichi eseguiti come root', 'Pipeline in errore da due giorni', 'Immagini con rilievi critici', 'Volumi inattivi ancora fatturati',
  ],
}
type Lang = keyof typeof NAMES

const DAYS = ['01', '02', '03', '04', '05', '06']

// `decimals`: the same figures in twelfths (a stack of three reaches 2 at most): the axis has the ticks 0, 0.5, 1, 1.5 and 2.
const rows = (names: string[], decimals: boolean) => DAYS.flatMap((day, index) => names.map((series, at) => ({ day, series, value: (2 + ((index * 3 + at * 2) % 7)) / (decimals ? 12 : 1) })))

export const chartLegend = (kind: string, entries: number, width: number, height: number, lang: Lang, decimals = false) => {
  const names = NAMES[lang].slice(0, entries)
  const uid = `visual-chart-legend-${kind}`
  const none = entries === 0
  const chart = (() => {
    if (kind === 'pie') {
      const data = (none ? ['one'] : names).map((series, index) => ({ series, value: 10 + index * 3 }))
      return <PieChart resourcesRefs={{ items: [] }} uid={uid} widget={{} as never} widgetData={{ angleField: 'value', colorField: 'series', data, height, innerRadius: 60, legend: !none }} />
    }
    const data = rows(none ? ['one'] : names, decimals)
    const base = { colorField: 'series', data, height, legend: !none, xField: 'day', yField: 'value' }
    return kind === 'bar'
      ? <BarChart resourcesRefs={{ items: [] }} uid={uid} widget={{} as never} widgetData={{ ...base, stack: true }} />
      : <LineChart resourcesRefs={{ items: [] }} uid={uid} widget={{} as never} widgetData={base} />
  })()
  return <div data-testid='chart' style={{ width }}>{chart}</div>
}

export const fixtures: Fixtures = {
  'chart-legend': (params) => chartLegend(params.get('kind') ?? 'line', Number(params.get('entries') ?? 3), Number(params.get('width') ?? 358), Number(params.get('height') ?? 240), params.get('lang') === 'it' ? 'it' : 'en', params.get('decimals') === '1'),
}

export const followsLang = ['chart-legend']
