import {runtimeOAuthConfig} from '../runtimeConfig'
import {ApiError, createHttpClient, createPublicOAuthClient, PublicOAuthError, type PublicOAuthClientOptions, type PublicOAuthIdentity,
  type PublicOAuthRegistration} from '@stellar-enclosure/stellar-enclosure-web-shared'
import {useSyncExternalStore} from 'react'
import type {PortalApplications} from './portalApplications'
import {sanitizeReturnTo} from '../app/workbench/workbenchRoutes'
import type { PortalProfile, UpdatePortalProfile, UploadedAvatar } from './portalProfile'
import { portalAvatarPath } from './portalAvatarPath'

const callbackRoute = 'auth/oidc/callback/'
export const PORTAL_CALLBACK_ROUTE = '/' + callbackRoute + ':registrationId'
const AUTO_LOGIN_GUARD_PREFIX = 'stellar:portal:auto-login-guard:'
const AUTO_LOGIN_WINDOW_MS = 30_000
const POST_CALLBACK_GRACE_MS = 15_000

interface PortalAuthConfig {
  readonly registrations: readonly PublicOAuthRegistration[]
  readonly activeResource: string
}

export interface PortalSession {
  readonly identity?: PublicOAuthIdentity
  readonly sessionKey?: string
  readonly tenants: readonly string[]
  readonly tenantId?: string
  readonly epoch: number
  readonly pending: boolean
  readonly loggingOut?: boolean
  readonly error?: 'LOGIN_FAILED' | 'CALLBACK_FAILED' | 'LOGOUT_FAILED' | 'SESSION_REJECTED' | 'LOGIN_LOOP_DETECTED'
  readonly errorCode?: string
}

function guardKey(registration: PublicOAuthRegistration): string {
  return `${AUTO_LOGIN_GUARD_PREFIX}${registration.issuer}|${registration.clientId}`
}

function readAutoLoginAttempt(storage: Storage | undefined, registration: PublicOAuthRegistration): number | undefined {
  try {
    const raw = storage?.getItem(guardKey(registration))
    if (!raw) return undefined
    const ts = Number(raw)
    return Number.isFinite(ts) ? ts : undefined
  } catch {
    return undefined
  }
}

function writeAutoLoginAttempt(storage: Storage | undefined, registration: PublicOAuthRegistration, timestamp: number): void {
  try { storage?.setItem(guardKey(registration), String(timestamp)) } catch { /* ignore storage restrictions */ }
}

function clearAutoLoginAttempt(storage: Storage | undefined, registration: PublicOAuthRegistration | undefined): void {
  if (!registration) return
  try { storage?.removeItem(guardKey(registration)) } catch { /* ignore storage restrictions */ }
}

function readErrorStatusAndCode(error: unknown): { status?: number; code?: string } {
  if (!error || typeof error !== 'object') return {}
  const status = 'status' in error && typeof error.status === 'number' ? error.status : undefined
  const code = 'code' in error && typeof error.code === 'string' && error.code ? error.code : undefined
  return { status, code }
}

function loadConfig(text: string | undefined, origin: string, basePath: string): PortalAuthConfig | undefined {
  if (text === undefined || text === '') return undefined
  try {
    const config = JSON.parse(text) as PortalAuthConfig
    if (!Array.isArray(config.registrations) || !config.registrations.length || !config.registrations.some(r => r.id === config.activeResource)
      || new Set(config.registrations.map(r => r.tenantId)).size !== config.registrations.length
      || config.registrations.some(r => r.redirectUri !== new URL(basePath + callbackRoute + encodeURIComponent(r.id), origin).href)) {
      throw new Error()
    }
    return config
  } catch { throw new Error('PORTAL_OAUTH_CONFIG_INVALID') }
}

export function createPortalAuth(configText: string | undefined, origin: string, basePath: string,
  options: Omit<PublicOAuthClientOptions, 'registrations' | 'activeResource'> = {}) {
  const config = loadConfig(configText, origin, basePath)
  let loggingOut = false
  const client = config ? createPublicOAuthClient({ ...options,
    navigate: options.navigate ?? (url => {
      if (loggingOut) window.location.replace(url)
      else window.location.assign(url)
    }),
    registrations: config.registrations, activeResource: config.activeResource }) : undefined
  const registrations = config?.registrations ?? []
  const tenants = Object.freeze(registrations.map(r => r.tenantId))
  let selected = registrations.find(r => r.id === config?.activeResource)
  let generation = 0
  let reauthenticate = false
  let lastCallbackAt = 0
  const now = options.now ?? (() => Date.now())
  const guardStorage = options.storage ?? (typeof window !== 'undefined' ? window.sessionStorage : undefined)
  let snapshot: PortalSession = { tenants, tenantId: selected?.tenantId, epoch: 0, pending: false }
  const subscribers = new Set<() => void>()
  let completion: { url: string; result: Promise<string> } | undefined
  const publish = (pending: boolean, error?: PortalSession['error'], errorCode?: string) => {
    const identity = selected ? client?.identity(selected.id) : undefined
    const sessionKey = identity ? `${identity.issuer}|${identity.subject}|${identity.tenantId}` : undefined
    const epoch = sessionKey === snapshot.sessionKey ? snapshot.epoch : snapshot.epoch + 1
    snapshot = { identity, sessionKey, tenants, tenantId: selected?.tenantId, epoch, pending, loggingOut, error, errorCode }
    subscribers.forEach(listener => listener())
  }
  for (const registration of registrations) {
    client?.authority(registration.id).context.subscribe(() => {
      const nextIdentity = selected ? client?.identity(selected.id) : undefined
      if (!nextIdentity && !loggingOut && !snapshot.error && lastCallbackAt > 0 && now() - lastCallbackAt <= POST_CALLBACK_GRACE_MS) {
        publish(false, 'SESSION_REJECTED')
        return
      }
      publish(snapshot.pending, snapshot.error, snapshot.errorCode)
    })
  }

  const baseFetch: typeof fetch = options.fetch ?? ((...args) => globalThis.fetch(...args))
  const recoverUnauthorized = async (registrationId: string, signal?: AbortSignal): Promise<boolean> => {
    const expectedSubject = snapshot.identity?.subject ?? client?.identity(registrationId)?.subject
    if (!client || !expectedSubject) return false
    try {
      await client.authorizeSilently(registrationId, signal, expectedSubject)
      return true
    } catch (error) {
      if (error instanceof PublicOAuthError && error.code === 'AUTHORITY_UNAVAILABLE') {
        throw new ApiError('授权服务暂不可用，请稍后重试', 503, 'AUTHORITY_UNAVAILABLE', { retryable: true })
      }
      return false
    }
  }
  const createRecoveringFetch = (registrationId: string): typeof fetch => async (input, init) => {
    const response = await baseFetch(input, init)
    if (response.status === 401 && client) {
      const recovered = await recoverUnauthorized(registrationId, init?.signal ?? undefined)
      init?.signal?.throwIfAborted()
      if (recovered) {
        void response.body?.cancel()
        const retryHeaders = new Headers(init?.headers)
        retryHeaders.set('Authorization', client.authority(registrationId).authorizationHeader())
        return baseFetch(input, { ...init, headers: retryHeaders })
      }
    }
    return response
  }

  const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
    if (!client || !selected || !snapshot.identity) throw new Error('请重新登录')
    const authority = client.authority(selected.id)
    const http = createHttpClient({ authority, baseUrl: authority.apiBaseUrl, fetch: createRecoveringFetch(selected.id) })
    const response = await http.request<T | { success: boolean; data: T; message?: string }>(path, init)
    if (response && typeof response === 'object' && 'success' in response) {
      if (!response.success) throw new Error(response.message ?? '请求失败')
      return response.data
    }
    return response as T
  }

  return {
    subscribe: (listener: () => void) => { subscribers.add(listener); return () => { subscribers.delete(listener) } },
    getSnapshot: (): PortalSession => snapshot,
    autoLogin: async (returnTo: string, tenantId = selected?.tenantId) => {
      if (snapshot.pending) return
      const registration = registrations.find(r => r.tenantId === tenantId)
      if (!client || !registration) {
        publish(false, 'LOGIN_FAILED')
        return
      }
      const currentNow = now()
      const previousAttempt = readAutoLoginAttempt(guardStorage, registration)
      if (previousAttempt !== undefined && currentNow - previousAttempt < AUTO_LOGIN_WINDOW_MS) {
        publish(false, 'LOGIN_LOOP_DETECTED')
        return
      }
      writeAutoLoginAttempt(guardStorage, registration, currentNow)
      const safeReturnTo = sanitizeReturnTo(returnTo)
      const attempt = ++generation
      completion = undefined
      selected = registration
      try {
        client.selectResource(registration.id)
        publish(true)
        await client.login(safeReturnTo, {reauthenticate})
      } catch {
        if (attempt === generation) publish(false, 'LOGIN_FAILED')
      }
    },
    login: async (returnTo: string, tenantId = selected?.tenantId) => {
      if (snapshot.pending) return
      const registration = registrations.find(r => r.tenantId === tenantId)
      if (!client || !registration) {
        publish(false, 'LOGIN_FAILED')
        return
      }
      clearAutoLoginAttempt(guardStorage, registration)
      lastCallbackAt = 0
      const safeReturnTo = sanitizeReturnTo(returnTo)
      const attempt = ++generation
      completion = undefined
      selected = registration
      try {
        client.selectResource(registration.id)
        publish(true)
        await client.login(safeReturnTo, {reauthenticate})
      } catch {
        if (attempt === generation) publish(false, 'LOGIN_FAILED')
      }
    },
    completeRedirect: (url: string): Promise<string> => {
      if (completion?.url === url) return completion.result
      const attempt = ++generation
      const result = (async () => {
        try {
          if (!client) throw new Error('PORTAL_OAUTH_CALLBACK_UNAVAILABLE')
          const {identity, returnTo} = await client.completeRedirect(url)
          if (attempt !== generation) throw new DOMException('Superseded authorization', 'AbortError')
          selected = registrations.find(r => r.tenantId === identity.tenantId && r.issuer === identity.issuer && r.clientId === identity.clientId)
          if (!selected) throw new Error('PORTAL_OAUTH_IDENTITY_INVALID')
          lastCallbackAt = now()
          client.enableSilentRenewal(selected.id)
          publish(false)
          return returnTo
        } catch (error) {
          if (attempt === generation) publish(false, 'CALLBACK_FAILED')
          throw error
        }
      })()
      completion = { url, result }
      const release = () => { if (completion?.result === result) completion = undefined }
      void result.then(release, release)
      return result
    },
    loadApplications: async (signal?: AbortSignal): Promise<PortalApplications> => {
      if (!client || !selected || !snapshot.identity) throw new Error('PORTAL_AUTHORIZATION_REQUIRED')
      try {
        const result = await client.bootstrap<PortalApplications>('/api/v1/portal/applications', selected.id, signal)
        clearAutoLoginAttempt(guardStorage, selected)
        return result
      } catch (error) {
        const { status, code } = readErrorStatusAndCode(error)
        if (status === 401) {
          publish(false, 'SESSION_REJECTED', code)
        }
        throw error
      }
    },
    loadProfile: (signal?: AbortSignal) => request<PortalProfile>('/api/v1/portal/profile', { signal }),
    updateProfile: (profile: UpdatePortalProfile) => request<PortalProfile>('/api/v1/portal/profile', {
      method: 'PATCH', body: JSON.stringify(profile),
    }),
    uploadAvatar: (file: File, signal?: AbortSignal) => {
      const body = new FormData()
      body.append('file', file)
      return request<UploadedAvatar>('/api/v1/portal/files/avatar', { method: 'POST', body, signal })
    },
    loadAvatar: (url: string, signal?: AbortSignal) => {
      if (!client || !selected) throw new Error('请重新登录')
      const authority = client.authority(selected.id)
      const path = portalAvatarPath(url, authority.apiBaseUrl)
      if (!path) throw new Error('头像地址无效')
      return createHttpClient({ authority, baseUrl: authority.apiBaseUrl, fetch: createRecoveringFetch(selected.id) })
        .requestBlob(path, { signal })
    },
    logout: async () => {
      if (loggingOut) return
      ++generation
      reauthenticate = true
      lastCallbackAt = 0
      clearAutoLoginAttempt(guardStorage, selected)
      completion = undefined
      loggingOut = true
      publish(true)
      try {
        if (!client) throw new Error('PORTAL_AUTHORIZATION_REQUIRED')
        await client.logoutPortal()
        await client.login('/', { reauthenticate: true })
      } catch {
        loggingOut = false
        publish(false, 'LOGOUT_FAILED')
      }
    },
  }
}

export const portalAuth = createPortalAuth(runtimeOAuthConfig(import.meta.env.VITE_PORTAL_OAUTH_CONFIG), window.location.origin,
  import.meta.env.BASE_URL, { replaceLocation: url => window.history.replaceState(window.history.state, '', url) })

export const usePortalSession = () => useSyncExternalStore(portalAuth.subscribe, portalAuth.getSnapshot)
