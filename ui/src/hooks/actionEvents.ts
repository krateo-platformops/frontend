/** An event of the events stream, as an action that waits on one reads it. */
export interface EventData {
  involvedObject: {
    uid: string
  }
  reason: string
}
