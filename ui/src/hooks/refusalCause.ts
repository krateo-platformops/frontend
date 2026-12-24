import { type AuthFailureCause, authFailureCauseOf } from '../utils/authFailureCause'

/**
 * Why a live stream's request was answered 401, read from the answer the way a read or a write reads it (utils/authFailureCause: the Status
 * body's `details.causes[0].reason`). A stream that is told the sign-in ENDED must not say it EXPIRED. No body, a body that is not JSON or
 * one without a reason gives `undefined`, and the dialog says what it always said.
 */
export const refusalCauseOf = async (response: Response): Promise<AuthFailureCause | undefined> => {
  try {
    const body: unknown = await response.json()
    const cause = authFailureCauseOf(body)

    return cause.reason === null ? undefined : cause
  } catch {
    return undefined
  }
}
