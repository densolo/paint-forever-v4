import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import wasm from 'vite-plugin-wasm'
import topLevelAwait from 'vite-plugin-top-level-await'

// The app version has one source: the desktop app's version in tauri.conf.json.
const tauriConfig = JSON.parse(readFileSync(new URL('../paint-desktop/tauri.conf.json', import.meta.url), 'utf8'))
const build = {
  version: tauriConfig.version as string,
  // The commit in CI, else 'local'.
  build: process.env.GITHUB_SHA?.slice(0, 7) ?? 'local',
  // The build day (UTC), for telling builds apart in About.
  date: new Date().toISOString().slice(0, 10),
}

// /version.json: which build is live, so CI can wait for a deploy to arrive
// before running the end-to-end tests against it (modules/paint-e2e).
const versionFile: Plugin = {
  name: 'version-json',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(build) + '\n' })
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), wasm(), topLevelAwait(), versionFile],
  // Relative asset URLs: the same build works at a domain's root
  // (paint-forever.dc8.app, the Mac app) and under a path (GitHub Pages).
  base: './',
  // Shown in File > About; the build id also goes into error reports.
  define: {
    __APP_VERSION__: JSON.stringify(build.version),
    __APP_BUILD__: JSON.stringify(build.build),
    __APP_BUILD_DATE__: JSON.stringify(build.date),
  },
  // wasm-bindgen's generated JS needs modern syntax that vite-plugin-top-level-await's
  // esbuild transform can't downlevel to Vite's default (older) target list.
  build: {
    target: 'esnext',
  },
})
