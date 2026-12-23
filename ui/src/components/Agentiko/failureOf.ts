import type { AgentikoFrame, AgentikoMessage } from './types'

/** What the rail keeps of a turn that ended in an error frame: the sentence, whether the answer broke off, and what the notice needs to offer. */
export const failureOf = (frame: Extract<AgentikoFrame, { kind: 'error' }>): NonNullable<AgentikoMessage['failure']> => ({
  brokeOff: frame.brokeOff === true,
  ...(frame.details ? { details: frame.details } : {}),
  message: frame.message,
  ...(frame.noRetry ? { noRetry: true } : {}),
  ...(frame.status ? { status: frame.status } : {}),
})

/** The messages with the turn `id` ended in the error `frame`: what had arrived stays, the sentence goes in `failure`, and the turn stops streaming. */
export const withFailure = (messages: AgentikoMessage[], id: string, frame: Extract<AgentikoFrame, { kind: 'error' }>): AgentikoMessage[] => (
  messages.map((message) => (message.id === id ? { ...message, failure: failureOf(frame), streaming: false } : message))
)
