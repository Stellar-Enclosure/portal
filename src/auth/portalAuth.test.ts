import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPortalAuth, detectDefaultTenantCode } from './portalAuth'

describe('portalAuth unified Tianquan dual-JWT SSO integration', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('detects tenant code from hostname', () => {
    expect(detectDefaultTenantCode('control.stellar.k8s.internal.egon.top')).toBe('control')
    expect(detectDefaultTenantCode('test1.stellar.k8s.internal.egon.top')).toBe('test1')
    expect(detectDefaultTenantCode('acme.stellar.k8s.internal.egon.top')).toBe('acme')
  })

  it('resolves tenant strictly from URL host via /auth/resolve-tenant', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/auth/resolve-tenant')) {
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: {
              id: 2,
              code: 'test1',
              name: '测试企业一 (test1)',
              subdomain: 'test1',
              domain: 'test1.stellar.k8s.internal.egon.top',
              status: 'ACTIVE',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response('not found', { status: 404 })
    }) as unknown as typeof fetch

    const auth = createPortalAuth(undefined, 'https://test1.stellar.k8s.internal.egon.top', '/portal/', {
      fetch: fetchMock,
    })
    const resolved = await auth.resolveCurrentTenant('test1.stellar.k8s.internal.egon.top')
    expect(resolved.code).toBe('test1')
    expect(resolved.domain).toBe('test1.stellar.k8s.internal.egon.top')
  })

  it('keeps access JWT strictly in memory, never writes it to localStorage, and silently refreshes on 401', async () => {
    const mePayload = {
      tenantId: 1,
      tenantCode: 'control',
      superAdmin: true,
      userId: 1001,
      staffId: 2001,
      username: 'stellar-tester',
      realName: '星垣超管',
      subscribedApps: ['tianquan', 'tianshu', 'yuheng', 'tianxuan'],
      roleCodes: ['SYSTEM_SUPER_ADMIN'],
      roleNames: ['系统超级管理员'],
      pageCodes: [],
      actionCodes: [],
    }
    let meAttempts = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const headers = new Headers(init?.headers)
      if (url.endsWith('/auth/login')) {
        expect(init?.credentials).toBe('same-origin')
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: { accessToken: 'eyJ.jwt1.sig', expiresIn: 900, tenantCode: 'control', me: mePayload },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.endsWith('/auth/refresh')) {
        expect(init?.credentials).toBe('same-origin')
        expect(headers.get('X-Tianquan-Requested-By')).toBe('stellar-web')
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: { accessToken: 'eyJ.jwt2.sig', expiresIn: 900, tenantCode: 'control' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.endsWith('/me/permissions')) {
        meAttempts += 1
        if (meAttempts === 1) {
          return new Response(JSON.stringify({ success: false, code: 401, message: 'expired' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        expect(headers.get('Authorization')).toBe('Bearer eyJ.jwt2.sig')
        return new Response(JSON.stringify({ success: true, code: 200, data: mePayload }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.endsWith('/auth/logout')) {
        expect(init?.credentials).toBe('same-origin')
        expect(headers.get('X-Tianquan-Requested-By')).toBe('stellar-web')
        return new Response(JSON.stringify({ success: true, code: 200, data: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response('not found', { status: 404 })
    }) as unknown as typeof fetch

    const auth = createPortalAuth(undefined, 'https://control.stellar.k8s.internal.egon.top', '/portal/', {
      fetch: fetchMock,
    })
    window.localStorage.setItem('stellar.tianquan.access_token', 'stale-legacy-token')

    await auth.loginWithCredentials({ tenantCode: 'control', username: 'stellar-tester', password: 'secret' })
    const snap = auth.getSnapshot()
    expect(snap.identity?.username).toBe('stellar-tester')
    expect(snap.tenantId).toBe('control')
    expect(snap.tenants).toEqual(['control'])
    expect(auth.getAccessToken()).toBe('eyJ.jwt1.sig')
    // Access JWT MUST NEVER be persisted in localStorage!
    expect(window.localStorage.getItem('stellar.tianquan.access_token')).toBeNull()
    expect(window.localStorage.getItem('stellar.tianquan.session_active')).toBe('1')

    // First /me/permissions gets 401 -> automatically triggers /auth/refresh -> retries with eyJ.jwt2.sig!
    const apps = await auth.loadApplications()
    expect(apps.applications.map((a) => a.applicationCode)).toEqual(['tianquan', 'tianshu', 'yuheng', 'tianxuan'])
    expect(auth.getAccessToken()).toBe('eyJ.jwt2.sig')
    expect(window.localStorage.getItem('stellar.tianquan.access_token')).toBeNull()

    await auth.logout()
    expect(auth.getSnapshot().identity).toBeUndefined()
    expect(auth.getAccessToken()).toBeNull()
    expect(window.localStorage.getItem('stellar.tianquan.access_token')).toBeNull()
    expect(window.localStorage.getItem('stellar.tianquan.session_active')).toBeNull()
  })
})
