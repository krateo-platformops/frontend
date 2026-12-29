/** A request of an action that was answered 401: the session is over. `body` is the answer's, which says why (utils/authFailureCause.ts). */
export class SessionEndedError extends Error {
  constructor(readonly body: unknown) {
    super('API request failed: 401 Unauthorized')
    this.name = 'SessionEndedError'
  }
}

/** The 401 an error stands for, itself or as its cause (a `/jq` evaluation that was refused); undefined for any other error. */
export const sessionEndedOf = (error: unknown): SessionEndedError | undefined => {
  if (error instanceof SessionEndedError) { return error }
  return error instanceof Error && error.cause instanceof SessionEndedError ? error.cause : undefined
}
