import type { FullConfig } from '@playwright/test'

/**
 * With E2E_EXPECT_BUILD set (a short commit id), waits until the target's
 * version.json (next to the app) reports that build, for up to E2E_WAIT_SECONDS (default 300).
 * CI sets it after a deploy, so the tests run against the new version and
 * not one a Cloudflare location still serves.
 */
export default async function globalSetup(config: FullConfig): Promise<void> {
  const expected = process.env.E2E_EXPECT_BUILD
  if (!expected) return
  const baseURL = config.projects[0].use.baseURL
  if (!baseURL) throw new Error('no baseURL')
  const deadline = Date.now() + Number(process.env.E2E_WAIT_SECONDS ?? 300) * 1000
  let seen = 'nothing yet'
  for (;;) {
    try {
      const res = await fetch(new URL(`version.json?t=${Date.now()}`, baseURL), { cache: 'no-store' })
      if (res.ok) {
        const info = (await res.json()) as { build?: string }
        seen = info.build ?? 'no build field'
        if (seen === expected) {
          console.log(`${baseURL} serves build ${expected}`)
          return
        }
      } else {
        seen = `HTTP ${res.status}`
      }
    } catch (e) {
      seen = String(e)
    }
    if (Date.now() > deadline) throw new Error(`${baseURL} still serves ${seen}, not build ${expected}`)
    await new Promise((r) => setTimeout(r, 5000))
  }
}
