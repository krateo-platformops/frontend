/** What refreshSse.wire.test.ts sends and answers with: the headers, the events and the stream of a stand-in snowplow. Tests only. */
export const CRED = { getAccessToken: () => 'test-token', resume: () => Promise.resolve('resumed' as const) }
export const LIMITS = { 'X-Snowplow-Refreshes-Max-Bytes': '524288', 'X-Snowplow-Refreshes-Max-Entries': '512' }
export const WORD = { 'X-Snowplow-Refreshes-Accepts': 'key', ...LIMITS }

export interface Sent { held?: string; key?: string; name: string }
export interface Answer { digest?: string; key: string }

export const bytes = (text: string) => new TextEncoder().encode(text)
export const event = (words: string) => `event: refresh\ndata: ${words}\n\n`
export const params = (name: string) => new URLSearchParams({ apiVersion: 'g/v1', name, namespace: 'ns', resource: 'r' })

/** 44 parts of about 390 bytes with both: with `held` alone within 16,384 bytes, with `key` too over them. */
export const LONG_NAMES = Array.from({ length: 44 }, (_unused, index) => `composition-detail-part-${String(index).padStart(2, '0')}-${'x'.repeat(160)}`)
/** The bytes of a list as it is sent. */
export const sizeOf = (list: Sent[]) => bytes(JSON.stringify(list)).length

/** What snowplow writes when a stream opens: an event for each part whose `held` is not the digest of its answer now. */
export const eventsBehind = (list: Sent[], answerOf: (name: string) => Answer): string => list
  .filter(({ held, key, name }) => key && held !== answerOf(name).digest)
  .map(({ key, name }) => event(`${key} ${answerOf(name).key}`))
  .join('')

/** How often snowplow writes a keepalive to an open stream. */
const KEEPALIVE_MS = 20_000

/** `/refreshes` accepted: a stream that stays open, with `first` written to it at once, and a keepalive every 20 s unless it is `silent`. */
export const streamAnswer = (headers: Record<string, string>, first: string, opened: (stream: ReadableStreamDefaultController<Uint8Array>) => void, silent = false): Response => new Response(new ReadableStream<Uint8Array>({
  start(controller) {
    opened(controller)
    if (first) { controller.enqueue(bytes(first)) }
    if (silent) { return }
    const keepalive = setInterval(() => {
      try {
        controller.enqueue(bytes(': keepalive\n\n'))
      } catch {
        // The test has closed the stream.
        clearInterval(keepalive)
      }
    }, KEEPALIVE_MS)
  },
}), { headers, status: 200 })
