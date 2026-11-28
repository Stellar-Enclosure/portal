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

export function runtimeChildBindings(fallback: string | undefined): string | undefined {
  const configured = window.__STELLAR_CONFIG__?.childBindings
  if (configured == null) return fallback
  if (typeof configured === 'object' && !Array.isArray(configured)) return JSON.stringify(configured)
  throw new Error('STELLAR_CHILD_BINDINGS_INVALID')
}

export function runtimeOAuthConfig(fallback: string | undefined): string | undefined {
  const configured = window.__STELLAR_CONFIG__?.oauthConfig
  if (configured == null || typeof configured === 'string' && !configured.trim()) return fallback
  if (typeof configured === 'string') return configured
  if (typeof configured === 'object' && !Array.isArray(configured)) return JSON.stringify(configured)
  throw new Error('STELLAR_OAUTH_CONFIG_INVALID')
}
