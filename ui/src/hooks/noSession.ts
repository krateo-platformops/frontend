/** The token getter and SSE client of a transport without a session: there are none, and asking is a bug. */
export const noSession = (): never => {
  throw new Error('No signed-in session: this page reads with the anonymous transport.')
}
