import { useEffect } from 'react'

import StepUpNoticeHost from '../src/stepup/StepUpNoticeHost'
import { showTimeoutNotice } from '../src/stepup/timeoutNotice'

import type { Fixtures } from './harness'

/**
 * `?fixture=step-up-timeout-verify`, `step-up-timeout-confirm` and `step-up-timeout-partial`: the notice a dialog leaves when
 * five minutes passed without an answer. The real StepUpNoticeHost and the same call the three timeouts make (timeoutNotice.ts);
 * no dialog, no popup, no provider.
 */
// The action's name is the gated action's own label, in the viewer's language (its labelKey), so the fixture hands over the name in that language.
const NAMES = { en: { grants: 'Updating the access grants', request: 'Approving an access request' }, it: { grants: 'Aggiornamento dei permessi di accesso', request: 'Approvazione di una richiesta di accesso' } }

const Notice = ({ kind, lang }: { kind: 'verify' | 'confirm' | 'partial'; lang: 'en' | 'it' }) => {
  useEffect(() => {
    if (kind === 'verify') { showTimeoutNotice('verify', { action: NAMES[lang].request }) }
    if (kind === 'confirm') { showTimeoutNotice('confirm') }
    if (kind === 'partial') { showTimeoutNotice('confirm', { action: NAMES[lang].grants, applied: 2 }) }
  }, [kind, lang])
  return <StepUpNoticeHost />
}

export const followsLang = ['step-up-timeout-verify', 'step-up-timeout-confirm', 'step-up-timeout-partial']

export const fixtures: Fixtures = {
  'step-up-timeout-confirm': (params) => <Notice kind='confirm' lang={params.get('lang') === 'it' ? 'it' : 'en'} />,
  'step-up-timeout-partial': (params) => <Notice kind='partial' lang={params.get('lang') === 'it' ? 'it' : 'en'} />,
  'step-up-timeout-verify': (params) => <Notice kind='verify' lang={params.get('lang') === 'it' ? 'it' : 'en'} />,
}
