import { afterEach, describe, expect, it, vi } from 'vitest'
import worker from '../index'
import { ERRORS_PATH } from '../report'

const env = { ASSETS: { fetch: vi.fn(async () => new Response('asset', { status: 404 })) } }
const url = `https://paint-forever.dc8.app${ERRORS_PATH}`
const post = (body: string, headers: Record<string, string> = {}) =>
  worker.fetch(new Request(url, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'User-Agent': 'UA', ...headers } }), env)

afterEach(() => vi.restoreAllMocks())

describe('worker', () => {
  it('logs a sanitized report and answers 204', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const res = await post(JSON.stringify({ message: 'boom', stack: 's', build: 'b', path: '/?q=1', extra: 'dropped' }))
    expect(res.status).toBe(204)
    expect(JSON.parse(log.mock.calls[0][0] as string)).toEqual({ type: 'client-error', kind: 'error', message: 'boom', stack: 's', build: 'b', path: '/', userAgent: 'UA' })
  })

  it('refuses bad requests without logging', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    expect((await post('not json')).status).toBe(400)
    expect((await post(JSON.stringify({ stack: 'no message' }))).status).toBe(400)
    expect((await post(JSON.stringify({ message: 'x'.repeat(9000) }))).status).toBe(413)
    expect((await worker.fetch(new Request(url), env)).status).toBe(405)
    expect(log).not.toHaveBeenCalled()
  })

  it('passes every other path to the static assets', async () => {
    const res = await worker.fetch(new Request('https://paint-forever.dc8.app/missing'), env)
    expect(await res.text()).toBe('asset')
    expect(env.ASSETS.fetch).toHaveBeenCalled()
  })
})
