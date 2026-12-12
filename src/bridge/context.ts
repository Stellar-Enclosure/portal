import type { WorkbenchHost } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { isPlatformKey, type ChildContractVersion, type PlatformKey } from '../manifest/types'

export type SafeValue =
  | string
  | number
  | boolean
  | null
  | SafeValue[]
  | { readonly [key: string]: SafeValue }

export interface ChildResourceContext {
  readonly issuer: string
  readonly tenantId: string
  readonly resource: string
  readonly subject?: string
}

export interface ChildContext {
  readonly platformKey: PlatformKey
  readonly routeIntent?: string
  readonly scopeDisplay?: string
  readonly capabilitySummary?: { readonly [key: string]: SafeValue }
  readonly hostVersion?: string
  readonly resourceContext?: ChildResourceContext
}

export interface WorkbenchMountProps extends ChildContext {
  readonly embedded: true
  readonly workbenchHost?: WorkbenchHost
}

const sensitiveKey = /token|secret|cookie|authorization|password|raw.?body|header/i

const sanitizeValue = (value: unknown, key?: string): SafeValue | undefined => {
  if (key && sensitiveKey.test(key)) {
    return undefined
  }
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeValue(item))
      .filter((item): item is SafeValue => item !== undefined)
  }
  if (typeof value === 'object') {
    const sanitized: Record<string, SafeValue> = {}
    Object.entries(value).forEach(([entryKey, entryValue]) => {
      const safeValue = sanitizeValue(entryValue, entryKey)
      if (safeValue !== undefined) {
        sanitized[entryKey] = safeValue
      }
    })
    return sanitized
  }
  return undefined
}

const isCanonicalHttps = (value: unknown): value is string => {
  if (typeof value !== 'string' || !value.startsWith('https://') || value.length > 2048) return false
  try {
    const url = new URL(value)
    return !url.username && !url.password && !url.hash && !url.search && (url.href === value || url.origin === value)
  } catch { return false }
}

export const sanitizeChildContext = (source: Record<string, unknown>): ChildContext => {
  if (!isPlatformKey(source.platformKey)) {
    throw new Error('Invalid child xingyuan key')
  }

  const result: ChildContext = { platformKey: source.platformKey }
  const mutable = result as { -readonly [K in keyof ChildContext]?: ChildContext[K] }
  ;(['routeIntent', 'scopeDisplay', 'hostVersion'] as const).forEach((key) => {
    if (typeof source[key] === 'string') {
      mutable[key] = source[key]
    }
  })

  if (source.resourceContext && typeof source.resourceContext === 'object') {
    const {issuer, tenantId, resource, subject} = source.resourceContext as Record<string, unknown>
    if (isCanonicalHttps(issuer) && isCanonicalHttps(resource) && typeof tenantId === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(tenantId)) {
      mutable.resourceContext = {issuer, tenantId, resource,
        ...(typeof subject === 'string' && subject ? {subject} : {})}
    }
  }
  const capabilitySummary = sanitizeValue(source.capabilitySummary)
  if (capabilitySummary && typeof capabilitySummary === 'object' && !Array.isArray(capabilitySummary)) {
    mutable.capabilitySummary = capabilitySummary as { readonly [key: string]: SafeValue }
  }
  return result
}

export const buildChildProps = (source: Record<string, unknown>): ChildContext => sanitizeChildContext(source)

export const buildWorkbenchMountProps = (
  source: Record<string, unknown>,
  contractVersion: ChildContractVersion,
  workbenchHost?: WorkbenchHost,
): WorkbenchMountProps => {
  const safeContext = sanitizeChildContext(source)
  if (contractVersion === 'workbench-1' && workbenchHost) {
    return {
      ...safeContext,
      embedded: true,
      workbenchHost,
    }
  }
  return {
    ...safeContext,
    embedded: true,
  }
}

export const buildRouteEvent = (source: Record<string, unknown>): ChildContext => sanitizeChildContext(source)
