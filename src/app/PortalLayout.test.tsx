import {webcrypto} from 'node:crypto'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import {AdminThemeProvider, I18nProvider, initI18n, type PublicOAuthRegistration} from '@stellar-enclosure/stellar-enclosure-web-shared'
import {afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'
import {startApp} from 'wujie'
import localManifest from '../../public/portal-manifest/local.json'
import {createPortalAuth, type PortalSession} from '../auth/portalAuth'
import type {TianshuLocaleHost} from '../bridge/tianshuLocale'
import {PortalLayout} from './PortalLayout'
import {PortalRouter} from './router'
import {useOptionalWorkbenchNavigation} from './workbench/WorkbenchTabs'

const mock = vi.hoisted(() => ({
  portalAuth: {login: vi.fn(), logout: vi.fn(), completeRedirect: vi.fn(), loadApplications: vi.fn(), loadProfile: vi.fn()},
  read: vi.fn<() => PortalSession>(),
  subscriptions: new Set<() => void>(),
}))
vi.mock('../auth/portalAuth', async importOriginal => {
  const actual = await importOriginal<typeof import('../auth/portalAuth')>()
  const {useSyncExternalStore} = await import('react')
  const subscribe = (listener: () => void) => {
    mock.subscriptions.add(listener)
    return () => { mock.subscriptions.delete(listener) }
  }
  return {...actual, portalAuth: mock.portalAuth, usePortalSession: () => useSyncExternalStore(subscribe, mock.read)}
})

const issuer = 'https://issuer.example/tenants/101'
const identity = {issuer, tenantId: '101', subject: 'person', displayName: '测试管理员', username: 'test-admin', resource: 'https://api.example/portal', clientId: 'portal-101', accessExpiresAt: 42}
const anonymous: PortalSession = {tenants: ['101', '102'], tenantId: '101', epoch: 0, pending: false}
const signed = {...anonymous, identity, epoch: 1}
const change = (next: PortalSession) => act(() => { mock.read.mockReturnValue(next); mock.subscriptions.forEach(listener => listener()) })

beforeAll(async () => { await initI18n({lng: 'zh-CN', resources: {'zh-CN': {}}}) })
beforeEach(() => {
  vi.clearAllMocks()
  window.sessionStorage.clear()
  mock.read.mockReturnValue(anonymous)
  mock.portalAuth.loadProfile.mockResolvedValue({subject: 'person', username: 'test-admin', tenantId: '101', displayName: '测试管理员', version: 1})
  mock.portalAuth.loadApplications.mockResolvedValue({tenantId:'101', subject:'person', expiresAt:new Date(Date.now()+60000).toISOString(),
    applications:['tianquan-shoubing','tianquan-jianshen','yuheng','tianshu','yaoguang','tianji'].map(applicationCode => ({applicationCode}))})
})
afterEach(() => { window.sessionStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })

const renderPortal = (router = false, route = '/', queryClient = new QueryClient({defaultOptions: {queries: {retry: false}}})) => render(
  <QueryClientProvider client={queryClient}>
    <AdminThemeProvider><I18nProvider><MemoryRouter initialEntries={[route]}>
      {router ? <PortalRouter /> : <PortalLayout><div>平台内容</div></PortalLayout>}
    </MemoryRouter></I18nProvider></AdminThemeProvider>
  </QueryClientProvider>,
)
const openMenu = () => fireEvent.click(screen.getByRole('button', {name: /用户菜单|User Menu/}))
const child = {key: 'tianquan-shoubing', displayName: '身份与安全', url: '/children/tianquan-shoubing/', standaloneUrl: '/tianquan-shoubing/overview',
  resource: 'https://resources.example.invalid/tianquan-shoubing', version: '0.0.1', contractVersion: 'xingyuan-1',
  compatibleHostRange: '>=0.0.1 <0.1.0', requiredCapabilities: []}

const manifest = () => new Response(JSON.stringify(child), {status: 200})

describe('Portal shell', () => {
  it('starts one redirect before rendering an anonymous workbench and preserves the deep route', async () => {
    renderPortal(true, '/xingyuan/tianshu/registry?tenant=ignored')
    await waitFor(() => expect(mock.portalAuth.login).toHaveBeenCalledOnce())
    expect(mock.portalAuth.login).toHaveBeenCalledWith('/xingyuan/tianshu/registry')
    expect(screen.queryByText('星垣工作台')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name:'应用目录'})).not.toBeInTheDocument()
    expect(mock.portalAuth.loadApplications).not.toHaveBeenCalled()
  })

  it('drops the previous tenant session queries on logout', async () => {
    const sessionKey = `${identity.issuer}|${identity.subject}|${identity.tenantId}`
    mock.read.mockReturnValue({...signed, sessionKey})
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    const oldKeys = [
      ['portal-applications', sessionKey, signed.epoch],
      ['portal-summary', sessionKey],
      ['portal-profile', sessionKey],
      ['portal-manifest', 'tianshu', 'test', identity.tenantId, signed.epoch],
    ]
    renderPortal(true, '/', client)
    await waitFor(() => oldKeys.slice(0, 3).forEach(key => expect(client.getQueryData(key)).toBeDefined()))
    client.setQueryData(oldKeys[3], {fixture: true})

    change({...anonymous, epoch: signed.epoch + 1, loggingOut: true, pending: true})
    await waitFor(() => oldKeys.forEach(key => expect(client.getQueryData(key)).toBeUndefined()))
  })

  it.each([false, true])('clears session queries and destroys both children when a session transition starts (logout %s)', async loggingOut => {
    vi.stubGlobal('__STELLAR_CONFIG__', {portalManifest: localManifest})
    const disposeTianshu = vi.fn()
    const disposeShoubing = vi.fn()
    vi.mocked(startApp).mockResolvedValueOnce(disposeTianshu).mockResolvedValueOnce(disposeShoubing)
    const sessionKey = `${identity.issuer}|${identity.subject}|${identity.tenantId}`
    const session = {...signed, sessionKey}
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    mock.read.mockReturnValue(session)
    renderPortal(true, '/xingyuan/tianshu/workbench', client)
    const retained = await screen.findByTestId('wujie-host-tianshu')
    fireEvent.click(screen.getByRole('button', {name: '应用目录'}))
    fireEvent.click(await screen.findByRole('menuitem', {name: /身份与安全/}))
    expect(await screen.findByTestId('wujie-host-tianquan-shoubing')).toBeVisible()
    expect(retained).toBeInTheDocument()
    expect(retained).not.toBeVisible()

    const oldKeys = [
      ['portal-applications', sessionKey, signed.epoch],
      ['portal-profile', sessionKey],
      ['portal-summary', sessionKey],
      ['portal-manifest', 'tianshu', 'test', identity.tenantId, signed.epoch],
    ]
    await waitFor(() => oldKeys.slice(0, 2).forEach(key => expect(client.getQueryData(key)).toBeDefined()))
    client.setQueryData(oldKeys[2], {fixture: true})
    client.setQueryData(oldKeys[3], {fixture: true})
    const nextTenantKey = ['portal-manifest', 'tianshu', 'test', '102', signed.epoch + 1]
    client.setQueryData(nextTenantKey, {fixture: true})
    const renewed = {...session, identity: {...identity, accessExpiresAt: identity.accessExpiresAt + 60_000}}
    change(renewed)
    oldKeys.forEach(key => expect(client.getQueryData(key)).toBeDefined())

    change({...renewed, pending: true, loggingOut})
    expect(screen.queryByTestId('wujie-host-tianshu')).not.toBeInTheDocument()
    expect(screen.queryByTestId('wujie-host-tianquan-shoubing')).not.toBeInTheDocument()
    oldKeys.forEach(key => expect(client.getQueryData(key)).toBeUndefined())
    expect(client.getQueryData(nextTenantKey)).toEqual({fixture: true})
    await waitFor(() => {
      expect(disposeTianshu).toHaveBeenCalledOnce()
      expect(disposeShoubing).toHaveBeenCalledOnce()
    })
  })

  it('shows the verified display name and only applications permitted by the native response', async () => {
    mock.read.mockReturnValue(signed)
    mock.portalAuth.loadApplications.mockResolvedValueOnce({tenantId:'101',subject:'person',expiresAt:new Date(Date.now()+60000).toISOString(),
      applications:[{applicationCode:'tianshu'}]})
    renderPortal(true)
    expect(screen.getByRole('button', {name:'用户菜单'})).toHaveTextContent('测试管理员')
    expect(screen.getByRole('button', {name:'用户菜单'})).not.toHaveTextContent('person')
    fireEvent.click(screen.getByRole('button', {name:'应用目录'}))
    expect(await screen.findByRole('menuitem', {name:/天枢/})).toBeVisible()
    expect(screen.queryByRole('menuitem', {name:/剑身/})).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', {name:/天机/})).not.toBeInTheDocument()
  })

  it('checks expiry locally without refreshing on a timer or when the browser tab resumes', async () => {
    vi.useFakeTimers({toFake: ['Date', 'setInterval', 'clearInterval']})
    const now = Date.now()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    mock.read.mockReturnValue(signed)
    mock.portalAuth.loadApplications.mockResolvedValueOnce({tenantId: '101', subject: 'person', expiresAt: new Date(now + 30_000).toISOString(),
      applications: [{applicationCode: 'tianshu'}]})
    renderPortal(true)
    fireEvent.click(screen.getByRole('button', {name: '应用目录'}))
    expect(await screen.findByRole('menuitem', {name: /天枢/})).toBeVisible()
    await act(async () => { await vi.advanceTimersByTimeAsync(16_000) })
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.getByRole('menuitem', {name: /天枢/})).toBeVisible()
    expect(mock.portalAuth.loadApplications).toHaveBeenCalledOnce()

    vi.setSystemTime(now + 30_001)
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.queryByRole('menuitem', {name: /天枢/})).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', {name: '刷新应用权限'})[0]).toBeVisible()
    expect(mock.portalAuth.loadApplications).toHaveBeenCalledOnce()
  })

  it('keeps the existing child hidden until its expired Portal grant is refreshed', async () => {
    vi.useFakeTimers({toFake: ['Date']})
    const now = Date.now()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => manifest()))
    mock.read.mockReturnValue(signed)
    const directory = {tenantId: '101', subject: 'person', applications: [{applicationCode: 'tianquan-shoubing'}]}
    let finishRefresh!: (value: typeof directory & {expiresAt: string}) => void
    const refresh = new Promise<typeof directory & {expiresAt: string}>(resolve => { finishRefresh = resolve })
    mock.portalAuth.loadApplications.mockResolvedValueOnce({...directory, expiresAt: new Date(now + 5_000).toISOString()})
      .mockReturnValue(refresh)
    renderPortal(true, '/xingyuan/tianquan-shoubing/overview')
    const host = await screen.findByTestId('wujie-host-tianquan-shoubing')
    expect(host).toBeVisible()

    vi.setSystemTime(now + 10_000)
    fireEvent(document, new Event('visibilitychange'))
    expect(host).toBeInTheDocument()
    expect(host).not.toBeVisible()
    expect(mock.portalAuth.loadApplications).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', {name: '刷新应用权限'}))
    await waitFor(() => expect(mock.portalAuth.loadApplications).toHaveBeenCalledTimes(2))

    await act(async () => finishRefresh({...directory, expiresAt: new Date(now + 60_000).toISOString()}))
    await waitFor(() => expect(host).toBeVisible())
    expect(screen.getByTestId('wujie-host-tianquan-shoubing')).toBe(host)
    expect(mock.portalAuth.loadApplications).toHaveBeenCalledTimes(2)

    mock.portalAuth.loadApplications.mockResolvedValue({...directory, applications: [], expiresAt: new Date(now + 120_000).toISOString()})
    vi.setSystemTime(now + 60_001)
    fireEvent(document, new Event('visibilitychange'))
    expect(host).toBeInTheDocument()
    expect(mock.portalAuth.loadApplications).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole('button', {name: '刷新应用权限'}))
    await waitFor(() => expect(host).not.toBeInTheDocument())
    expect(mock.portalAuth.loadApplications).toHaveBeenCalledTimes(3)
  })

  it('keeps parameterized child routes out of the APP menu while resolving object tabs', async () => {
    mock.read.mockReturnValue(signed)
    const ChildCatalog = () => {
      const workbench = useOptionalWorkbenchNavigation()!
      return <>
        <button onClick={() => workbench.reportCatalog('tianquan-jianshen', {
          status: 'ready', catalogRevision: 1, pages: [
            {pageId: 'roles', label: '角色', pattern: '/iam/roles', identityParams: [], queryKeys: []},
            {pageId: 'role-permissions', label: '角色权限', pattern: '/iam/roles/:roleId/permissions', identityParams: ['roleId'], queryKeys: []},
            {pageId: 'assignments', label: '用户任职', pattern: '/iam/users/:userId/role-assignments', identityParams: ['userId'], queryKeys: []},
          ],
        })}>发布已授权目录</button>
        <button onClick={() => workbench.openUrl('/xingyuan/tianquan-jianshen/iam/roles/17/permissions')}>打开角色 17</button>
        <button onClick={() => workbench.openUrl('/xingyuan/tianquan-jianshen/iam/roles/18/permissions')}>打开角色 18</button>
      </>
    }

    render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><AdminThemeProvider><I18nProvider>
      <MemoryRouter initialEntries={['/xingyuan/tianquan-jianshen/workbench']}>
        <PortalLayout><ChildCatalog /></PortalLayout>
      </MemoryRouter>
    </I18nProvider></AdminThemeProvider></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', {name: '发布已授权目录'}))
    expect(await screen.findByRole('menuitem', {name: '角色'})).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', {name: '角色权限'})).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', {name: '用户任职'})).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', {name: '打开角色 17'}))
    expect(await screen.findByRole('tab', {name: /角色权限/})).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('button', {name: '打开角色 18'}))
    await waitFor(() => expect(screen.getAllByRole('tab', {name: /角色权限/})).toHaveLength(2))
    expect(screen.queryByTestId('portal-app-sider')).not.toBeInTheDocument()
  })

  it('offers OIDC login in the header and preserves the route without forwarding query material', async () => {
    renderPortal(false, '/xingyuan/tianshu/registry?tenant=ignored')
    await screen.findByText('登录')
    expect(screen.getByRole('img', {name: 'Stellar Enclosure'})).toHaveAttribute('src', '/favicon.png')
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument()
    expect(screen.getByText('平台内容').closest('.ant-layout-content')).toHaveStyle({padding: '0px'})
    fireEvent.click(screen.getByRole('button', {name: '登录'}))
    expect(mock.portalAuth.login).toHaveBeenCalledWith('/xingyuan/tianshu/registry', undefined)
    expect(screen.queryByLabelText('密码')).not.toBeInTheDocument()
  })

  it('switches TianShu language through the account menu and keeps the mounted child on failure and success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify(localManifest.tianshu))))
    mock.read.mockReturnValue(signed)
    renderPortal(true, '/xingyuan/tianshu/registry')
    const childHost = await screen.findByTestId('wujie-host-tianshu')
    await waitFor(() => expect(startApp).toHaveBeenCalledOnce())
    const {tianshuLocaleHost} = vi.mocked(startApp).mock.lastCall?.[0].props as {tianshuLocaleHost: TianshuLocaleHost}
    const userMenu = screen.getByRole('button', {name: '用户菜单'})
    openMenu()
    expect(await screen.findByRole('menuitem', {name: /^语言/})).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('menuitem', {name: /个人资料/})).toBeInTheDocument()
    expect(screen.getByRole('menuitem', {name: /退出登录/})).toBeInTheDocument()

    let finish!: (applied: boolean) => void
    const changeLocale = vi.fn<(locale: string) => Promise<boolean>>()
      .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
      .mockResolvedValueOnce(true)
    act(() => {
      tianshuLocaleHost.connect({locale: 'zh-CN', locales: ['zh-CN', 'en-US', 'en-US-posix-posix'], changeLocale})
    })
    const languageMenu = screen.getByRole('menuitem', {name: /^语言/})
    act(() => languageMenu.focus())
    fireEvent.keyDown(languageMenu, {key: 'ArrowRight', keyCode: 39, which: 39})
    expect(await screen.findByRole('menuitemradio', {name: '简体中文'})).toHaveAttribute('aria-checked', 'true')
    const english = screen.getByRole('menuitemradio', {name: 'English'})
    expect(screen.getByRole('menuitemradio', {name: 'en-US-posix-posix'})).toBeInTheDocument()
    act(() => english.focus())
    fireEvent.keyDown(english, {key: 'Enter', keyCode: 13, which: 13})
    await waitFor(() => expect(changeLocale).toHaveBeenCalledExactlyOnceWith('en-US'))
    expect(userMenu).toHaveFocus()
    expect(tianshuLocaleHost.getPreferredLocale()).toBeUndefined()

    await act(async () => finish(false))
    await waitFor(() => expect(screen.getByText('天枢语言切换失败，请重试')).toBeVisible())
    expect(tianshuLocaleHost.getPreferredLocale()).toBeUndefined()
    openMenu()
    fireEvent.click(await screen.findByRole('menuitem', {name: /^语言/}))
    expect(await screen.findByRole('menuitemradio', {name: '简体中文'})).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('menuitemradio', {name: 'English'}))
    await waitFor(() => expect(tianshuLocaleHost.getPreferredLocale()).toBe('en-US'))
    expect(window.localStorage.getItem('stellar.portal.tianshu.locale')).toBe('en-US')
    expect(screen.getByTestId('wujie-host-tianshu')).toBe(childHost)
    expect(startApp).toHaveBeenCalledOnce()
    window.localStorage.removeItem('stellar.portal.tianshu.locale')
  })

  it('routes a verified callback back to the application with replacement', async () => {
    mock.read.mockReturnValue(signed)
    mock.portalAuth.completeRedirect.mockResolvedValueOnce('/standalone/tianquan-shoubing')
    renderPortal(true, '/auth/oidc/callback/portal-101')
    await screen.findByRole('heading', {name: '独立访问平台'}).catch(() => screen.findByText('独立访问平台'))
    expect(await screen.findByRole('link', {name: '独立打开 身份与安全'})).toHaveAttribute('href', '/tianquan-shoubing/overview')
    expect(mock.portalAuth.completeRedirect).toHaveBeenCalledTimes(1)
  })

  it('removes the mounted application on logout and discards a late manifest after tenant change', async () => {
    let resolve: (value: Response) => void = () => undefined
    const delayed = new Promise<Response>(done => { resolve = done })
    const fetch = vi.fn().mockResolvedValueOnce(manifest()).mockReturnValueOnce(delayed).mockResolvedValueOnce(manifest())
    vi.stubGlobal('fetch', fetch)
    mock.read.mockReturnValue(signed)
    renderPortal(true, '/xingyuan/tianquan-shoubing/overview')
    expect(await screen.findByTestId('wujie-host-tianquan-shoubing')).toBeInTheDocument()
    openMenu()
    fireEvent.click(await screen.findByRole('menuitem', {name: /切换到租户 102/}))
    expect(mock.portalAuth.login).toHaveBeenCalledWith('/xingyuan/tianquan-shoubing/overview', '102')
    change({...signed, epoch: 2})
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    const staleSignal = fetch.mock.calls[1][1].signal as AbortSignal
    change({...anonymous, tenantId: '102', epoch: 3, pending: true})
    expect(staleSignal.aborted).toBe(true)
    resolve(manifest())
    expect(screen.queryByTestId('wujie-host-tianquan-shoubing')).not.toBeInTheDocument()
    mock.portalAuth.loadApplications.mockResolvedValue({tenantId:'102',subject:'person',expiresAt:new Date(Date.now()+60000).toISOString(),
      applications:[{applicationCode:'tianquan-shoubing'}]})
    change({...signed, identity: {...identity, tenantId: '102', issuer: 'https://issuer.example/tenants/102'}, epoch: 4})
    expect(await screen.findByTestId('wujie-host-tianquan-shoubing')).toBeInTheDocument()
    openMenu()
    fireEvent.click(await screen.findByRole('menuitem', {name: /退出登录/}))
    expect(mock.portalAuth.logout).toHaveBeenCalledWith()
    change({...anonymous, epoch: 5})
    expect(screen.queryByTestId('wujie-host-tianquan-shoubing')).not.toBeInTheDocument()
    expect(window.sessionStorage.length).toBe(0)
  })

  it('renders home overview at /, fixed Agent/Home entries, domain-only launcher drawer with Esc focus restore, and workbench vs full-width layouts', async () => {
    mock.read.mockReturnValue(signed)
    renderPortal(true, '/')

    // Root '/' renders PortalHomePage overview instead of redirecting into the first APP
    expect(await screen.findByRole('heading', { name: '平台工作台' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agent 助手' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '门户首页' })).toBeInTheDocument()
    expect(screen.queryAllByRole('tab')).toHaveLength(0)

    // Launcher drawer searches domains/APPs only and restores focus on Esc
    const launcherBtn = screen.getByRole('button', { name: '应用目录' })
    fireEvent.click(launcherBtn)
    const searchInput = await screen.findByRole('textbox', { name: '搜索应用或业务域' })
    fireEvent.change(searchInput, { target: { value: '天机' } })
    expect(screen.getByRole('menuitem', { name: /天机|流程编排/ })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /天枢/ })).not.toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('textbox', { name: '搜索应用或业务域' })).not.toBeInTheDocument())
    expect(launcherBtn).toHaveFocus()

    // Fixed /agent entry stays outside closable tabs
    fireEvent.click(screen.getByRole('button', { name: 'Agent 助手' }))
    expect(await screen.findByTestId('agent-page')).toBeInTheDocument()
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
  })
})

const registration = (tenantId: string): PublicOAuthRegistration => {
  const issuer = `https://issuer.example/tenants/${tenantId}`
  return {id: `portal-${tenantId}`, clientId: `portal-${tenantId}`, tenantId, issuer,
    resource: `https://api.example/portal/${tenantId}`, apiBaseUrl: 'https://api.example', scopes: ['openid', 'portal:read'],
    redirectUri: `https://portal.example/console/auth/oidc/callback/portal-${tenantId}`,
    authorizationEndpoint: issuer + '/oauth2/authorize', tokenEndpoint: issuer + '/oauth2/token',
    jwksUri: issuer + '/.well-known/jwks.json', browserBound: false}
}
const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url')

it('uses the installed SDK for a tenant switch and reload, and rejects a second Resource token', async () => {
  const a = registration('101'), b = registration('102')
  const config = JSON.stringify({registrations: [a, b], activeResource: a.id})
  const opts = {crypto: webcrypto as unknown as Crypto, sessionStorage: window.sessionStorage,
    fetch: vi.fn<typeof globalThis.fetch>(), navigate: vi.fn<(url: string) => void>(), replaceLocation: vi.fn()}
  const create = () => createPortalAuth(config, 'https://portal.example', '/console/', opts)
  const first = create()
  await first.login('/xingyuan/yuheng/dashboard', '102')
  const target = new URL(opts.navigate.mock.lastCall![0])
  expect(target.origin + target.pathname).toBe(b.authorizationEndpoint)
  expect(target.searchParams.get('resource')).toBe(b.resource)
  const callback = new URL(b.redirectUri)
  callback.search = new URLSearchParams({code: 'allowed-test-code', state: target.searchParams.get('state')!}).toString()
  const alg = 'RSASSA-PKCS1-v1_5'
  const keys = await webcrypto.subtle.generateKey({name: alg, modulusLength: 2048, hash: 'SHA-256',
    publicExponent: new Uint8Array([1, 0, 1])}, true, ['verify', 'sign'])
  const publicKey = {...await webcrypto.subtle.exportKey('jwk', keys.publicKey), kid: 'test-key', alg: 'RS256'}
  const now = Math.floor(Date.now() / 1000)
  const common = {sub: 'verified-person', iss: b.issuer, iat: now, exp: now + 300}
  const token = async (typ: string, claims: object) => {
    const content = encode({alg: 'RS256', typ, kid: 'test-key'}) + '.' + encode({...common, ...claims})
    return content + '.' + Buffer.from(await webcrypto.subtle.sign(alg, keys.privateKey, new TextEncoder().encode(content))).toString('base64url')
  }
  const schedule = async (nonce: string, audience: string) => {
    const id_token = await token('JWT', {aud: [b.clientId], nonce})
    const access_token = await token('at+jwt', {aud: [audience], tenant_id: b.tenantId, principal_type: 'USER',
      scope_context: 'TENANT', client_id: b.clientId, scope: 'openid portal:read'})
    opts.fetch.mockResolvedValueOnce(new Response(JSON.stringify({id_token, access_token, token_type: 'Bearer', expires_in: 300})))
      .mockResolvedValueOnce(new Response(JSON.stringify({keys: [publicKey]})))
  }
  await schedule(target.searchParams.get('nonce')!, b.resource)
  const reloaded = create()
  const completion = reloaded.completeRedirect(callback.href)
  expect(reloaded.completeRedirect(callback.href)).toBe(completion)
  await expect(completion).resolves.toBe('/xingyuan/yuheng/dashboard')
  expect(reloaded.getSnapshot()).toMatchObject({tenantId: '102', identity: {issuer: b.issuer, resource: b.resource, subject: 'verified-person'}})
  expect(opts.replaceLocation).toHaveBeenCalledWith(b.redirectUri)
  expect(opts.fetch.mock.calls.map(([url]) => url)).toEqual([b.tokenEndpoint, b.jwksUri])
  await expect(reloaded.completeRedirect(callback.href)).rejects.toMatchObject({code: 'INVALID_CALLBACK'})
  opts.fetch.mockResolvedValueOnce(new Response(JSON.stringify({csrfToken: 'test-logout-csrf'})))
    .mockResolvedValueOnce(new Response(null, {status: 204}))
  await reloaded.logout()
  expect(new URL(opts.navigate.mock.lastCall![0]).pathname).toBe(new URL(b.authorizationEndpoint).pathname)
  expect(new URL(opts.navigate.mock.lastCall![0]).searchParams.get('prompt')).toBe('login')
  expect(reloaded.getSnapshot().identity).toBeUndefined()
  const nextVisit = create()
  await nextVisit.login('/', '102')
  const second = new URL(opts.navigate.mock.lastCall![0])
  callback.searchParams.set('state', second.searchParams.get('state')!)
  await schedule(second.searchParams.get('nonce')!, a.resource)
  await expect(nextVisit.completeRedirect(callback.href)).rejects.toMatchObject({code: 'INVALID_TOKEN'})
  expect(nextVisit.getSnapshot().identity).toBeUndefined()
  expect(window.sessionStorage.length).toBe(0)
  expect(() => createPortalAuth(config, 'https://wrong.example', '/console/', opts)).toThrow('PORTAL_OAUTH_CONFIG_INVALID')
})
