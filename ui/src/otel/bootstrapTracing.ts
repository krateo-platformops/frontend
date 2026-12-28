import { tracesEndpointOf, type TelemetryConfig } from './endpoint.ts'

/**
 * Bootstrap browser-side OTel tracing BEFORE React mounts, so the provider + fetch/XHR instrumentation are in place for the very
 * first backend calls (they carry the trace headers). The caller mounts after this resolves.
 *
 * The configuration read and the tracing module were both started already (startup.ts), so the wait is the slower of the two, not
 * their sum. Gated default-OFF: with no traces endpoint in the configuration, or a configuration that did not load, nothing runs and
 * the default runtime path is byte-identical (no provider, no traceparent headers). Best-effort: it never rejects, mounting always goes on.
 */
export async function bootstrapTracing<Cfg extends { api?: TelemetryConfig }>(
  config: Promise<Cfg>,
  tracing: Promise<{ initTracing: (cfg: Cfg) => void }>,
): Promise<void> {
  // /logout waits for nothing: it must work when the configuration never answers.
  if (globalThis.window?.location.pathname === '/logout') { return }
  try {
    const cfg = await config
    if (tracesEndpointOf(cfg?.api)) {
      const { initTracing } = await tracing
      initTracing(cfg)
    }
  } catch {
    // Tracing is best-effort observability; never let it break app startup.
  }
}
