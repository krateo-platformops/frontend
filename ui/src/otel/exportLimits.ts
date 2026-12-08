import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http'
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-web'

import { telemetryAuthHeaders } from './telemetryCredential'

/**
 * What snowplow's `POST /telemetry/v1/traces` accepts, and what the browser exporter does about it.
 *
 * SNOWPLOW'S LIMITS (krateo-platformops/snowplow @ 1.12.93,
 * go/snowplow/internal/telemetry/rum/):
 *   - body: `MaxBodyBytes = 512 << 10` (handler.go:30), 413 above it, with or without a
 *     Content-Length (the body is read through `http.MaxBytesReader`, handler.go:158);
 *   - spans: `MaxSpansPerRequest = 512` (decode.go:19), also a 413 (handler.go:166);
 *   - rate: `PerUserRate = 1`/s, `PerUserBurst = 10` (handler.go:35-36) per user, 429 with
 *     `Retry-After` (handler.go:135, header set at handler.go:217); one request in flight per user
 *     and a shared decode pool, both 429 with `Retry-After: 1` (handler.go:147, 155); and a global
 *     `GlobalSpansPerSecond = 2000` (handler.go:44), 429 with `Retry-After` (handler.go:193).
 *
 * WHAT THE LIBRARY DOES (installed @opentelemetry/otlp-exporter-base 0.223.0, fetch transport):
 *   - 429 (also 502/503/504) is "retryable" (`isExportHTTPErrorRetryable`); `RetryingTransport.send`
 *     (retrying-transport.js) retries up to 5 times, waiting the `Retry-After` seconds when the
 *     response has the header (`parseRetryAfterToMills`) and otherwise 1s, x1.5 per try, capped at
 *     5s, +-20% jitter; it gives up, without waiting, as soon as the next wait would pass the
 *     export deadline (`timeoutMillis`, 10 s from the first attempt). Then the batch is dropped.
 *   - 413 is not retryable: the transport returns `failure` and the batch is dropped at once.
 *   - A failure never throws into the page: `BatchSpanProcessor` hands it to `globalErrorHandler`
 *     (logged through `diag`), the queue is bounded (`maxQueueSize`, spans past it are dropped) and
 *     at most `concurrencyLimit` (30) exports are in flight.
 * So 429 and 413 need no code of ours; what a 413 needs is for it not to happen, below.
 */

/** snowplow's body cap, `MaxBodyBytes` (handler.go:30). */
export const SNOWPLOW_MAX_BODY_BYTES = 512 << 10

/** snowplow's per-request span cap, `MaxSpansPerRequest` (decode.go:19). */
export const SNOWPLOW_MAX_SPANS_PER_REQUEST = 512

/**
 * Spans per export request.
 *
 * The library's default is 512, which is snowplow's span cap exactly and, in bytes, no margin at
 * all: the OTLP/JSON of one exported span measures about 0.7 KiB with the three http attributes
 * and the route, up to about 1 KiB with the widget identity and a parent span id, so a full batch
 * of 512 is 360-520 KiB against a 512 KiB cap. A burst that fills a batch would be refused whole
 * with 413 (never retried), losing 512 spans to save nothing.
 *
 *   128 spans x 4 KiB per span = 512 KiB = SNOWPLOW_MAX_BODY_BYTES
 *
 * i.e. a batch fits even if every span were four times the measured size, and 128 is a quarter of
 * the span cap. A larger backlog is not lost: the batcher sends it as consecutive batches (queue
 * `maxQueueSize` 2048 = 16 batches), and a 429 on the way is retried per above.
 */
export const RUM_MAX_EXPORT_BATCH_SIZE = 128

/** The per-span budget the batch size above is derived from. */
export const RUM_SPAN_BYTE_BUDGET = SNOWPLOW_MAX_BODY_BYTES / RUM_MAX_EXPORT_BATCH_SIZE

/**
 * The span processor that ships to snowplow: the library's batcher over its OTLP/JSON exporter.
 * `tracesEndpoint` is the absolute-or-relative URL from endpoint.ts.
 */
export function createRumSpanProcessor(tracesEndpoint: string): BatchSpanProcessor {
  return new BatchSpanProcessor(
    new OTLPTraceExporter({
      // A FUNCTION, evaluated per request (otlp-exporter-base: `headers: await
      // this._parameters.headers()`), so a rotated token is picked up without rebuilding the
      // exporter. snowplow's endpoint answers 401 without it.
      //
      // The credential comes from the holder the SIGNED-IN SHELL fills while it is mounted
      // (telemetryCredential.ts), not from storage: a public page renders outside the shell
      // and sends no credential, its span exports included, even when an earlier sign-in left
      // a token behind. Nothing held, or no session stored: no header, snowplow answers 401 and
      // the batch is dropped — telemetry must never be the thing that throws.
      headers: (): Promise<Record<string, string>> => Promise.resolve(telemetryAuthHeaders()),
      url: tracesEndpoint,
    }),
    { maxExportBatchSize: RUM_MAX_EXPORT_BATCH_SIZE },
  )
}
