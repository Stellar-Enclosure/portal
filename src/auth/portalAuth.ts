import { useSyncExternalStore } from 'react'
import type { PublicOAuthIdentity } from '@stellar-enclosure/stellar-enclosure-web-shared'
import type { PortalApplications } from './portalApplications'
import type {
  PortalProfile,
  SelfLoginLogPage,
  UpdatePortalProfile,
  UploadedAvatar,
} from './portalProfile'
import { getBrowserTimeZone } from '../utils/dateTime'

export const PORTAL_CALLBACK_ROUTE = '/auth/oidc/callback/:registrationId'

const LEGACY_TOKEN_STORAGE_KEY = 'stellar.tianquan.access_token'
const SESSION_HINT_STORAGE_KEY = 'stellar.tianquan.session_active'
const TENANT_STORAGE_KEY = 'stellar.tianquan.active_tenant'
const TIANQUAN_API_PREFIX = '/tianquan/api/v1/tianquan'
const CSRF_HEADER = 'X-Tianquan-Requested-By'
const CSRF_HEADER_VALUE = 'stellar-web'
const AUTH_BROADCAST_CHANNEL = 'stellar.tianquan.auth'
const REFRESH_LEAD_MS = 60_000
const MIN_FRESH_WINDOW_MS = 30_000

export interface StellarTianquanAuthBridge {
  readonly getAccessToken: () => string | null
  readonly ensureFreshAccessToken: (signal?: AbortSignal) => Promise<string | null>
  readonly getTenantCode: () => string
}

declare global {
  interface Window {
    __STELLAR_TIANQUAN_AUTH__?: StellarTianquanAuthBridge
  }
}

export interface SubscribedAppCatalogEntry {
  readonly appCode: string
  readonly appName: string
  readonly bizCode: string
  readonly defaultPath: string
}

export interface WorkspacePageItem {
  readonly pageCode: string
  readonly title: string
  readonly groupLabel: string
  readonly route: string
  readonly pageUrl: string
}

export interface WorkspaceAppCatalog {
  readonly appCode: string
  readonly appName: string
  readonly bizCode: string
  readonly defaultPath: string
  readonly pages: readonly WorkspacePageItem[]
}

export interface WorkspaceFavoriteItem {
  readonly appCode: string
  readonly appName?: string
  readonly pageCode: string
  readonly pageUrl: string
  readonly pageTitle: string
  readonly groupLabel: string
  readonly createdAt?: string
}

export interface WorkspaceRecentItem {
  readonly appCode: string
  readonly appName?: string
  readonly pageCode: string
  readonly pageUrl: string
  readonly pageTitle: string
  readonly groupLabel: string
  readonly visitCount: number
  readonly lastVisitedAt?: string
}

export interface PortalWorkspaceData {
  readonly apps: readonly WorkspaceAppCatalog[]
  readonly favorites: readonly WorkspaceFavoriteItem[]
  readonly recents: readonly WorkspaceRecentItem[]
}

export interface PortalAnnouncementItem {
  readonly id: number
  readonly tenantId: number
  readonly title: string
  readonly category: string
  readonly priority: string
  readonly pinned: boolean
  readonly summary: string
  readonly content: string
  readonly status: string
  readonly publisherName: string
  readonly publishTime?: string | null
  readonly expireTime?: string | null
}

export interface PortalAnnouncementsFeed {
  readonly items: readonly PortalAnnouncementItem[]
  readonly total: number
  readonly canManage: boolean
}

export interface DashboardOverview {
  readonly orgCount: number
  readonly deptCount: number
  readonly positionCount: number
  readonly staffCount: number
  readonly userCount: number
  readonly roleCount: number
  readonly activeSessionCount: number
  readonly subscribedAppCount: number
  readonly todayOpLogCount: number
  readonly opLogTrend: readonly { readonly date: string; readonly count: number }[]
  readonly orgStaffStats: readonly { readonly name: string; readonly count: number }[]
  readonly subscribedAppCatalog: readonly SubscribedAppCatalogEntry[]
}

export interface TianquanMeView {
  readonly tenantId: number
  readonly tenantCode: string
  readonly superAdmin: boolean
  readonly userId?: number
  readonly staffId?: number
  readonly username: string
  readonly displayName?: string
  readonly realName: string
  readonly lastLoginAt?: string | null
  readonly subscribedApps: readonly string[]
  readonly subscribedAppCatalog?: readonly SubscribedAppCatalogEntry[]
  readonly roleCodes: readonly string[]
  readonly roleNames: readonly string[]
  readonly pageCodes: readonly string[]
  readonly actionCodes: readonly string[]
}

export interface PortalSession {
  readonly identity?: PublicOAuthIdentity
  readonly sessionKey?: string
  readonly tenants: readonly string[]
  readonly tenantId?: string
  readonly epoch: number
  readonly pending: boolean
  readonly loggingOut?: boolean
  readonly error?: 'LOGIN_FAILED' | 'CALLBACK_FAILED' | 'LOGOUT_FAILED'
  readonly errorCode?: string
  readonly me?: TianquanMeView
}

export interface ResolvedTenant {
  readonly id: number
  readonly code: string
  readonly name: string
  readonly subdomain: string
  readonly domain: string
  readonly status: string
  readonly baseDomain?: string
}

export interface LoginCredentials {
  readonly tenantCode?: string
  readonly username: string
  readonly password: string
}

interface ApiEnvelope<T> {
  readonly success: boolean
  readonly code: number
  readonly message?: string
  readonly data: T
}

interface RefreshResponseData {
  readonly accessToken: string
  readonly expiresIn?: number
  readonly tenantCode?: string
}

type AuthBroadcastMessage =
  | {
      readonly type: 'TOKEN_REFRESHED'
      readonly accessToken: string
      readonly expiresAtMs: number | null
      readonly tenantCode: string
    }
  | {
      readonly type: 'LOGGED_OUT'
    }

export { hasPortalPagePermission, hasPortalActionPermission } from './portalPermissions'

export function detectDefaultTenantCode(hostname?: string): string {
  const host = (hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '')).toLowerCase()
  const match = /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\./.exec(host)
  if (match && host !== 'localhost' && !/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return match[1]
  }
  try {
    const saved = typeof window !== 'undefined' ? window.localStorage?.getItem(TENANT_STORAGE_KEY) : null
    if (saved) return saved
  } catch {
    // ignore storage restrictions
  }
  return 'control'
}

function safeGetStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function'
      ? window.localStorage.getItem(key)
      : null
  } catch {
    return null
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
      window.localStorage.setItem(key, value)
    }
  } catch {
    // ignore storage restrictions
  }
}

function safeRemoveStorage(key: string): void {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.removeItem === 'function') {
      window.localStorage.removeItem(key)
    }
  } catch {
    // ignore storage restrictions
  }
}

export function parseJwtExpMs(token: string | null | undefined): number | null {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const json = JSON.parse(atob(padded)) as { exp?: unknown }
    return typeof json.exp === 'number' && Number.isFinite(json.exp) ? json.exp * 1000 : null
  } catch {
    return null
  }
}

function buildIdentity(me: TianquanMeView, origin: string, expiresAtMs: number | null): PublicOAuthIdentity {
  return {
    issuer: `${origin}/tianquan`,
    resource: `${origin}/portal/api`,
    subject: String(me.userId ?? me.username),
    tenantId: me.tenantCode,
    clientId: 'stellar-portal-unified',
    username: me.username,
    displayName: me.displayName || me.realName || me.username,
    accessExpiresAt: expiresAtMs ?? Date.now() + 15 * 60 * 1000,
  }
}

export function createPortalAuth(
  configText?: string,
  origin = typeof window !== 'undefined' ? window.location.origin : 'https://localhost',
  basePath = '/',
  options: { fetch?: typeof fetch } = {},
) {
  void configText
  void basePath
  const baseFetch: typeof fetch = options.fetch ?? ((...args) => globalThis.fetch(...args))
  const subscribers = new Set<() => void>()

  // Migrate and immediately scrub any legacy localStorage access token; never store JWTs in localStorage.
  const migratedLegacyToken = safeGetStorage(LEGACY_TOKEN_STORAGE_KEY)
  if (migratedLegacyToken) {
    safeRemoveStorage(LEGACY_TOKEN_STORAGE_KEY)
    safeSetStorage(SESSION_HINT_STORAGE_KEY, '1')
  }

  let accessToken: string | null = migratedLegacyToken
  let accessExpiresAtMs: number | null = parseJwtExpMs(migratedLegacyToken)
  let activeTenantCode: string = safeGetStorage(TENANT_STORAGE_KEY) || detectDefaultTenantCode()
  let latestMe: TianquanMeView | undefined
  let loggingOut = false
  let refreshInFlight: Promise<string | null> | null = null
  let refreshTimer: ReturnType<typeof setTimeout> | undefined

  const broadcast: BroadcastChannel | null =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(AUTH_BROADCAST_CHANNEL) : null

  const hasSessionBootstrapCandidate = Boolean(accessToken) || safeGetStorage(SESSION_HINT_STORAGE_KEY) === '1'

  let snapshot: PortalSession = {
    tenants: [activeTenantCode],
    tenantId: activeTenantCode,
    epoch: 0,
    pending: hasSessionBootstrapCandidate,
  }

  const clearRefreshTimer = () => {
    if (refreshTimer !== undefined) {
      clearTimeout(refreshTimer)
      refreshTimer = undefined
    }
  }

  const scheduleProactiveRefresh = () => {
    clearRefreshTimer()
    if (!accessToken || !accessExpiresAtMs) return
    const delayMs = Math.max(15_000, accessExpiresAtMs - Date.now() - REFRESH_LEAD_MS)
    refreshTimer = setTimeout(() => {
      void refreshAccessToken()
    }, delayMs)
  }

  const applyAccessToken = (token: string, expiresInSec?: number, tenantCode?: string, broadcastSync = true) => {
    accessToken = token
    const parsedExp = parseJwtExpMs(token)
    accessExpiresAtMs =
      parsedExp ?? (typeof expiresInSec === 'number' && expiresInSec > 0 ? Date.now() + expiresInSec * 1000 : null)
    if (tenantCode) {
      activeTenantCode = tenantCode
      safeSetStorage(TENANT_STORAGE_KEY, tenantCode)
    }
    safeRemoveStorage(LEGACY_TOKEN_STORAGE_KEY)
    safeSetStorage(SESSION_HINT_STORAGE_KEY, '1')
    scheduleProactiveRefresh()
    if (broadcastSync && broadcast) {
      try {
        const msg: AuthBroadcastMessage = {
          type: 'TOKEN_REFRESHED',
          accessToken: token,
          expiresAtMs: accessExpiresAtMs,
          tenantCode: activeTenantCode,
        }
        broadcast.postMessage(msg)
      } catch {
        // ignore BroadcastChannel errors
      }
    }
  }

  const notify = () => {
    subscribers.forEach((listener) => listener())
  }

  const publish = (
    me: TianquanMeView | undefined,
    pending: boolean,
    error?: PortalSession['error'],
    errorCode?: string,
  ) => {
    latestMe = me
    const identity = me ? buildIdentity(me, origin, accessExpiresAtMs) : undefined
    const sessionKey = identity ? `${identity.issuer}|${identity.subject}|${identity.tenantId}` : undefined
    const epoch = sessionKey === snapshot.sessionKey ? snapshot.epoch : snapshot.epoch + 1
    const tenantId = me?.tenantCode ?? activeTenantCode
    const tenants = Object.freeze([tenantId])
    snapshot = {
      identity,
      sessionKey,
      tenants,
      tenantId,
      epoch,
      pending,
      loggingOut,
      error,
      errorCode,
      me,
    }
    notify()
  }

  const clearSession = (error?: PortalSession['error'], errorCode?: string, broadcastLogout = false) => {
    clearRefreshTimer()
    accessToken = null
    accessExpiresAtMs = null
    safeRemoveStorage(LEGACY_TOKEN_STORAGE_KEY)
    safeRemoveStorage(SESSION_HINT_STORAGE_KEY)
    safeRemoveStorage(TENANT_STORAGE_KEY)
    activeTenantCode = detectDefaultTenantCode()
    loggingOut = false
    if (broadcastLogout && broadcast) {
      try {
        broadcast.postMessage({ type: 'LOGGED_OUT' } satisfies AuthBroadcastMessage)
      } catch {
        // ignore BroadcastChannel errors
      }
    }
    publish(undefined, false, error, errorCode)
  }

  if (broadcast) {
    broadcast.onmessage = (event: MessageEvent<AuthBroadcastMessage>) => {
      const data = event.data
      if (!data || typeof data !== 'object') return
      if (data.type === 'TOKEN_REFRESHED' && data.accessToken) {
        accessToken = data.accessToken
        accessExpiresAtMs = data.expiresAtMs ?? parseJwtExpMs(data.accessToken)
        if (data.tenantCode) {
          activeTenantCode = data.tenantCode
        }
        safeRemoveStorage(LEGACY_TOKEN_STORAGE_KEY)
        safeSetStorage(SESSION_HINT_STORAGE_KEY, '1')
        scheduleProactiveRefresh()
      } else if (data.type === 'LOGGED_OUT') {
        clearSession(undefined, undefined, false)
      }
    }
  }

  const doRefreshRequest = async (signal?: AbortSignal, rejectedToken?: string | null): Promise<string | null> => {
    // Re-check in case another tab broadcasted a different fresh token while waiting on Web Lock.
    if (
      accessToken &&
      accessToken !== rejectedToken &&
      accessExpiresAtMs &&
      accessExpiresAtMs - Date.now() > MIN_FRESH_WINDOW_MS
    ) {
      return accessToken
    }
    const headers: Record<string, string> = {
      Accept: 'application/json',
      [CSRF_HEADER]: CSRF_HEADER_VALUE,
    }
    if (activeTenantCode) {
      headers['X-Tenant-Code'] = activeTenantCode
    }
    try {
      const resp = await baseFetch(`${TIANQUAN_API_PREFIX}/auth/refresh`, {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        signal,
      })
      if (!resp.ok) {
        if (resp.status === 401 || resp.status === 403) {
          clearSession()
        }
        return null
      }
      const text = await resp.text()
      if (!text) return null
      const parsed = JSON.parse(text) as ApiEnvelope<RefreshResponseData>
      if (!parsed.success || !parsed.data?.accessToken) {
        clearSession()
        return null
      }
      applyAccessToken(parsed.data.accessToken, parsed.data.expiresIn, parsed.data.tenantCode, true)
      return parsed.data.accessToken
    } catch {
      return null
    }
  }

  const refreshAccessToken = (signal?: AbortSignal, rejectedToken?: string | null): Promise<string | null> => {
    if (refreshInFlight) {
      return refreshInFlight
    }
    const previousToken = rejectedToken !== undefined ? rejectedToken : accessToken
    const run = async (): Promise<string | null> => {
      if (typeof navigator !== 'undefined' && navigator.locks?.request) {
        return navigator.locks.request('stellar.tianquan.refresh', () => doRefreshRequest(signal, previousToken))
      }
      return doRefreshRequest(signal, previousToken)
    }
    const p = run().finally(() => {
      if (refreshInFlight === p) {
        refreshInFlight = null
      }
    })
    refreshInFlight = p
    return p
  }

  const ensureFreshAccessToken = async (signal?: AbortSignal): Promise<string | null> => {
    if (accessToken) {
      if (!accessExpiresAtMs || accessExpiresAtMs - Date.now() > MIN_FRESH_WINDOW_MS) {
        return accessToken
      }
    } else if (safeGetStorage(SESSION_HINT_STORAGE_KEY) !== '1') {
      return null
    }
    return refreshAccessToken(signal)
  }

  const apiCall = async <T>(
    path: string,
    init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
    overrideToken?: string | null,
    overrideTenant?: string,
    allowRefreshRetry = true,
  ): Promise<T> => {
    const isAuthCookieEndpoint =
      path === '/auth/login' || path === '/auth/refresh' || path === '/auth/logout'
    const isPublicEndpoint = path === '/auth/login' || path.startsWith('/auth/resolve-tenant')

    let token = overrideToken !== undefined ? overrideToken : accessToken
    if (overrideToken === undefined && !isPublicEndpoint && !isAuthCookieEndpoint) {
      if (!token && safeGetStorage(SESSION_HINT_STORAGE_KEY) === '1') {
        token = await ensureFreshAccessToken(init.signal)
      } else if (token && accessExpiresAtMs && accessExpiresAtMs - Date.now() <= MIN_FRESH_WINDOW_MS) {
        token = (await ensureFreshAccessToken(init.signal)) ?? token
      }
    }

    const tenant = overrideTenant !== undefined ? overrideTenant : activeTenantCode
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (token) headers.Authorization = `Bearer ${token}`
    if (tenant) headers['X-Tenant-Code'] = tenant
    if (path === '/auth/refresh' || path === '/auth/logout') {
      headers[CSRF_HEADER] = CSRF_HEADER_VALUE
    }
    if (init.body !== undefined) headers['Content-Type'] = 'application/json'

    const resp = await baseFetch(`${TIANQUAN_API_PREFIX}${path}`, {
      method: init.method ?? 'GET',
      credentials: isAuthCookieEndpoint ? 'same-origin' : undefined,
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init.signal,
    })

    if (resp.status === 401 && !isPublicEndpoint && path !== '/auth/logout') {
      if (allowRefreshRetry && overrideToken === undefined) {
        const refreshed = await refreshAccessToken(init.signal, token)
        if (refreshed) {
          return apiCall<T>(path, init, refreshed, overrideTenant, false)
        }
      }
      clearSession()
      throw new Error('登录会话已失效，请重新登录')
    }

    const text = await resp.text()
    let parsed: ApiEnvelope<T> | null = null
    if (text) {
      try {
        parsed = JSON.parse(text) as ApiEnvelope<T>
      } catch {
        throw new Error(`身份服务返回异常响应 (${resp.status})`)
      }
    }
    if (!resp.ok || (parsed && parsed.success === false)) {
      throw new Error(parsed?.message || `请求失败 (${resp.status})`)
    }
    return parsed ? parsed.data : (undefined as T)
  }

  const restoreSession = async (signal?: AbortSignal): Promise<TianquanMeView | undefined> => {
    try {
      const token = await ensureFreshAccessToken(signal)
      if (!token) {
        clearSession()
        return undefined
      }
      const me = await apiCall<TianquanMeView>('/me/permissions', { signal }, token, activeTenantCode)
      activeTenantCode = me.tenantCode
      safeSetStorage(TENANT_STORAGE_KEY, me.tenantCode)
      publish(me, false)
      return me
    } catch {
      clearSession()
      return undefined
    }
  }

  if (hasSessionBootstrapCandidate) {
    void restoreSession()
  }

  return {
    subscribe: (listener: () => void) => {
      subscribers.add(listener)
      return () => {
        subscribers.delete(listener)
      }
    },
    getSnapshot: (): PortalSession => snapshot,
    getAccessToken: (): string | null => accessToken,
    ensureFreshAccessToken,
    resolveCurrentTenant: async (hostname?: string, signal?: AbortSignal): Promise<ResolvedTenant> => {
      const host = (hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '')).trim()
      const qs = host ? `?host=${encodeURIComponent(host)}` : ''
      const resolved = await apiCall<ResolvedTenant>(`/auth/resolve-tenant${qs}`, { signal }, null, '')
      if (resolved?.code) {
        activeTenantCode = resolved.code
      }
      return resolved
    },
    loginWithCredentials: async (credentials: LoginCredentials): Promise<TianquanMeView> => {
      const effTenant = credentials.tenantCode?.trim() || undefined
      const res = await apiCall<{ accessToken: string; expiresIn?: number; tenantCode: string; me: TianquanMeView }>(
        '/auth/login',
        {
          method: 'POST',
          body: {
            ...(effTenant ? { tenantCode: effTenant } : {}),
            username: credentials.username,
            password: credentials.password,
            channel: 'BROWSER',
            platform:
              typeof navigator !== 'undefined' && navigator.userAgent
                ? navigator.userAgent.slice(0, 64)
                : 'Portal Browser',
          },
        },
        null,
        effTenant ?? '',
      )
      loggingOut = false
      applyAccessToken(res.accessToken, res.expiresIn, res.tenantCode, true)
      publish(res.me, false)
      return res.me
    },
    loadDashboardOverview: async (signal?: AbortSignal): Promise<DashboardOverview> => {
      const tz = getBrowserTimeZone()
      return apiCall<DashboardOverview>(`/dashboard/overview?tz=${encodeURIComponent(tz)}`, { signal })
    },
    loadWorkspace: async (signal?: AbortSignal): Promise<PortalWorkspaceData> => {
      return apiCall<PortalWorkspaceData>('/me/workspace', { signal })
    },
    addFavorite: async (item: {
      pageUrl: string
      appCode: string
      pageCode?: string
      pageTitle: string
      groupLabel?: string
    }): Promise<readonly WorkspaceFavoriteItem[]> => {
      return apiCall<readonly WorkspaceFavoriteItem[]>('/me/favorites', {
        method: 'POST',
        body: item,
      })
    },
    removeFavorite: async (pageUrl: string): Promise<readonly WorkspaceFavoriteItem[]> => {
      return apiCall<readonly WorkspaceFavoriteItem[]>(
        `/me/favorites?pageUrl=${encodeURIComponent(pageUrl)}`,
        { method: 'DELETE' },
      )
    },
    recordRecent: async (item: {
      pageUrl: string
      appCode: string
      pageCode?: string
      pageTitle: string
      groupLabel?: string
    }): Promise<readonly WorkspaceRecentItem[]> => {
      return apiCall<readonly WorkspaceRecentItem[]>('/me/recents', {
        method: 'POST',
        body: item,
      })
    },
    loadPortalAnnouncements: async (limit = 6, signal?: AbortSignal): Promise<PortalAnnouncementsFeed> => {
      return apiCall<PortalAnnouncementsFeed>(`/portal/announcements?limit=${limit}`, { signal })
    },
    autoLogin: async (returnTo?: string, tenantId?: string) => {
      void returnTo
      void tenantId
      if ((accessToken || safeGetStorage(SESSION_HINT_STORAGE_KEY) === '1') && !latestMe) {
        await restoreSession()
      }
    },
    login: async (returnTo?: string, tenantId?: string) => {
      void returnTo
      void tenantId
      clearSession()
    },
    completeRedirect: async (url?: string): Promise<string> => {
      void url
      return '/'
    },
    loadApplications: async (signal?: AbortSignal): Promise<PortalApplications> => {
      const token = await ensureFreshAccessToken(signal)
      if (!token || !snapshot.identity) {
        throw new Error('PORTAL_AUTHORIZATION_REQUIRED')
      }
      const me = await apiCall<TianquanMeView>('/me/permissions', { signal })
      publish(me, false)
      return {
        tenantId: me.tenantCode,
        subject: String(me.userId ?? me.username),
        applications: (me.subscribedApps || []).map((code) => ({ applicationCode: code })),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      }
    },
    loadProfile: async (signal?: AbortSignal): Promise<PortalProfile> => {
      return apiCall<PortalProfile>('/me/profile', { signal })
    },
    updateProfile: async (profile: UpdatePortalProfile): Promise<PortalProfile> => {
      const updated = await apiCall<PortalProfile>('/me/profile', { method: 'PUT', body: profile })
      if (latestMe && updated.displayName) {
        publish({ ...latestMe, realName: updated.displayName }, false)
      }
      return updated
    },
    loadMyLoginLogs: async (
      params: { result?: string; keyword?: string; pageNo?: number; pageSize?: number },
      signal?: AbortSignal,
    ): Promise<SelfLoginLogPage> => {
      const qs = new URLSearchParams()
      if (params.result) qs.set('result', params.result)
      if (params.keyword) qs.set('keyword', params.keyword)
      if (params.pageNo) qs.set('pageNo', String(params.pageNo))
      if (params.pageSize) qs.set('pageSize', String(params.pageSize))
      const suffix = qs.toString() ? `?${qs.toString()}` : ''
      return apiCall<SelfLoginLogPage>(`/me/login-logs/page${suffix}`, { signal })
    },
    uploadFile: async (
      file: File,
      category = 'attachments',
      signal?: AbortSignal,
    ): Promise<UploadedAvatar> => {
      const token = await ensureFreshAccessToken(signal)
      const formData = new FormData()
      formData.append('file', file)
      formData.append('category', category)
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (token) headers.Authorization = `Bearer ${token}`
      if (activeTenantCode) headers['X-Tenant-Code'] = activeTenantCode
      const resp = await baseFetch(`${TIANQUAN_API_PREFIX}/files/upload`, {
        method: 'POST',
        headers,
        body: formData,
        signal,
      })
      const text = await resp.text()
      const parsed = text ? (JSON.parse(text) as ApiEnvelope<{ objectKey?: string; fileName?: string; contentType?: string; size?: number }>) : null
      if (!resp.ok || !parsed || parsed.success === false || !parsed.data?.objectKey) {
        throw new Error(parsed?.message || `上传失败 (${resp.status})`)
      }
      const key = parsed.data.objectKey
      return {
        fileId: key,
        url: `${TIANQUAN_API_PREFIX}/files/download?key=${encodeURIComponent(key)}`,
        fileName: parsed.data.fileName || file.name,
        contentType: parsed.data.contentType || file.type,
        size: parsed.data.size ?? file.size,
      }
    },
    uploadAvatar: async (file: File, signal?: AbortSignal): Promise<UploadedAvatar> => {
      const token = await ensureFreshAccessToken(signal)
      const formData = new FormData()
      formData.append('file', file)
      formData.append('category', 'avatars')
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (token) headers.Authorization = `Bearer ${token}`
      if (activeTenantCode) headers['X-Tenant-Code'] = activeTenantCode
      const resp = await baseFetch(`${TIANQUAN_API_PREFIX}/files/upload`, {
        method: 'POST',
        headers,
        body: formData,
        signal,
      })
      const text = await resp.text()
      const parsed = text ? (JSON.parse(text) as ApiEnvelope<{ objectKey?: string; fileName?: string; contentType?: string; size?: number }>) : null
      if (!resp.ok || !parsed || parsed.success === false || !parsed.data?.objectKey) {
        throw new Error(parsed?.message || `上传头像失败 (${resp.status})`)
      }
      const key = parsed.data.objectKey
      return {
        fileId: key,
        url: `${TIANQUAN_API_PREFIX}/files/download?key=${encodeURIComponent(key)}`,
        fileName: parsed.data.fileName || file.name,
        contentType: parsed.data.contentType || file.type,
        size: parsed.data.size ?? file.size,
      }
    },
    loadAvatar: async (url?: string, signal?: AbortSignal): Promise<Blob> => {
      if (!url) return new Blob()
      if (url.startsWith(`${TIANQUAN_API_PREFIX}/files/download`)) {
        const token = await ensureFreshAccessToken(signal)
        const headers: Record<string, string> = {}
        if (token) headers.Authorization = `Bearer ${token}`
        if (activeTenantCode) headers['X-Tenant-Code'] = activeTenantCode
        const resp = await baseFetch(url, { headers, signal })
        if (!resp.ok) throw new Error('头像加载失败')
        return resp.blob()
      }
      return new Blob()
    },
    logout: async () => {
      if (loggingOut) return
      loggingOut = true
      publish(latestMe, true)
      try {
        await apiCall('/auth/logout', { method: 'POST' }, accessToken, activeTenantCode, false)
      } catch {
        // ignore network error on logout
      } finally {
        clearSession(undefined, undefined, true)
      }
    },
  }
}

export const portalAuth = createPortalAuth(
  undefined,
  typeof window !== 'undefined' ? window.location.origin : 'https://localhost',
  import.meta.env.BASE_URL,
)

if (typeof window !== 'undefined') {
  const bridge: StellarTianquanAuthBridge = Object.freeze({
    getAccessToken: () => portalAuth.getAccessToken(),
    ensureFreshAccessToken: (signal?: AbortSignal) => portalAuth.ensureFreshAccessToken(signal),
    getTenantCode: () => portalAuth.getSnapshot().tenantId ?? '',
  })
  Object.defineProperty(window, '__STELLAR_TIANQUAN_AUTH__', {
    value: bridge,
    configurable: true,
    enumerable: false,
    writable: false,
  })
}

export const usePortalSession = () => useSyncExternalStore(portalAuth.subscribe, portalAuth.getSnapshot)
