/** Whether the snowplow at the other end takes `key` in the list of parts (hooks/refreshSse.ts). Nothing is sent under a name before it has said so. */
import { acceptsKey, callsSayKey } from './refreshRecords'

/** Asks `/capabilities` whether this snowplow takes `key`. Never rejects. */
export type AskToken = (baseUrl: string, getAccessToken: () => string) => Promise<boolean>

export class TakesKey {
  /** What the last `/refreshes` answer said; undefined before the first. */
  private stream: boolean | undefined
  /** `/capabilities` has said it: the only way to know it while no part is served. */
  private token = false

  /**
   * `/refreshes` decides, by its last answer. What `/call` and `/capabilities` say counts only until it has given one: in a
   * rolling update they may come from another pod, and going by them the page would be read and the stream opened round and
   * round for as long as both kinds live. The list without names goes on opening, so a newer snowplow is noticed there.
   */
  says(): boolean {
    return this.stream ?? (callsSayKey() || this.token)
  }

  /** `/refreshes` has answered. */
  answered(headers: Headers): boolean {
    this.stream = acceptsKey(headers)
    return this.stream
  }

  /** No list waits for the token: it is asked beside the opening, and `onNews` is told if it changes the answer. */
  lookForToken(ask: AskToken | undefined, baseUrl: string, getAccessToken: () => string, onNews: () => void): void {
    if (!ask || this.token || this.stream !== undefined || callsSayKey()) { return }
    void ask(baseUrl, getAccessToken).then((says) => {
      if (!says || this.token) { return }
      this.token = true
      if (this.stream === undefined) { onNews() }
    })
  }

  reset(): void {
    this.stream = undefined
    this.token = false
  }
}
