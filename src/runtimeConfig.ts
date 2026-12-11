declare global {
  interface Window {
    __STELLAR_CONFIG__?: {
      readonly oauthConfig?: unknown
      readonly childBindings?: unknown
      readonly portalManifest?: unknown
      readonly portalEnvironment?: string
    }
  }
}

const EXTRA_PATH_WORKBENCHES = ['tianquan', 'yaoguang', 'tianji', 'tianxuan'] as const

export function runtimeChildBindings(fallback: string | undefined): string | undefined {
  const configured = window.__STELLAR_CONFIG__?.childBindings
  if (configured == null) return fallback
  if (typeof configured === 'object' && !Array.isArray(configured)) {
    const merged: Record<string, unknown> = { ...(configured as Record<string, unknown>) }
    const origin = typeof window !== 'undefined' && window.location?.origin?.startsWith('http') ? window.location.origin : ''
    if (origin) {
      for (const app of EXTRA_PATH_WORKBENCHES) {
        if (!(app in merged)) {
          merged[app] = {
            resource: `${origin}/${app}/api`,
            url: `${origin}/${app}/`,
            standaloneUrl: `${origin}/${app}/`,
          }
        }
      }
    }
    return JSON.stringify(merged)
  }
  throw new Error('STELLAR_CHILD_BINDINGS_INVALID')
}

export function runtimeOAuthConfig(fallback: string | undefined): string | undefined {
  const configured = window.__STELLAR_CONFIG__?.oauthConfig
  if (configured == null || typeof configured === 'string' && !configured.trim()) return fallback
  if (typeof configured === 'string') return configured
  if (typeof configured === 'object' && !Array.isArray(configured)) return JSON.stringify(configured)
  throw new Error('STELLAR_OAUTH_CONFIG_INVALID')
}
