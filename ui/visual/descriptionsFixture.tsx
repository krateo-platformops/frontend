import { Card } from 'antd'

import Descriptions from '../src/widgets/Descriptions/Descriptions'

import type { Fixtures } from './harness'

/**
 * `?fixture=descriptions-value-style`: a form-variant Descriptions with code values (the default) and sentence values
 * (`valueStyle: text`), side by side, at a width where a sentence wraps.
 */
const widgetData = {
  items: [
    { label: 'Blueprint', value: 'orders-api' },
    { label: 'Namespace', value: 'team-alpha', valueStyle: 'code' },
    { label: 'Upgrades', value: 'Upgrades are blocked until the controller runs, then each composition is checked against the new values schema.', valueStyle: 'text' },
    { label: 'Values check', value: 'All 12 compositions pass the new schema; nothing needs to change before you upgrade.', valueStyle: 'text' },
  ],
  variant: 'form',
}

export const descriptionsValueStyle = () => (
  <div style={{ width: 420 }}>
    <Descriptions resourcesRefs={{ items: [] }} uid='vs' widget={{} as never} widgetData={widgetData as never} />
  </div>
)

const factItems = {
  en: [
    { label: 'Last successful reconciliation', value: 'ok' },
    { format: 'moment', label: 'Updated on', value: '2026-11-13T10:32:00Z' },
    { label: 'Name', value: 'orders-api-production-region-western-europe-primary-without-spaces' },
    { label: 'Environment', span: 2, value: 'Production' },
    { label: 'State', value: 'Ready' },
  ],
  it: [
    { label: 'Ultima riconciliazione riuscita', value: 'ok' },
    { format: 'moment', label: 'Aggiornata il', value: '2026-11-13T10:32:00Z' },
    { label: 'Nome', value: 'ordini-api-produzione-regione-europa-occidentale-primaria-senza-spazi' },
    { label: 'Ambiente', span: 2, value: 'Produzione' },
    { label: 'Stato', value: 'Pronta' },
  ],
}

/**
 * `?fixture=descriptions-narrow&width=390[&bordered=1][&card=1][&lang=en]`: a Descriptions with `column: 4` in a container of the
 * given width (or inside a narrow Card), holding a long Italian label, a date and a name with no spaces.
 * descriptionsNarrow.spec.ts checks the widget uses fewer columns, and no value breaks letter by letter.
 */
export const descriptionsNarrow = (width: number, bordered: boolean, card: boolean, lang: 'en' | 'it') => {
  const body = <Descriptions resourcesRefs={{ items: [] }} uid='narrow' widget={{} as never} widgetData={{ bordered, column: 4, items: factItems[lang] } as never} />
  return <div style={{ width }}>{card ? <Card size='small' title='Dettagli'>{body}</Card> : body}</div>
}

const formFacts = {
  en: [
    { label: 'Version', value: '1.4.2' },
    { label: 'Published', value: 'Nov 13, 2026', valueStyle: 'text' },
    { label: 'Chart', value: 'orders-api' },
    { label: 'Upgrades', value: 'Each composition is checked against the new values schema.', valueStyle: 'text' },
    { label: 'Maintainer', section: 'About', value: 'Platform team', valueStyle: 'text' },
    { label: 'Licence', section: 'About', value: 'Apache-2.0', valueStyle: 'text' },
    { label: 'Source', section: 'About', value: 'github.com/example/orders-api', valueStyle: 'text' },
  ],
  it: [
    { label: 'Versione', value: '1.4.2' },
    { label: 'Pubblicata', value: '13 nov 2026', valueStyle: 'text' },
    { label: 'Chart', value: 'orders-api' },
    { label: 'Aggiornamenti', value: 'Ogni composition viene verificata rispetto al nuovo schema dei valori.', valueStyle: 'text' },
    { label: 'Referente', section: 'Informazioni', value: 'Team piattaforma', valueStyle: 'text' },
    { label: 'Licenza', section: 'Informazioni', value: 'Apache-2.0', valueStyle: 'text' },
    { label: 'Sorgente', section: 'Informazioni', value: 'github.com/example/orders-api', valueStyle: 'text' },
  ],
}

/**
 * `?fixture=descriptions-form-columns&width=1240&columns=2[&lang=en]`: a form-variant Descriptions with `column` set, one top
 * section and one named section, in a container of the given width. descriptionsFormColumns.spec.ts checks the grid and the rail.
 */
export const descriptionsFormColumns = (width: number, columns: number, lang: 'en' | 'it') => (
  <div style={{ width }}>
    <Descriptions resourcesRefs={{ items: [] }} uid='fc' widget={{} as never} widgetData={{ column: columns, items: formFacts[lang], variant: 'form' } as never} />
  </div>
)

export const fixtures: Fixtures = {
  'descriptions-form-columns': (params) => descriptionsFormColumns(Number(params.get('width') ?? 1240), Number(params.get('columns') ?? 2), params.get('lang') === 'en' ? 'en' : 'it'),
  'descriptions-narrow': (params) => descriptionsNarrow(Number(params.get('width') ?? 390), params.get('bordered') === '1', params.get('card') === '1', params.get('lang') === 'en' ? 'en' : 'it'),
  'descriptions-value-style': descriptionsValueStyle,
}
