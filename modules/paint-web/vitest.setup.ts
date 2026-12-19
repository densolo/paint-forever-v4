// Runs before every test file: an in-memory IndexedDB, the browser globals
// the engine and persistence modules touch, and the real WASM module.
import 'fake-indexeddb/auto'
import { readFile } from 'node:fs/promises'
import init from './src/wasm/paint_wasm.js'

class MemoryStorage {
  private items = new Map<string, string>()
  getItem(key: string): string | null {
    return this.items.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value)
  }
  removeItem(key: string): void {
    this.items.delete(key)
  }
  clear(): void {
    this.items.clear()
  }
}

const noListeners = { addEventListener() {}, removeEventListener() {} }

Object.assign(globalThis, {
  sessionStorage: new MemoryStorage(),
  window: { ...noListeners },
  document: { ...noListeners, visibilityState: 'visible' },
})

// The browser loads the .wasm with fetch(); in Node, hand init() the bytes.
// Later init() calls (Engine.create) reuse this instance. Run `just
// build-wasm` first if src/wasm is missing.
await init({ module_or_path: await readFile(new URL('./src/wasm/paint_wasm_bg.wasm', import.meta.url)) })
