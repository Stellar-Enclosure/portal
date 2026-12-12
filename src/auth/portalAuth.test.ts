import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPortalAuth, detectDefaultTenantCode } from './portalAuth'

describe('portalAuth unified Tianquan integration', () => {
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

  it('authenticates via /tianquan/api/v1/tianquan/auth/login and loads subscribed apps', async () => {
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
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/auth/login')) {
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: { accessToken: 'tq_test_token', tenantCode: 'control', me: mePayload },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.endsWith('/me/permissions')) {
        return new Response(JSON.stringify({ success: true, code: 200, data: mePayload }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url.endsWith('/auth/logout')) {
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

    await auth.loginWithCredentials({ tenantCode: 'control', username: 'stellar-tester', password: 'secret' })
    const snap = auth.getSnapshot()
    expect(snap.identity?.username).toBe('stellar-tester')
    expect(snap.tenantId).toBe('control')
    expect(snap.tenants).toEqual(['control', 'test1', 'test2'])
    expect(window.localStorage.getItem('stellar.tianquan.access_token')).toBe('tq_test_token')

    const apps = await auth.loadApplications()
    expect(apps.applications.map((a) => a.applicationCode)).toEqual(['tianquan', 'tianshu', 'yuheng', 'tianxuan'])

    await auth.logout()
    expect(auth.getSnapshot().identity).toBeUndefined()
    expect(window.localStorage.getItem('stellar.tianquan.access_token')).toBeNull()
  })
})
