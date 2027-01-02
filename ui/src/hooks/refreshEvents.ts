import { drainSseEvents, parseSseBlock } from './sseFrames'

/**
 * Reads the events of an open `/refreshes` stream until it ends, one way or the other: closed by the server, aborted, or cut by
 * the network. `onBytes` is told whenever anything arrives, a keepalive too. It never throws; what happens next is the caller's (RefreshManager.scheduleRetry).
 */
export const readRefreshEvents = async (body: ReadableStream<Uint8Array>, onRefresh: (name: string, follows: string | undefined) => void, onBytes: () => void): Promise<void> => {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      // eslint-disable-next-line no-await-in-loop -- sequential stream reads are inherent to SSE
      const { done, value } = await reader.read()
      if (done) { break }
      onBytes()
      buffer += decoder.decode(value, { stream: true })
      const { events, rest } = drainSseEvents(buffer)
      buffer = rest
      events.forEach((block) => {
        const { data, event } = parseSseBlock(block)
        // One word: the part. Two, from a snowplow that takes `key`: the name we sent, and the key the stream is on now.
        const [name, follows] = data?.trim().split(/\s+/) ?? []
        if (event === 'refresh' && name) { onRefresh(name, follows) }
      })
    }
  } catch { /* aborted or transport error: it has ended */ }
}
