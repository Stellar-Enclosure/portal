import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import localManifest from '../../public/portal-manifest/local.json'

const memoryStore = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  writable: true,
  value: {
    get length() { return memoryStore.size },
    clear() { memoryStore.clear() },
    getItem(k: string) { return memoryStore.has(k) ? memoryStore.get(k)! : null },
    key(i: number) { return Array.from(memoryStore.keys())[i] ?? null },
    removeItem(k: string) { memoryStore.delete(k) },
    setItem(k: string, v: string) { memoryStore.set(k, String(v)) },
  },
})

beforeEach(() => {
  const bindings = Object.fromEntries(Object.entries(localManifest).map(([key, {resource, url, standaloneUrl}]) =>
    [key, {resource, url, standaloneUrl}]))
  vi.stubEnv('VITE_PORTAL_CHILD_BINDINGS', JSON.stringify(bindings))
})

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: query.includes('min-width'),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }),
})

afterEach(() => {
  cleanup()
})

vi.mock('wujie', () => {
  type WujieTestOptions = {
    readonly el: HTMLElement
    readonly afterMount?: () => void
    readonly beforeUnmount?: () => void
    readonly afterUnmount?: () => void
    readonly loadError?: (url: string, error: Error) => void
  }

  const startApp = vi.fn(async (options: WujieTestOptions) => {
    const events = ((window as unknown as Record<string, unknown>).__WUJIE_TEST_EVENTS ?? []) as string[]
    ;(window as unknown as Record<string, unknown>).__WUJIE_TEST_EVENTS = events
    events.push('beforeLoad')
    const child = document.createElement('div')
    child.dataset.testid = 'wujie-child'
    child.textContent = '子应用已加载'
    options.el.appendChild(child)
    events.push('afterMount')
    options.afterMount?.()
    ;(window as unknown as Record<string, unknown>).__WUJIE_TEST_TRIGGER_LOAD_ERROR = () => {
      events.push('loadError')
      options.loadError?.('/children/test.js', new Error('child load failed'))
    }
    return () => {
      events.push('beforeUnmount')
      options.beforeUnmount?.()
      child.remove()
      events.push('afterUnmount')
      options.afterUnmount?.()
    }
  })

  return { startApp, destroyApp: vi.fn(async () => undefined) }
})
