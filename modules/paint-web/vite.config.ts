import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import wasm from 'vite-plugin-wasm'
import topLevelAwait from 'vite-plugin-top-level-await'

// The app version has one source: the desktop app's version in tauri.conf.json.
const tauriConfig = JSON.parse(readFileSync(new URL('../paint-desktop/tauri.conf.json', import.meta.url), 'utf8'))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), wasm(), topLevelAwait()],
  // Shown in File > About; the build id also goes into error reports.
  define: {
    __APP_VERSION__: JSON.stringify(tauriConfig.version),
    // The commit in CI, else 'local'.
    __APP_BUILD__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'local'),
    // The build day (UTC), for telling builds apart in About.
    __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  // wasm-bindgen's generated JS needs modern syntax that vite-plugin-top-level-await's
  // esbuild transform can't downlevel to Vite's default (older) target list.
  build: {
    target: 'esnext',
  },
})
