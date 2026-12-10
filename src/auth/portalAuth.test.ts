import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPortalAuth } from './portalAuth'

const origin = 'https://test1.stellar.k8s.internal.egon.top'
const basePath = '/portal/'
const configText = JSON.stringify({
  activeResource: 'portal-path-v1',
  registrations: [{
    id: 'portal-path-v1',
    tenantId: '122689339205623808',
    issuer: 'https://auth-test1.stellar.k8s.internal.egon.top',
    authorizationEndpoint: 'https://auth-test1.stellar.k8s.internal.egon.top/oauth2/authorize',
    tokenEndpoint: 'https://auth-test1.stellar.k8s.internal.egon.top/oauth2/token',
    jwksUri: 'https://auth-test1.stellar.k8s.internal.egon.top/.well-known/jwks.json',
    clientId: 'stellar-test-test1-portal',
    redirectUri: `${origin}${basePath}auth/oidc/callback/portal-path-v1`,
    resource: `${origin}/portal/api`,
    apiBaseUrl: `${origin}/portal`,
    scopes: ['openid', 'profile', 'portal:entry'],
    browserBound: false,
  }],
})

describe('createPortalAuth auto-login circuit breaker', () => {
  afterEach(() => {
    window.sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('blocks repeated automatic login redirects within the 30s window across page reloads', async () => {
    let clock = 1_700_000_000_000
    const navigate = vi.fn()
    const first = createPortalAuth(configText, origin, basePath, {
      navigate,
      now: () => clock,
      storage: window.sessionStorage,
    })

    await first.autoLogin('/')
    expect(navigate).toHaveBeenCalledTimes(1)

    // Simulate a full-page reload returning without a valid session 5 seconds later
    clock += 5_000
    const reloaded = createPortalAuth(configText, origin, basePath, {
      navigate,
      now: () => clock,
      storage: window.sessionStorage,
    })
    await reloaded.autoLogin('/')
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(reloaded.getSnapshot().error).toBe('LOGIN_LOOP_DETECTED')

    // Explicit manual login clears the breaker and redirects
    await reloaded.login('/')
    expect(navigate).toHaveBeenCalledTimes(2)
  })
})
