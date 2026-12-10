import { Button, Card, Result, Space, Typography } from 'antd'
import { useEffect, useRef, useState, type PropsWithChildren } from 'react'
import { Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { isPublicOAuthSilentFrame, relayPublicOAuthPopupCode } from '@stellar-enclosure/stellar-enclosure-web-shared'
import {PortalApplicationsBoundary, usePortalApplications} from '../auth/portalApplications'
import { PORTAL_CALLBACK_ROUTE, portalAuth, usePortalSession } from '../auth/portalAuth'
import { standaloneEntry } from '../manifest/loader'
import { isPlatformKey, type PlatformKey } from '../manifest/types'
import { AgentPage } from '../pages/AgentPage'
import { AuthorizedChild } from '../pages/ChildRoutePage'
import { PORTAL_PLATFORM_ITEMS, PortalHomePage } from '../pages/PortalHomePage'
import { PortalLayout } from './PortalLayout'
import { PortalProfilePage } from '../pages/PortalProfilePage'
import { WorkbenchNavigationProvider, useOptionalWorkbenchNavigation } from './workbench/WorkbenchTabs'
import { defaultAppTitle } from './workbench/workbenchRoutes'

const StandaloneRedirectPage = () => {
  const { platformKey } = useParams()
  const item = PORTAL_PLATFORM_ITEMS.find((candidate) => candidate.key === platformKey)
  const url = item && standaloneEntry(item.key)
  if (!item || !url) {
    return <PortalLayout><Result status="404" title="独立入口未配置" /></PortalLayout>
  }
  return (
    <PortalLayout>
      <Result status="info" title="独立访问平台" extra={<a href={url}>独立打开 {item.label}</a>} />
    </PortalLayout>
  )
}

const OAuthCallbackPage = () => {
  const navigate = useNavigate()
  const [callback] = useState(() => window.location.href)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (isPublicOAuthSilentFrame()) {
      void Promise.resolve().then(() => {
        relayPublicOAuthPopupCode(window.location.origin + window.location.pathname, window)
      }).catch(() => setFailed(true))
      return
    }
    let current = true
    void portalAuth.completeRedirect(callback).then(
      (returnTo) => {
        if (current) void navigate(returnTo, { replace: true })
      },
      () => {
        if (current) setFailed(true)
      },
    )
    return () => {
      current = false
    }
  }, [callback, navigate])
  return (
    <Result status={failed ? 'error' : 'info'} title={failed ? '无法完成登录' : '正在验证登录'}
      extra={failed && <Button type="primary" onClick={() => void portalAuth.login('/')}>重新登录</Button>} />
  )
}

const PORTAL_CHILD_POPUP_ROUTE = '/auth/oidc/child-popup/:platformKey/:registrationId'
const REGISTRATION_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/

const ChildOAuthPopupCallbackPage = () => {
  const { platformKey, registrationId } = useParams()
  const [status, setStatus] = useState<'pending' | 'done' | 'failed'>('pending')
  const relayedRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    const href = window.location.href
    if (relayedRef.current === href) return
    relayedRef.current = href
    void Promise.resolve().then(() => {
      if (!isPlatformKey(platformKey) || !registrationId || !REGISTRATION_ID_PATTERN.test(registrationId)) {
        throw new Error('INVALID_CALLBACK')
      }
      const expected = new URL(
        `${import.meta.env.BASE_URL}auth/oidc/child-popup/${encodeURIComponent(platformKey)}/${encodeURIComponent(registrationId)}`,
        window.location.origin,
      ).href
      relayPublicOAuthPopupCode(expected, window)
    }).then(() => setStatus('done'), () => setStatus('failed'))
  }, [platformKey, registrationId])

  return (
    <Result
      status={status === 'failed' ? 'error' : status === 'done' ? 'success' : 'info'}
      title={status === 'failed' ? '应用授权回调无效' : status === 'done' ? '应用授权完成，窗口将自动关闭' : '正在完成应用授权'}
    />
  )
}

const RequirePortalSession = ({children}: PropsWithChildren) => {
  const session = usePortalSession()
  const location = useLocation()
  const attempted = useRef(false)
  const returnTo = location.pathname
  useEffect(() => {
    if (session.identity || session.pending || session.error || attempted.current) return
    attempted.current = true
    void (typeof portalAuth.autoLogin === 'function' ? portalAuth.autoLogin(returnTo) : portalAuth.login(returnTo))
  }, [session.identity, session.pending, session.error, returnTo])
  if (session.identity && !session.pending) return children
  if (session.loggingOut) return <Result status="info" title="正在安全退出" />
  const errorSubtitle = session.error === 'SESSION_REJECTED'
    ? `后端拒绝了当前登录凭证${session.errorCode ? `（${session.errorCode}）` : ''}，已停止自动跳转以避免死循环。`
    : session.error === 'LOGIN_LOOP_DETECTED'
      ? '检测到短时间内重复登录重定向，已停止自动跳转。请检查租户鉴权配置或手动重试。'
      : undefined
  return <Result status={session.error ? 'error' : 'info'}
    title={session.error ? '无法完成登录' : '正在前往统一身份登录'}
    subTitle={errorSubtitle}
    extra={session.error && <Button type="primary" onClick={() => void portalAuth.login(returnTo)}>重新登录</Button>} />
}

const AppWorkbenchOverview = ({ platformKey }: { readonly platformKey: PlatformKey }) => {
  const workbench = useOptionalWorkbenchNavigation()
  const item = PORTAL_PLATFORM_ITEMS.find((entry) => entry.key === platformKey)
  const catalog = workbench?.catalogs[platformKey]
  const standaloneUrl = standaloneEntry(platformKey)

  return (
    <div data-testid={`app-workbench-${platformKey}`} style={{ padding: 16 }}>
      <Card
        title={`${item?.appName ?? platformKey} · ${defaultAppTitle(platformKey)}工作台`}
        extra={standaloneUrl ? <a href={standaloneUrl}>独立打开</a> : undefined}
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Typography.Text type="secondary">
            请从左侧一级分组选择业务页面；点击分组仅展开收起，点击二级页面将全宽打开或复用页签。
          </Typography.Text>
          {catalog?.status === 'ready' && catalog.pages.length > 0 ? (
            <Space wrap>
              {catalog.pages.slice(0, 6).map((page) => (
                <Button
                  key={page.pageId}
                  onClick={() => workbench?.openUrl(`/xingyuan/${platformKey}${page.pattern}`)}
                >
                  {page.label}
                </Button>
              ))}
            </Space>
          ) : (
            item && (
              <Button type="primary" onClick={() => workbench?.openUrl(item.path)}>
                进入默认业务页
              </Button>
            )
          )}
        </Space>
      </Card>
    </div>
  )
}

const RetainedAuthorizedChild = ({ authorized, children }: PropsWithChildren<{ authorized: boolean }>) => {
  const [admitted, setAdmitted] = useState(authorized)
  if (authorized && !admitted) setAdmitted(true)
  return authorized || admitted ? children : null
}

const WorkbenchStageRouter = () => {
  const session = usePortalSession()
  const workbench = useOptionalWorkbenchNavigation()!
  const applications = usePortalApplications()
  const resolved = workbench.resolvedLocation

  const activePlatformKey =
    resolved.kind === 'app-workbench' || resolved.kind === 'app-page' ? resolved.platformKey : undefined
  const activeRouteIntent =
    resolved.kind === 'app-workbench' || resolved.kind === 'app-page' ? resolved.canonicalUrl : '/'

  const mountedApps = workbench.mountedApps
  const isAgentView = resolved.kind === 'agent'
  const effectiveMountedApps =
    isAgentView && !mountedApps.includes('yaoguang')
      ? [...mountedApps, 'yaoguang' as const]
      : mountedApps
  const hasSession = Boolean(session.identity && !session.pending)

  return (
    <PortalLayout>
      {resolved.kind === 'home' && <PortalHomePage allowedPlatformKeys={applications.isError ? [] : applications.data ?? []} scope={session.sessionKey} />}
      {isAgentView && <AgentPage hasSession={hasSession} />}
      {workbench.state.tabs.some(tab => tab.appId === 'portal' && tab.pageId === 'profile') && (
        <div key={session.sessionKey} style={resolved.kind === 'profile' ? undefined : { display: 'none' }}>
          <PortalProfilePage />
        </div>
      )}
      {resolved.kind === 'app-workbench' && applications.data?.includes(resolved.platformKey) && !applications.isError && workbench.catalogs[resolved.platformKey]?.status === 'ready' && <AppWorkbenchOverview platformKey={resolved.platformKey} />}
      {resolved.kind === 'not-found' && (
        <Result status="404" title="页面不存在" subTitle="请从左侧平台菜单进入页面。" />
      )}
      {activePlatformKey && !hasSession && (
        <Result
          status="info"
          title="登录后可在门户中打开平台"
          extra={standaloneEntry(activePlatformKey) && <a href={standaloneEntry(activePlatformKey)}>独立打开</a>}
        />
      )}
      {activePlatformKey && applications.isSuccess && !applications.data?.includes(activePlatformKey) && (
        <Result status="403" title="当前账号无权访问此应用" />
      )}
      {activePlatformKey && applications.isPending && <Result status="info" title="正在加载应用权限" />}
      {applications.isError && <Result status="error" title="应用权限加载失败"
        extra={<Button onClick={() => void applications.refetch()}>重试</Button>} />}
      {hasSession && !applications.isError && effectiveMountedApps.map((appKey) => {
        if (!isPlatformKey(appKey)) return null
        const authorized = applications.data?.includes(appKey) === true
        if (!authorized && !applications.expiredKeys?.includes(appKey)) return null
        const isCurrentAppPage = resolved.kind === 'app-page' && resolved.platformKey === appKey
        const isCurrentWorkbench = resolved.kind === 'app-workbench' && resolved.platformKey === appKey
        const isAgentYaoguang = isAgentView && appKey === 'yaoguang'
        const isWorkbenchPendingAuth = isCurrentWorkbench && workbench.catalogs[appKey]?.status !== 'ready'
        const isVisible = authorized && (isCurrentAppPage || isAgentYaoguang || isWorkbenchPendingAuth)
        const activeTabForApp =
          workbench.state.tabs.find((tab) => tab.appId === appKey && tab.tabKey === workbench.state.activeTabKey) ??
          workbench.state.tabs.find((tab) => tab.appId === appKey && !tab.isWorkbench)
        const targetPath = isAgentYaoguang
          ? '/xingyuan/yaoguang/assistant/knowledge'
          : isCurrentAppPage
            ? activeRouteIntent
            : activeTabForApp?.canonicalUrl ?? `/xingyuan/${appKey}/workbench`
        const childTabKey = isAgentYaoguang
          ? 'agent:knowledge'
          : isCurrentAppPage
            ? workbench.state.activeTabKey
            : undefined

        return (
          <RetainedAuthorizedChild key={`${session.epoch}:${appKey}`} authorized={authorized}>
            <div
              className={isAgentYaoguang ? 'portal-child-slot portal-child-slot-agent' : 'portal-child-slot'}
              style={isVisible ? { display: 'flex', flex: '1 1 0', minHeight: 0 } : { display: 'none' }}
              data-workbench-mounted-app={appKey}
              data-workbench-init-only={isCurrentWorkbench ? 'true' : undefined}
            >
              <AuthorizedChild
                platformKey={appKey}
                pathname={targetPath}
                identity={session.identity!}
                epoch={session.epoch}
                active={isVisible}
                activeTabKey={childTabKey}
                onCatalogUpdate={workbench.reportCatalog}
                onNavigationRequest={workbench.handleChildNavRequest}
                onPortReady={workbench.registerPort}
              />
            </div>
          </RetainedAuthorizedChild>
        )
      })}
    </PortalLayout>
  )
}

export const PortalRouter = () => {
  const existing = useOptionalWorkbenchNavigation()
  const routes = (
    <Routes>
      <Route path={PORTAL_CALLBACK_ROUTE} element={<OAuthCallbackPage />} />
      <Route path={PORTAL_CHILD_POPUP_ROUTE} element={<ChildOAuthPopupCallbackPage />} />
      <Route path="/standalone/:platformKey" element={<RequirePortalSession><StandaloneRedirectPage /></RequirePortalSession>} />
      <Route path="*" element={<PortalApplicationsBoundary>
        <RequirePortalSession><WorkbenchStageRouter /></RequirePortalSession>
      </PortalApplicationsBoundary>} />
    </Routes>
  )
  if (existing) {
    return routes
  }
  return <WorkbenchNavigationProvider>{routes}</WorkbenchNavigationProvider>
}
