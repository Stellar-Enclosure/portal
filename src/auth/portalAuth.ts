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

const TOKEN_STORAGE_KEY = 'stellar.tianquan.access_token'
const TENANT_STORAGE_KEY = 'stellar.tianquan.active_tenant'
const TIANQUAN_API_PREFIX = '/tianquan/api/v1/tianquan'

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

function buildIdentity(me: TianquanMeView, origin: string): PublicOAuthIdentity {
  return {
    issuer: `${origin}/tianquan`,
    resource: `${origin}/portal/api`,
    subject: String(me.userId ?? me.username),
    tenantId: me.tenantCode,
    clientId: 'stellar-portal-unified',
    username: me.username,
    displayName: me.displayName || me.realName || me.username,
    accessExpiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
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
  let accessToken: string | null = safeGetStorage(TOKEN_STORAGE_KEY)
  let activeTenantCode: string = safeGetStorage(TENANT_STORAGE_KEY) || detectDefaultTenantCode()
  let latestMe: TianquanMeView | undefined
  let loggingOut = false

  let snapshot: PortalSession = {
    tenants: [activeTenantCode],
    tenantId: activeTenantCode,
    epoch: 0,
    pending: Boolean(accessToken),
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
    const identity = me ? buildIdentity(me, origin) : undefined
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

  const clearSession = (error?: PortalSession['error'], errorCode?: string) => {
    accessToken = null
    safeRemoveStorage(TOKEN_STORAGE_KEY)
    safeRemoveStorage(TENANT_STORAGE_KEY)
    activeTenantCode = detectDefaultTenantCode()
    loggingOut = false
    publish(undefined, false, error, errorCode)
  }

  const apiCall = async <T>(
    path: string,
    init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
    overrideToken?: string | null,
    overrideTenant?: string,
  ): Promise<T> => {
    const token = overrideToken !== undefined ? overrideToken : accessToken
    const tenant = overrideTenant !== undefined ? overrideTenant : activeTenantCode
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (token) headers.Authorization = `Bearer ${token}`
    if (tenant) headers['X-Tenant-Code'] = tenant
    if (init.body !== undefined) headers['Content-Type'] = 'application/json'

    const resp = await baseFetch(`${TIANQUAN_API_PREFIX}${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init.signal,
    })

    if (resp.status === 401 && path !== '/auth/login') {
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
    if (!accessToken) {
      publish(undefined, false)
      return undefined
    }
    try {
      const me = await apiCall<TianquanMeView>('/me/permissions', { signal }, accessToken, activeTenantCode)
      activeTenantCode = me.tenantCode
      safeSetStorage(TENANT_STORAGE_KEY, me.tenantCode)
      publish(me, false)
      return me
    } catch {
      clearSession()
      return undefined
    }
  }

  if (accessToken) {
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
      const res = await apiCall<{ accessToken: string; tenantCode: string; me: TianquanMeView }>(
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
      accessToken = res.accessToken
      activeTenantCode = res.tenantCode
      safeSetStorage(TOKEN_STORAGE_KEY, res.accessToken)
      safeSetStorage(TENANT_STORAGE_KEY, res.tenantCode)
      loggingOut = false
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
      if (accessToken && !latestMe) {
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
      if (!accessToken || !snapshot.identity) {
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
      const formData = new FormData()
      formData.append('file', file)
      formData.append('category', category)
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`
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
      const formData = new FormData()
      formData.append('file', file)
      formData.append('category', 'avatars')
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`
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
        const headers: Record<string, string> = {}
        if (accessToken) headers.Authorization = `Bearer ${accessToken}`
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
        if (accessToken) {
          await apiCall('/auth/logout', { method: 'POST' }, accessToken, activeTenantCode)
        }
      } catch {
        // ignore network error on logout
      } finally {
        clearSession()
      }
    },
  }
}

export const portalAuth = createPortalAuth(
  undefined,
  typeof window !== 'undefined' ? window.location.origin : 'https://localhost',
  import.meta.env.BASE_URL,
)

export const usePortalSession = () => useSyncExternalStore(portalAuth.subscribe, portalAuth.getSnapshot)
