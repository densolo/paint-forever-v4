import { defineConfig } from '@playwright/test'

// End-to-end tests of paint-web in a real browser: the installed Google
// Chrome (GitHub's Ubuntu runners ship it too), so no Playwright browser
// download.
//
// Target:
// - local (default): Playwright starts paint-web's Vite dev server on its own
//   port, apart from `just dev` on 5173. Build the WASM first (`just
//   test-e2e` does both).
// - E2E_BASE_URL=https://paint-forever.dc8.app: the live site, no server.
//   With E2E_EXPECT_BUILD=<short commit>, global-setup.ts first waits until
//   the site's /version.json reports that build (a deploy takes a moment to
//   reach every Cloudflare location).
const PORT = 5174
// The site to test; a trailing slash keeps relative paths under it (GitHub Pages).
const remote = process.env.E2E_BASE_URL?.replace(/\/?$/, '/')

export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // In CI also an HTML report (playwright-report/), which the workflows upload
  // with test-results/ (screenshots and traces of failed tests).
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: remote ?? `http://localhost:${PORT}`,
    channel: 'chrome',
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // No video: it needs Playwright's own ffmpeg download, and the trace
    // already holds a screenshot of every step.
  },
  webServer: remote
    ? undefined
    : {
        command: `pnpm --dir ../paint-web exec vite --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
})
