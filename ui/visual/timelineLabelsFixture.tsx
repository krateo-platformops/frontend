import { setLocale } from '../src/i18n'
import TimelineWidget from '../src/widgets/Timeline/Timeline'

import type { Fixtures } from './harness'

/**
 * `?fixture=timeline-labels`: a Timeline with a short label per item ("step 1" .. "step 4", as an incident's reasoning trace) and `titleSpan: 3`
 * in a phone-width box (342px). timelineLabels.spec.ts: the title column is never narrower than its text, so a label never runs under the dot.
 */
const items = [1, 2, 3, 4].map((index) => ({ content: `What the agent checked in step ${index}`, title: `step ${index}` }))

export const timelineLabels = (lang: 'en' | 'it') => {
  void setLocale(lang)
  return (
    <div data-testid='box' style={{ width: 342 }}>
      <TimelineWidget resourcesRefs={{ items: [] }} uid='timeline-labels' widget={{} as never} widgetData={{ items, mode: 'start', titleSpan: 3 } as never} />
    </div>
  )
}

export const fixtures: Fixtures = {
  'timeline-labels': (params) => timelineLabels(params.get('lang') === 'it' ? 'it' : 'en'),
}
