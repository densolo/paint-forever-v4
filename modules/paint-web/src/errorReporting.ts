/**
 * Anonymous error reports for the web version: uncaught errors and unhandled
 * promise rejections are posted to the site's own Worker (`/api/errors`,
 * `worker/index.ts`), which logs them to Workers Logs. A report holds the
 * error message and stack, the build, the page path and (added by the
 * Worker) the browser's user agent: never pictures, clipboard or page text.
 * Only on the live site (`REPORTING_HOST`), never in the native apps.
 * Described in public/privacy-web.html; keep the two in step.
 */

export const ERRORS_ENDPOINT = '/api/errors'
/** Reports are sent only when the page is served from this host (the live site). */
export const REPORTING_HOST = 'paint-forever.dc8.app'
/** At most this many reports per page load, each message once. */
export const MAX_REPORTS = 5

export interface ClientReport {
  kind: 'error' | 'rejection'
  message: string
  stack: string
  build: string
  path: string
}

/** Noise that isn't ours to fix: other origins' scripts, extensions, browser quirks. */
export function isNoise(message: string, stack: string): boolean {
  if (message === 'Script error.' || message === 'Script error') return true
  if (/ResizeObserver loop/.test(message)) return true
  return /(chrome|moz|safari(-web)?)-extension:\/\//.test(stack)
}

/** Turns an error event's payload into a report, or `null` to skip it. */
export function toReport(kind: ClientReport['kind'], error: unknown, fallbackMessage: string, build: string, path: string): ClientReport | null {
  const message = (error instanceof Error ? `${error.name}: ${error.message}` : typeof error === 'string' ? error : fallbackMessage).slice(0, 500)
  const stack = error instanceof Error ? (error.stack ?? '').slice(0, 4000) : ''
  if (!message || isNoise(message, stack)) return null
  return { kind, message, stack, build, path }
}

/** Starts reporting; returns a function that stops it. */
export function installErrorReporting(build: string, send: (report: ClientReport) => void = post): () => void {
  const seen = new Set<string>()
  const report = (r: ClientReport | null) => {
    if (!r || seen.size >= MAX_REPORTS || seen.has(r.message)) return
    seen.add(r.message)
    send(r)
  }
  const onError = (e: ErrorEvent) => report(toReport('error', e.error, e.message, build, location.pathname))
  const onRejection = (e: PromiseRejectionEvent) => report(toReport('rejection', e.reason, 'Unhandled promise rejection', build, location.pathname))
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)
  return () => {
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onRejection)
  }
}

function post(report: ClientReport): void {
  const body = JSON.stringify(report)
  try {
    if (navigator.sendBeacon?.(ERRORS_ENDPOINT, new Blob([body], { type: 'application/json' }))) return
    void fetch(ERRORS_ENDPOINT, { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {})
  } catch {
    // Reporting must never cause errors of its own.
  }
}
