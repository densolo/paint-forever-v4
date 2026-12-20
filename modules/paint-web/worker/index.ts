/**
 * The Cloudflare Worker in front of the static site. Requests for the app's
 * files are served from the assets before this script runs (Cloudflare's
 * default), so it only sees what doesn't match a file: `POST /api/errors`,
 * the app's anonymous error reports, which it logs to Workers Logs; anything
 * else goes back to the assets (a 404).
 */
// The entry module must export only the handler: workerd treats every export
// as an entrypoint, so shared constants live in report.ts.
import { ERRORS_PATH, MAX_BODY_BYTES, sanitizeReport } from './report'

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname !== ERRORS_PATH) return env.ASSETS.fetch(request)
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })

    const declared = Number(request.headers.get('content-length') ?? 0)
    if (declared > MAX_BODY_BYTES) return new Response(null, { status: 413 })
    const text = await request.text()
    if (text.length > MAX_BODY_BYTES) return new Response(null, { status: 413 })

    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      return new Response(null, { status: 400 })
    }
    const report = sanitizeReport(body, request.headers.get('user-agent'))
    if (!report) return new Response(null, { status: 400 })

    // Workers Logs keeps this line; it holds only the sanitized fields.
    console.log(JSON.stringify({ type: 'client-error', ...report }))
    return new Response(null, { status: 204 })
  },
}
