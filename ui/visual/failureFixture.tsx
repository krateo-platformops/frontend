import { SubmitFailureAlert } from '../src/widgets/Form/SubmitFailureAlert'

/**
 * `?fixture=submit-failure&width=1240[&lang=it]`: the inline alert of a failed submit when the server's own text
 * has no final full stop (a webhook's answer, passed through as it came).
 */
export const submitFailure = (width: number) => (
  <div style={{ width }}>
    <SubmitFailureAlert failure={{ kind: 'http', message: 'admission webhook denied the request: the blueprint is not published', reason: 'Invalid', status: 422 }} />
  </div>
)
