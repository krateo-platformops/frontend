import { SubmitFailureAlert } from '../src/widgets/Form/SubmitFailureAlert'

import type { Fixtures } from './harness'

/**
 * `?fixture=submit-failure&width=1240[&lang=it]`: the inline alert of a failed submit, where the form's own sentences ("Your values
 * are kept.") stand on a line of their own under the advice.
 */
export const submitFailure = (width: number) => (
  <div style={{ width }}>
    <SubmitFailureAlert failure={{ kind: 'http', message: 'admission webhook denied the request: the blueprint is not published', reason: 'Invalid', status: 422 }} />
  </div>
)

export const fixtures: Fixtures = {
  'submit-failure': (params) => submitFailure(Number(params.get('width') ?? 1240)),
}

export const followsLang = ['submit-failure']
