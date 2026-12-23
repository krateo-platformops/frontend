import type { AgentikoFrame, AgentikoMessage } from './types'

/** What the rail keeps of a turn that ended in an error frame: the sentence, whether the answer broke off, and what the notice needs to offer. */
export const failureOf = (frame: Extract<AgentikoFrame, { kind: 'error' }>): NonNullable<AgentikoMessage['failure']> => ({
  brokeOff: frame.brokeOff === true,
  ...(frame.details ? { details: frame.details } : {}),
  message: frame.message,
  ...(frame.noRetry ? { noRetry: true } : {}),
  ...(frame.status ? { status: frame.status } : {}),
})
