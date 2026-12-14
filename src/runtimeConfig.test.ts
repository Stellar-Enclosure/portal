import {readFileSync} from 'node:fs'
import {afterEach, describe, expect, it} from 'vitest'
import {alignSameParentDomainUrl, runtimeOAuthConfig, runtimeChildBindings} from './runtimeConfig'

afterEach(() => { delete window.__STELLAR_CONFIG__ })

describe('deployment OAuth configuration', () => {
  it('reads approved runtime child bindings', () => {
    window.__STELLAR_CONFIG__={childBindings:{tianshu:{resource:'https://tianshu.example/api',url:'https://tianshu.example/',standaloneUrl:'https://tianshu.example/registry'}}}
    expect(JSON.parse(runtimeChildBindings(undefined)!)).toEqual(window.__STELLAR_CONFIG__.childBindings)
  })

  it('uses the runtime object before the build-time fallback', () => {
    const oauthConfig = {activeResource: 'runtime', registrations: []}
    window.__STELLAR_CONFIG__ = {oauthConfig}
    expect(runtimeOAuthConfig('build-time')).toBe(JSON.stringify(oauthConfig))
  })

  it('uses a runtime JSON string directly', () => {
    window.__STELLAR_CONFIG__ = {oauthConfig: '{"activeResource":"runtime"}'}
    expect(runtimeOAuthConfig('build-time')).toBe('{"activeResource":"runtime"}')
  })

  it.each([undefined, null, '', '  '])('falls back when the runtime value is %s', oauthConfig => {
    window.__STELLAR_CONFIG__ = {oauthConfig}
    expect(runtimeOAuthConfig('build-time')).toBe('build-time')
  })

  it('falls back when the deployment has no runtime configuration', () => {
    expect(runtimeOAuthConfig('build-time')).toBe('build-time')
    expect(runtimeOAuthConfig(undefined)).toBeUndefined()
  })

  it.each([false, 42, []])('rejects an unsupported configured value %s', oauthConfig => {
    window.__STELLAR_CONFIG__ = {oauthConfig}
    expect(() => runtimeOAuthConfig('build-time')).toThrow('STELLAR_OAUTH_CONFIG_INVALID')
  })

  it('loads the runtime script before the application module', () => {
    const html = readFileSync('index.html', 'utf8')
    const runtime = html.search(/<script src="(?:%BASE_URL%|\/)config\.js"[^>]*><\/script>/)
    expect(runtime).toBeGreaterThan(-1)
    expect(runtime).toBeLessThan(html.indexOf('<script type="module"'))
  })

  it('aligns sibling tenant-subdomain child URLs to the active HTTPS tenant origin', () => {
    expect(
      alignSameParentDomainUrl(
        'https://control.stellar.k8s.internal.egon.top/yuheng/',
        'https://test1.stellar.k8s.internal.egon.top',
      ),
    ).toBe('https://test1.stellar.k8s.internal.egon.top/yuheng/')
    expect(
      alignSameParentDomainUrl(
        'https://untrusted.other.domain.invalid/yuheng/',
        'https://test1.stellar.k8s.internal.egon.top',
      ),
    ).toBe('https://untrusted.other.domain.invalid/yuheng/')
  })
})
