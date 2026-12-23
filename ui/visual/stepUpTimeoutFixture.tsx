import { useEffect } from 'react'

import StepUpNoticeHost from '../src/stepup/StepUpNoticeHost'
import { showTimeoutNotice } from '../src/stepup/timeoutNotice'

import type { Fixtures } from './harness'

/**
 * `?fixture=step-up-timeout-verify`, `step-up-timeout-confirm` and `step-up-timeout-partial`: the notice a dialog leaves when
 * five minutes passed without an answer. The real StepUpNoticeHost and the same call the three timeouts make (timeoutNotice.ts);
 * no dialog, no popup, no provider.
 */
const Notice = ({ kind }: { kind: 'verify' | 'confirm' | 'partial' }) => {
  useEffect(() => {
    if (kind === 'verify') { showTimeoutNotice('verify', { action: 'Approving an access request' }) }
    if (kind === 'confirm') { showTimeoutNotice('confirm') }
    if (kind === 'partial') { showTimeoutNotice('confirm', { action: 'Updating the access grants', applied: 2 }) }
  }, [kind])
  return <StepUpNoticeHost />
}

export const followsLang = ['step-up-timeout-verify', 'step-up-timeout-confirm', 'step-up-timeout-partial']

export const fixtures: Fixtures = {
  'step-up-timeout-confirm': () => <Notice kind='confirm' />,
  'step-up-timeout-partial': () => <Notice kind='partial' />,
  'step-up-timeout-verify': () => <Notice kind='verify' />,
}
