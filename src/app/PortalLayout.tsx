import { AppstoreOutlined, CheckOutlined, GlobalOutlined, LoginOutlined, LogoutOutlined, MenuFoldOutlined, MenuUnfoldOutlined, UserOutlined } from '@ant-design/icons'
import { Alert, Button, Drawer, Dropdown, Grid, Input, Layout, Menu, message, Space, Tooltip, Typography } from 'antd'
import type { MenuProps } from 'antd'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PropsWithChildren } from 'react'
import { useLocation } from 'react-router-dom'
import type { AppPageDescriptor } from '@stellar-enclosure/stellar-enclosure-web-shared'
import {PortalApplicationsBoundary, usePortalApplications} from '../auth/portalApplications'
import { portalAuth, usePortalSession } from '../auth/portalAuth'
import { usePortalProfile } from '../auth/portalProfile'
import { tianshuLocale } from '../bridge/tianshuLocale'
import { standaloneEntry } from '../manifest/loader'
import type { PlatformKey } from '../manifest/types'
import { PORTAL_PLATFORM_ITEMS, type PortalPlatformItem } from '../pages/PortalHomePage'
import { resources } from '../permissions/resources'
import { ProfileAvatar } from '../pages/PortalProfilePage'
import {
  WorkbenchNavigationProvider,
  WorkbenchTabs,
  useOptionalWorkbenchNavigation,
  type AppCatalogEntry,
} from './workbench/WorkbenchTabs'
import { defaultAppTitle } from './workbench/workbenchRoutes'
import './portal.css'

const errors = {
  LOGIN_FAILED: '无法启动授权，请重新登录',
  CALLBACK_FAILED: '授权回调无效或已过期，请重新登录',
  LOGOUT_FAILED: '退出未完成，请重试',
} as const

const DOMAINS: readonly PortalPlatformItem['domain'][] = ['平台治理', '身份与权限', '知识与协作']

const languageName = (locale: string): string => {
  if (locale === 'zh-CN') return '简体中文'
  if (locale === 'en-US') return 'English'
  try { return new Intl.DisplayNames([locale], { type: 'language' }).of(locale) ?? locale }
  catch { return locale }
}

const buildAppSidebarItems = (
  platformKey: PlatformKey,
  catalog: AppCatalogEntry | undefined,
): NonNullable<MenuProps['items']> => {
  if (!catalog || catalog.status !== 'ready') return []
  const groups = new Map<string, { label: string; children: AppPageDescriptor[] }>()
  const ungrouped: AppPageDescriptor[] = []
  for (const page of catalog.pages) {
    if (page.pattern.split('/').some((segment) => segment.startsWith(':'))) continue
    if (page.groupKey) {
      const existing = groups.get(page.groupKey)
      if (existing) {
        existing.children.push(page)
      } else {
        groups.set(page.groupKey, { label: page.groupLabel ?? page.groupKey, children: [page] })
      }
    } else {
      ungrouped.push(page)
    }
  }
  const items: NonNullable<MenuProps['items']> = []
  for (const [groupKey, group] of groups.entries()) {
    items.push({
      key: `group:${groupKey}`,
      label: group.label,
      children: group.children.map((page) => ({
        key: `/xingyuan/${platformKey}${page.pattern}`,
        label: page.label,
      })),
    })
  }
  for (const page of ungrouped) {
    items.push({
      key: `/xingyuan/${platformKey}${page.pattern}`,
      label: page.label,
    })
  }
  return items
}

function PortalShellInner({ children }: PropsWithChildren) {
  const session = usePortalSession()
  const user = session.identity
  const profile = usePortalProfile()
  const applications = usePortalApplications()
  const location = useLocation()
  const screens = Grid.useBreakpoint()
  const workbench = useOptionalWorkbenchNavigation()!

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerSearch, setDrawerSearch] = useState('')
  const [siderCollapsed, setSiderCollapsed] = useState(false)
  const [openGroups, setOpenGroups] = useState<string[]>([])
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const launcherButtonRef = useRef<HTMLButtonElement>(null)
  const userMenuButtonRef = useRef<HTMLButtonElement>(null)
  const wasDrawerOpenRef = useRef(false)
  const language = useSyncExternalStore(tianshuLocale.subscribe, tianshuLocale.getSnapshot)
  const [languageMessage, languageMessageHolder] = message.useMessage()

  useEffect(() => {
    if (wasDrawerOpenRef.current && !drawerOpen) {
      launcherButtonRef.current?.focus()
    }
    wasDrawerOpenRef.current = drawerOpen
  }, [drawerOpen])

  useEffect(() => {
    if (!drawerOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [drawerOpen])

  const returnTo = location.pathname.startsWith('/auth/oidc/') ? '/' : location.pathname
  const signIn = (tenantId?: string) => {
    workbench.requestTenantOrLogoutReset(() => {
      void portalAuth.login(returnTo, tenantId)
    })
  }
  const signOut = () => { void portalAuth.logout() }
  const changeLanguage = async (locale: string) => {
    userMenuButtonRef.current?.focus()
    if (await tianshuLocale.select(locale) === 'failed') {
      void languageMessage.error('天枢语言切换失败，请重试')
    }
  }

  const tenantChoices = session.tenants
    .filter((id) => id !== session.tenantId)
    .map((id) => ({
      key: `tenant-${id}`,
      label: `切换到租户 ${id}`,
      disabled: session.pending,
      onClick: () => {
        workbench.requestTenantOrLogoutReset(() => {
          void (typeof portalAuth.switchTenant === 'function'
            ? portalAuth.switchTenant(id)
            : portalAuth.login(returnTo, id))
        })
      },
    }))

  const userMenuItems: MenuProps['items'] = user
    ? [
        { key: 'profile', label: '个人资料', icon: <UserOutlined />, onClick: () => workbench.openUrl('/profile') },
        {
          key: 'language',
          label: language.changing ? '正在切换语言…' : '语言',
          title: language.connecting ? '天枢语言包尚未就绪' : undefined,
          icon: <GlobalOutlined aria-hidden="true" />,
          disabled: language.changing || language.connecting,
          children: language.locales.map((locale) => ({
            key: `language:${locale}`,
            label: <span lang={locale}>{languageName(locale)}</span>,
            role: 'menuitemradio',
            'aria-checked': locale === language.locale,
            extra: locale === language.locale ? <CheckOutlined aria-hidden="true" /> : undefined,
            onClick: () => void changeLanguage(locale),
          })),
        },
        ...tenantChoices,
        { type: 'divider' },
        { key: 'logout', label: '退出登录', danger: true, icon: <LogoutOutlined />, onClick: signOut },
      ]
    : []

  const approvedPlatforms = useMemo(
    () =>
      PORTAL_PLATFORM_ITEMS.filter(
        (item) =>
          !applications.isError && applications.data?.includes(item.key) &&
          resources.some((resource) => resource.key === item.resourceKey && resource.access === 'PUBLIC') &&
          Boolean(standaloneEntry(item.key)),
      ),
    [applications.data, applications.isError],
  )

  const filteredByDomain = useMemo(() => {
    const keyword = drawerSearch.trim().toLowerCase()
    return DOMAINS.map((domain) => {
      const items = approvedPlatforms.filter((item) => {
        if (item.domain !== domain) return false
        if (!keyword) return true
        return (
          item.domain.toLowerCase().includes(keyword) ||
          item.appName.toLowerCase().includes(keyword) ||
          item.label.toLowerCase().includes(keyword) ||
          item.key.toLowerCase().includes(keyword)
        )
      })
      return { domain, items }
    }).filter((entry) => entry.items.length > 0)
  }, [approvedPlatforms, drawerSearch])

  const resolvedKind = workbench.resolvedLocation.kind
  const isNarrow = screens.md === false
  const showHomeRail = resolvedKind === 'home'
  const activeWorkbenchKey =
    resolvedKind === 'app-workbench' ? workbench.resolvedLocation.platformKey : undefined
  const showAppSidebar = resolvedKind === 'app-workbench' && activeWorkbenchKey !== undefined
  const isChildBusinessPage = resolvedKind === 'app-page' || location.pathname.startsWith('/xingyuan/') && !activeWorkbenchKey

  const activeCatalog = activeWorkbenchKey && applications.data?.includes(activeWorkbenchKey)
    ? workbench.catalogs[activeWorkbenchKey] : undefined
  const appSidebarItems = useMemo(
    () => (activeWorkbenchKey ? buildAppSidebarItems(activeWorkbenchKey, activeCatalog) : []),
    [activeWorkbenchKey, activeCatalog],
  )

  const handleOpenAppWorkbench = (platformKey: PlatformKey) => {
    setDrawerOpen(false)
    setDrawerSearch('')
    workbench.openUrl(`/xingyuan/${platformKey}/workbench`)
  }

  return (
    <div className="portal-layout">
      {languageMessageHolder}
      <Layout className="portal-shell">
        <header className="portal-brandbar">
          <div className="portal-brandbar-left">
            <Button
              ref={launcherButtonRef}
              type="text"
              icon={<AppstoreOutlined />}
              aria-label="应用目录"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
            />
            <img
              src={`${import.meta.env.BASE_URL}favicon.png`}
              alt="Stellar Enclosure"
              width={28}
              height={28}
              style={{ display: 'block', objectFit: 'contain' }}
            />
            <Typography.Text strong className="portal-brand-title">
              星垣工作台
            </Typography.Text>
          </div>
          <div className="portal-brandbar-right">
            {user ? (
              <Dropdown menu={{ items: userMenuItems, triggerSubMenuAction: 'click' }} trigger={['click']}
                placement="bottomRight" autoFocus open={userMenuOpen} onOpenChange={setUserMenuOpen}>
                <Button ref={userMenuButtonRef} type="text" aria-label="用户菜单" aria-haspopup="menu"
                  aria-expanded={userMenuOpen} icon={<ProfileAvatar url={profile.data?.avatarUrl} />}>
                  {profile.data?.displayName ?? user.displayName ?? user.username ?? '当前用户'}
                </Button>
              </Dropdown>
            ) : (
              <Button type="text" loading={session.pending} disabled={!session.tenantId}
                icon={<LoginOutlined aria-hidden="true" />} onClick={() => signIn()}>
                {session.pending ? '正在授权…' : '登录'}
              </Button>
            )}
          </div>
        </header>

        <WorkbenchTabs
          tabs={workbench.state.tabs}
          activeTabKey={workbench.state.activeTabKey}
          activeFixedEntry={workbench.state.activeFixedEntry}
          onSelectFixed={(entry) => workbench.openUrl(entry === 'agent' ? '/agent' : '/')}
          onSelectTab={(tab) => workbench.openUrl(tab.canonicalUrl)}
          onCloseTab={workbench.closeTab}
        />

        <Layout className="portal-stage-layout" hasSider={showHomeRail || showAppSidebar}>
          {showHomeRail && (
            <Layout.Sider
              width={isNarrow ? 44 : 54}
              collapsedWidth={isNarrow ? 44 : 54}
              theme="light"
              className="portal-home-rail"
              data-testid="portal-home-rail"
            >
              <Space direction="vertical" size={8} style={{ width: '100%', alignItems: 'center', paddingTop: 12 }}>
                {approvedPlatforms.map((item) => (
                  <Tooltip key={item.key} title={`${item.appName} · ${item.label}`} placement="right">
                    <Button
                      type="text"
                      size="small"
                      aria-label={`${item.appName} 工作台`}
                      onClick={() => workbench.openUrl(item.workbenchPath)}
                    >
                      {item.appName.slice(0, 1)}
                    </Button>
                  </Tooltip>
                ))}
              </Space>
            </Layout.Sider>
          )}

          {showAppSidebar && activeWorkbenchKey && (
            <Layout.Sider
              width={233}
              collapsedWidth={isNarrow ? 44 : 54}
              collapsed={isNarrow || siderCollapsed}
              theme="light"
              className="portal-app-sider"
              data-testid="portal-app-sider"
            >
              <div className="portal-app-sider-header">
                {!(isNarrow || siderCollapsed) && (
                  <Typography.Text strong>{defaultAppTitle(activeWorkbenchKey)}</Typography.Text>
                )}
                {!isNarrow && (
                  <Button
                    type="text"
                    size="small"
                    aria-label={siderCollapsed ? '展开菜单' : '收起菜单'}
                    icon={siderCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                    onClick={() => setSiderCollapsed((prev) => !prev)}
                  />
                )}
              </div>
              {activeCatalog?.status === 'ready' && appSidebarItems.length > 0 ? (
                <Menu
                  mode="inline"
                  aria-label={`${defaultAppTitle(activeWorkbenchKey)} 导航`}
                  items={appSidebarItems}
                  openKeys={openGroups}
                  onOpenChange={(keys) => setOpenGroups(keys as string[])}
                  onClick={({ key }) => {
                    if (key.startsWith('/xingyuan/')) {
                      workbench.openUrl(key)
                    }
                  }}
                />
              ) : (
                <div style={{ padding: 12 }}>
                  <Typography.Text type="secondary">
                    {activeCatalog?.status === 'denied'
                      ? '当前账号无权访问此应用'
                      : activeCatalog?.status === 'failed'
                        ? '应用目录加载失败'
                        : '正在加载应用菜单…'}
                  </Typography.Text>
                </div>
              )}
            </Layout.Sider>
          )}

          <Layout.Content
            className={`portal-stage-content${isChildBusinessPage ? ' portal-stage-content-full' : ''}`}
            style={{ padding: isChildBusinessPage ? 0 : undefined }}
          >
            <div className="portal-content">
              {session.error && <Alert type="error" showIcon title={errors[session.error]} />}
              {applications.isExpired && !applications.isError && (
                <Alert type="warning" showIcon title="应用权限已过期" action={
                  <Button onClick={() => void applications.refetch()} loading={applications.isFetching}>刷新应用权限</Button>
                } />
              )}
              {children}
            </div>
          </Layout.Content>
        </Layout>
      </Layout>

      <Drawer
        open={drawerOpen}
        placement="left"
        title="应用目录"
        width={340}
        onClose={() => setDrawerOpen(false)}
      >
        <Input
          aria-label="搜索应用或业务域"
          placeholder="搜索业务域或应用（如：平台治理、天枢）"
          value={drawerSearch}
          onChange={(event) => setDrawerSearch(event.target.value)}
          allowClear
          style={{ marginBottom: 16 }}
        />
        {applications.isPending ? (
          <Typography.Text role="status">正在加载应用权限…</Typography.Text>
        ) : applications.isError ? (
          <Alert type="error" title="应用权限加载失败" action={
            <Button onClick={() => void applications.refetch()} loading={applications.isFetching}>重试</Button>
          } />
        ) : applications.isExpired ? (
          <Alert type="warning" title="应用权限已过期" action={
            <Button onClick={() => void applications.refetch()} loading={applications.isFetching}>刷新应用权限</Button>
          } />
        ) : filteredByDomain.length === 0 ? (
          <Typography.Text type="secondary">{drawerSearch ? '没有匹配的应用或业务域' : '当前账号暂无可访问的应用'}</Typography.Text>
        ) : (
          <div role="menu" aria-label="应用业务域列表" className="portal-launcher-domains">
            {filteredByDomain.map((group) => (
              <div key={group.domain} className="portal-launcher-domain-group">
                <Typography.Text type="secondary" strong className="portal-launcher-domain-title">
                  {group.domain}
                </Typography.Text>
                <Space direction="vertical" style={{ width: '100%' }}>
                  {group.items.map((item) => (
                    <Button
                      key={item.key}
                      role="menuitem"
                      block
                      style={{ textAlign: 'left', justifyContent: 'space-between', display: 'flex' }}
                      onClick={() => handleOpenAppWorkbench(item.key)}
                    >
                      <span>{item.appName} · {item.label}</span>
                      <Typography.Text type="secondary">{item.domain}</Typography.Text>
                    </Button>
                  ))}
                </Space>
              </div>
            ))}
          </div>
        )}
      </Drawer>
    </div>
  )
}

export const PortalLayout = ({ children }: PropsWithChildren) => {
  const existing = useOptionalWorkbenchNavigation()
  const shell = <PortalApplicationsBoundary><PortalShellInner>{children}</PortalShellInner></PortalApplicationsBoundary>
  if (existing) return shell
  return (
    <WorkbenchNavigationProvider>
      {shell}
    </WorkbenchNavigationProvider>
  )
}
