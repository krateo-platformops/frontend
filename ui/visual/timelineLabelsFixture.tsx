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

/** `?fixture=timeline-long-title&width=<px>`: the same timeline with one title of 80 characters among short ones, in a box of the given width. */
const LONG_TITLE = 'a title that goes on and on, naming a resource, a namespace and a reason, in eighty chars'
const longItems = [{ content: 'What the agent checked first', title: 'step 1' }, { content: 'What the agent found in the long step', title: LONG_TITLE }, { content: 'What it did last', title: 'step 3' }]

export const timelineLongTitle = (lang: 'en' | 'it', width: number) => {
  void setLocale(lang)
  return (
    <div data-testid='box' style={{ width }}>
      <TimelineWidget resourcesRefs={{ items: [] }} uid='timeline-long-title' widget={{} as never} widgetData={{ items: longItems, mode: 'start', titleSpan: 3 } as never} />
    </div>
  )
}

export const fixtures: Fixtures = {
  'timeline-long-title': (params) => timelineLongTitle(params.get('lang') === 'it' ? 'it' : 'en', Number(params.get('width') ?? 342)),
  'timeline-labels': (params) => timelineLabels(params.get('lang') === 'it' ? 'it' : 'en'),
}
