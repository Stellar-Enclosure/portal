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

const ALL_PATH_WORKBENCHES = [
  'tianquan',
  'tianshu',
  'yuheng',
  'yaoguang',
  'tianji',
  'tianxuan',
  'chuanshe',
  'zongren',
  'bodu',
  'liesi',
] as const

function parentDomainOf(hostname: string): string | null {
  const parts = hostname.toLowerCase().split('.').filter(Boolean)
  if (parts.length < 4) return null
  return parts.slice(1).join('.')
}

export function alignSameParentDomainUrl(rawUrl: unknown, currentOrigin: string): string | undefined {
  if (typeof rawUrl !== 'string' || !rawUrl || !currentOrigin.startsWith('https://')) {
    return typeof rawUrl === 'string' ? rawUrl : undefined
  }
  try {
    const current = new URL(currentOrigin)
    const parsed = new URL(rawUrl, currentOrigin)
    if (parsed.protocol !== 'https:' || current.protocol !== 'https:') {
      return rawUrl
    }
    if (parsed.origin === current.origin) {
      return rawUrl
    }
    const currentParent = parentDomainOf(current.hostname)
    const parsedParent = parentDomainOf(parsed.hostname)
    if (currentParent && currentParent === parsedParent) {
      return `${current.origin}${parsed.pathname}${parsed.search}${parsed.hash}`
    }
    return rawUrl
  } catch {
    return rawUrl
  }
}

export function runtimeChildBindings(fallback: string | undefined): string | undefined {
  const configured = window.__STELLAR_CONFIG__?.childBindings
  if (configured == null) return fallback
  if (typeof configured === 'object' && !Array.isArray(configured)) {
    const merged: Record<string, unknown> = { ...(configured as Record<string, unknown>) }
    const origin = typeof window !== 'undefined' && window.location?.origin?.startsWith('https://')
      ? window.location.origin
      : ''
    if (origin) {
      for (const [key, rawEntry] of Object.entries(merged)) {
        if (rawEntry && typeof rawEntry === 'object' && !Array.isArray(rawEntry)) {
          const entry = rawEntry as Record<string, unknown>
          merged[key] = {
            ...entry,
            ...(typeof entry.resource === 'string' ? { resource: alignSameParentDomainUrl(entry.resource, origin) } : {}),
            ...(typeof entry.url === 'string' ? { url: alignSameParentDomainUrl(entry.url, origin) } : {}),
            ...(typeof entry.standaloneUrl === 'string' ? { standaloneUrl: alignSameParentDomainUrl(entry.standaloneUrl, origin) } : {}),
            ...(typeof entry.summaryUrl === 'string' ? { summaryUrl: alignSameParentDomainUrl(entry.summaryUrl, origin) } : {}),
          }
        }
      }
      for (const app of ALL_PATH_WORKBENCHES) {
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
