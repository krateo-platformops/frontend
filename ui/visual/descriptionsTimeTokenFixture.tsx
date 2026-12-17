import { Card } from 'antd'

import Descriptions from '../src/widgets/Descriptions/Descriptions'

import type { Fixtures } from './harness'

/**
 * `?fixture=descriptions-time-token&lang=en|it`: a Descriptions whose values are sentences with a time token inside, as the
 * Platform review proposal's Decision and Change request facts are written by their RESTAction ("… by admin · {moment:…}; decided
 * when it is merged or closed"). The time is part of the sentence, not a box of its own between two others.
 */
const TEXT = {
  en: {
    ago: 'Last checked {moment:2026-11-25T14:08:00Z} by the nightly review',
    decision: 'Change request opened (review-1111) by admin · {moment:2026-11-25T08:30:00Z}; decided when it is merged or closed',
    plain: 'Waiting for a decision',
  },
  it: {
    ago: 'Ultimo controllo {moment:2026-11-25T14:08:00Z} dalla revisione notturna',
    decision: 'Richiesta di modifica aperta (review-1111) da admin · {moment:2026-11-25T08:30:00Z}; deciso quando viene unita o chiusa',
    plain: 'In attesa di una decisione',
  },
}

export const descriptionsTimeToken = (lang: 'en' | 'it') => (
  <div style={{ width: 640 }}>
    <Card>
      <Descriptions
        resourcesRefs={{ items: [] }}
        uid='tt'
        widget={{} as never}
        widgetData={{
          column: 1,
          items: [
            { label: lang === 'it' ? 'Stato' : 'State', value: TEXT[lang].plain },
            { label: lang === 'it' ? 'Decisione' : 'Decision', value: TEXT[lang].decision },
            { label: lang === 'it' ? 'Controllo' : 'Check', value: TEXT[lang].ago },
          ],
        }}
      />
    </Card>
  </div>
)

export const fixtures: Fixtures = {
  'descriptions-time-token': (params) => descriptionsTimeToken(params.get('lang') === 'it' ? 'it' : 'en'),
}

export const followsLang = ['descriptions-time-token']
