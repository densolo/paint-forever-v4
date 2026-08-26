import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import wasm from 'vite-plugin-wasm'
import topLevelAwait from 'vite-plugin-top-level-await'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), wasm(), topLevelAwait()],
  // wasm-bindgen's generated JS needs modern syntax that vite-plugin-top-level-await's
  // esbuild transform can't downlevel to Vite's default (older) target list.
  build: {
    target: 'esnext',
  },
})
