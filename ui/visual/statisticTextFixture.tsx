import { setLocale } from '../src/i18n'
import StatisticWidget from '../src/widgets/Statistic/Statistic'

import type { Fixtures } from './harness'

/**
 * `?fixture=statistic-text`: two Statistic tiles side by side in a phone-width row (342px), each with a value that is TEXT ("In esecuzione",
 * "4 su 4 in salute"), and a number tile for the size it keeps. statisticText.spec.ts: a text value never leaves its tile, wraps
 * between words (no word is broken), and is smaller than the numeral.
 */
const tile = (testId: string, title: string, value: number | string) => (
  <div data-testid={testId} style={{ border: '1px solid var(--border-color)', flex: '1 1 0', minWidth: 0, padding: 12 }}>
    <StatisticWidget resourcesRefs={{ items: [] }} uid={testId} widget={{} as never} widgetData={{ title, value }} />
  </div>
)

export const statisticText = (lang: 'en' | 'it') => {
  void setLocale(lang)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: 342 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        {tile('text-a', 'Stato', 'In esecuzione')}
        {tile('text-b', 'Salute', '4 su 4 in salute')}
      </div>
      <div style={{ display: 'flex' }}>{tile('number', 'Composizioni', 1495)}</div>
    </div>
  )
}

export const fixtures: Fixtures = {
  'statistic-text': (params) => statisticText(params.get('lang') === 'it' ? 'it' : 'en'),
}
