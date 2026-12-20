import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import wasm from 'vite-plugin-wasm'
import topLevelAwait from 'vite-plugin-top-level-await'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), wasm(), topLevelAwait()],
  // The build id in error reports: the commit in CI, else 'local'.
  define: {
    __APP_BUILD__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'local'),
  },
  // wasm-bindgen's generated JS needs modern syntax that vite-plugin-top-level-await's
  // esbuild transform can't downlevel to Vite's default (older) target list.
  build: {
    target: 'esnext',
  },
})
