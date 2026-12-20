/**
 * Validates an error report posted by the app and keeps only the fields we
 * allow, each cut to a fixed length. Anything else in the body is dropped, so
 * the logs can never hold more than the privacy policy says: the error, the
 * app version, the browser, and the page path (no query string).
 */

/** The route the app posts reports to (`src/errorReporting.ts`). */
export const ERRORS_PATH = '/api/errors'

/** Reports larger than this are refused before parsing. */
export const MAX_BODY_BYTES = 8 * 1024

export interface ErrorReport {
  kind: 'error' | 'rejection'
  message: string
  stack: string
  build: string
  path: string
  userAgent: string
}

const clip = (value: unknown, max: number): string => (typeof value === 'string' ? value.slice(0, max) : '')

/** The report to log, or `null` when the body isn't a usable report. */
export function sanitizeReport(body: unknown, userAgent: string | null): ErrorReport | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const message = clip(b.message, 500).trim()
  if (!message) return null
  const path = clip(b.path, 200)
  return {
    kind: b.kind === 'rejection' ? 'rejection' : 'error',
    message,
    stack: clip(b.stack, 4000),
    build: clip(b.build, 40),
    // The path only: a query string or fragment could carry anything.
    path: path.startsWith('/') ? path.split(/[?#]/)[0] : '',
    userAgent: (userAgent ?? '').slice(0, 200),
  }
}
