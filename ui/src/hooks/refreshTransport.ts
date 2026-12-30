/** How the list of parts reaches snowplow's `/refreshes` (hooks/refreshSse.ts): in a POST body, or in the URL for one that has no such route. */
import { base64UrlEncode } from './sseFrames'

export class RefreshTransport {
  /**
   * Sticky for the life of the page: snowplow answered the POST subscription with 404/405,
   * so it predates the body transport and every reconnect goes straight to `GET ?sub=`. Not
   * reset on reconnect — a server rolled mid-session is picked up on the next page load, and
   * re-probing POST on every retry would cost a round trip per attempt against an old server.
   */
  private postUnsupported = false
  /** The coordinates (as built for the stream) whose extras came from a body; see RefreshEntry.bodyOnly. */
  private readonly bodyOnly = new WeakSet<object>()

  /** The coordinate's extras came from a request body. */
  keepOutOfUrl(coord: object): void {
    this.bodyOnly.add(coord)
  }

  staysOutOfUrl(coord: object): boolean {
    return this.bodyOnly.has(coord)
  }

  /**
   * Open the stream, preferring the POST body and falling back to `GET ?sub=`.
   *
   * WHY THE BODY. `GET /refreshes?sub=` carries the whole subscription base64'd in the query
   * string, so the URL grows ~361 B per widget. Measured on the demo cluster: a 50-widget composition page
   * produced an 18,098-character URL and the INGRESS answered 431 before snowplow saw it — 0
   * stream chunks, 6 immediate closes — while a 17-widget page on the same build returned 200
   * and held the stream open. A body has no length limit of that kind and needs no base64, so
   * the 1.33x encoding inflation goes too (50 coords: 8,401 B of JSON against 11,204 B of base64).
   *
   * WHERE THE CLIFF ACTUALLY IS — measured on the demo cluster, 2026-10-10, and superseding the "~22 widgets"
   * first written here. It is NOT a request-line limit: it is a ~16 KiB budget for the WHOLE
   * HTTP/2 header block, so the query string shares its allowance with every other header. Bare
   * client: through at 16,133 chars, refused at 16,134. Adding 1,627 bytes of headers moved the
   * cliff by exactly 1,627.
   *
   * WHAT SHARES THE BUDGET IS THE BEARER TOKEN, NOT A COOKIE — and refreshSse.ts says so
   * in its header, which is why writing "session cookie" here was wrong twice over. `document.cookie` is
   * EMPTY on this portal; snowplow is authenticated with `Authorization: Bearer`, measured at 928
   * bytes. So the cliff moves with the TOKEN, and a token grows with the user's role and group
   * claims — the same page can therefore work for one user and 431 for another whose claims are
   * fatter. There is still no fixed safe widget count to design against.
   *
   * HEADROOM, measured 2026-10-10: the composition detail page subscribed 30 coordinates at
   * 10,656 characters and got a 200 — under the ~15,200 left once the token is accounted for. At
   * ~354 encoded bytes per coordinate that is about thirteen coordinates of margin. (On 2026-10-07
   * the same route carried 50 widgets, produced an 18,098-character URL and WAS refused, so the
   * page's own density moved between those readings; both numbers are real.) The point is that the
   * margin is thin and a page gaining a dozen widgets crosses it silently.
   *
   * The 431 is the edge's: it carries no application headers, and snowplow has no code emitting one.
   *
   * WHY THE FALLBACK, rather than requiring the server first. snowplow accepts the body only from
   * 1.12.41; 1.12.38 and earlier do not. Falling back on 404/405 means this can deploy in either
   * order — against an old server every subscription still works exactly as before, and the body
   * transport starts being used the moment the server supports it, with no client change.
   */
  async open(baseUrl: string, coords: object[], token: string, signal: AbortSignal): Promise<Response> {
    const headers = { Accept: 'text/event-stream', Authorization: `Bearer ${token}` }

    if (!this.postUnsupported) {
      const posted = await fetch(`${baseUrl}/refreshes`, {
        body: JSON.stringify(coords),
        headers: { ...headers, 'Content-Type': 'application/json' },
        method: 'POST',
        signal,
      })
      // 404/405 is "this server has no POST route", not "this subscription is bad". Anything
      // else — including 401 and 5xx — is a real answer and belongs to the caller's handling.
      if (posted.status !== 404 && posted.status !== 405) { return posted }
      this.postUnsupported = true
      console.warn(`[live-refresh] snowplow answered the POST subscription with ${posted.status}; it predates the body transport, falling back to GET ?sub= for this session`)
    }

    // A coordinate whose extras came from a request body stays out of a URL: the GET form has no
    // other place for them. That widget is simply not live on this transport.
    const sub = base64UrlEncode(JSON.stringify(coords.filter((coord) => !this.staysOutOfUrl(coord))))

    return fetch(`${baseUrl}/refreshes?sub=${sub}`, { headers, signal })
  }
}
