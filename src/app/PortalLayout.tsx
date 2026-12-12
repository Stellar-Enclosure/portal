import {
  AppstoreOutlined,
  CheckOutlined,
  DownOutlined,
  GlobalOutlined,
  LoginOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  RightOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Alert, Button, Drawer, Dropdown, Grid, Input, Layout, Menu, message, Space, Tag, Typography } from 'antd'
import type { MenuProps } from 'antd'
import { useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { useLocation } from 'react-router-dom'
import type { AppPageDescriptor } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { PortalApplicationsBoundary, usePortalApplications } from '../auth/portalApplications'
import { portalAuth, usePortalSession } from '../auth/portalAuth'
import { usePortalProfile } from '../auth/portalProfile'
import { appDisplayName, bizDisplayName, usePortalLocale } from '../i18n/portalMessages'
import { standaloneEntry } from '../manifest/loader'
import type { PlatformKey } from '../manifest/types'
import { PORTAL_PLATFORM_ITEMS } from '../pages/PortalHomePage'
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

const languageName = (locale: string): string => {
  if (locale === 'zh-CN') return '简体中文'
  if (locale === 'en-US') return 'English'
  return locale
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
  const { locale, isEn, changing, locales, setLocale } = usePortalLocale()

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerSearch, setDrawerSearch] = useState('')
  const [collapsedBiz, setCollapsedBiz] = useState<Record<string, boolean>>({})
  const [siderCollapsed, setSiderCollapsed] = useState(false)
  const [openGroups, setOpenGroups] = useState<string[]>([])
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const launcherButtonRef = useRef<HTMLButtonElement>(null)
  const userMenuButtonRef = useRef<HTMLButtonElement>(null)
  const wasDrawerOpenRef = useRef(false)
  const [languageMessage, languageMessageHolder] = message.useMessage()

  const errors = isEn
    ? {
        LOGIN_FAILED: 'Unable to start sign-in, please try again',
        CALLBACK_FAILED: 'Sign-in callback expired, please sign in again',
        LOGOUT_FAILED: 'Sign-out incomplete, please retry',
      }
    : {
        LOGIN_FAILED: '无法启动授权，请重新登录',
        CALLBACK_FAILED: '授权回调无效或已过期，请重新登录',
        LOGOUT_FAILED: '退出未完成，请重试',
      }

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
  const signIn = () => {
    workbench.requestTenantOrLogoutReset(() => {
      void portalAuth.login(returnTo)
    })
  }
  const signOut = () => { void portalAuth.logout() }
  const changeLanguage = async (nextLocale: string) => {
    const normalized = nextLocale.toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
    if (await setLocale(normalized) === 'failed') {
      void languageMessage.error(isEn ? 'Language switch failed' : '语言切换失败，请重试')
    }
  }

  const userMenuItems: MenuProps['items'] = user
    ? [
        { key: 'profile', label: isEn ? 'Profile' : '个人资料', icon: <UserOutlined />, onClick: () => workbench.openUrl('/profile') },
        {
          key: 'language',
          label: changing ? (isEn ? 'Switching…' : '正在切换语言…') : (isEn ? 'Language' : '语言'),
          icon: <GlobalOutlined aria-hidden="true" />,
          disabled: changing,
          children: locales.map((loc) => ({
            key: `language:${loc}`,
            label: <span lang={loc}>{languageName(loc)}</span>,
            role: 'menuitemradio',
            'aria-checked': loc === locale,
            extra: loc === locale ? <CheckOutlined aria-hidden="true" /> : undefined,
            onClick: () => void changeLanguage(loc),
          })),
        },
        { type: 'divider' },
        { key: 'logout', label: isEn ? 'Sign Out' : '退出登录', danger: true, icon: <LogoutOutlined />, onClick: signOut },
      ]
    : []

  const approvedPlatforms = useMemo(() => {
    const backendCatalog = new Map(
      (session.me?.subscribedAppCatalog ?? []).map((entry) => [entry.appCode, entry]),
    )
    return PORTAL_PLATFORM_ITEMS.filter(
      (item) =>
        !applications.isError &&
        applications.data?.includes(item.key) &&
        resources.some((resource) => resource.key === item.resourceKey && resource.access === 'PUBLIC') &&
        Boolean(standaloneEntry(item.key)),
    ).map((item) => {
      const remote = backendCatalog.get(item.key)
      return {
        ...item,
        bizCode: remote?.bizCode || item.domain || 'ziwei',
        displayTitle: appDisplayName(item.key, remote?.appName || `${item.appName} · ${item.label}`, isEn),
      }
    })
  }, [applications.data, applications.isError, session.me?.subscribedAppCatalog, isEn])

  const filteredByBiz = useMemo(() => {
    const keyword = drawerSearch.trim().toLowerCase()
    const grouped = new Map<string, typeof approvedPlatforms>()
    for (const item of approvedPlatforms) {
      const bizLabel = bizDisplayName(item.bizCode, isEn)
      if (keyword) {
        const hit =
          item.bizCode.toLowerCase().includes(keyword) ||
          bizLabel.toLowerCase().includes(keyword) ||
          item.displayTitle.toLowerCase().includes(keyword) ||
          item.appName.toLowerCase().includes(keyword) ||
          item.key.toLowerCase().includes(keyword)
        if (!hit) continue
      }
      const list = grouped.get(item.bizCode) ?? []
      list.push(item)
      grouped.set(item.bizCode, list)
    }
    return Array.from(grouped.entries()).map(([bizCode, items]) => ({
      bizCode,
      bizLabel: bizDisplayName(bizCode, isEn),
      items,
    }))
  }, [approvedPlatforms, drawerSearch, isEn])

  const toggleBizGroup = (bizCode: string) => {
    setCollapsedBiz((prev) => ({ ...prev, [bizCode]: !prev[bizCode] }))
  }

  const resolvedKind = workbench.resolvedLocation.kind
  const isNarrow = screens.md === false
  const showHomeRail = resolvedKind === 'home'
  const activeWorkbenchKey =
    resolvedKind === 'app-workbench' ? workbench.resolvedLocation.platformKey : undefined
  const showAppSidebar = resolvedKind === 'app-workbench' && activeWorkbenchKey !== undefined
  const isChildBusinessPage = resolvedKind === 'app-page' || (location.pathname.startsWith('/xingyuan/') && !activeWorkbenchKey)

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
              aria-label={isEn ? 'Applications' : '应用目录'}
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
              {isEn ? 'Stellar Enclosure' : '星垣工作台'}
            </Typography.Text>
          </div>
          <div className="portal-brandbar-right">
            <Space size={4}>
              <Button
                type="text"
                size="small"
                icon={<GlobalOutlined />}
                onClick={() => void changeLanguage(isEn ? 'zh-CN' : 'en-US')}
              >
                {isEn ? '中文' : 'EN'}
              </Button>
              {user ? (
                <Dropdown menu={{ items: userMenuItems, triggerSubMenuAction: 'click' }} trigger={['click']}
                  placement="bottomRight" autoFocus open={userMenuOpen} onOpenChange={setUserMenuOpen}>
                  <Button ref={userMenuButtonRef} type="text" aria-label={isEn ? 'User menu' : '用户菜单'} aria-haspopup="menu"
                    aria-expanded={userMenuOpen} icon={<ProfileAvatar url={profile.data?.avatarUrl} />}>
                    {profile.data?.displayName ?? user.displayName ?? user.username ?? (isEn ? 'User' : '当前用户')}
                  </Button>
                </Dropdown>
              ) : (
                <Button type="text" loading={session.pending} disabled={!session.tenantId}
                  icon={<LoginOutlined aria-hidden="true" />} onClick={() => signIn()}>
                  {session.pending ? (isEn ? 'Signing in…' : '正在授权…') : (isEn ? 'Sign In' : '登录')}
                </Button>
              )}
            </Space>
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
            />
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
                    aria-label={siderCollapsed ? (isEn ? 'Expand menu' : '展开菜单') : (isEn ? 'Collapse menu' : '收起菜单')}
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
                      ? (isEn ? 'No permission for this app' : '当前账号无权访问此应用')
                      : activeCatalog?.status === 'failed'
                        ? (isEn ? 'Failed to load menu' : '应用目录加载失败')
                        : (isEn ? 'Loading menu…' : '正在加载应用菜单…')}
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
                <Alert type="warning" showIcon title={isEn ? 'Application permissions expired' : '应用权限已过期'} action={
                  <Button onClick={() => void applications.refetch()} loading={applications.isFetching}>
                    {isEn ? 'Refresh' : '刷新应用权限'}
                  </Button>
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
        title={isEn ? 'Applications' : '应用目录'}
        width={340}
        onClose={() => setDrawerOpen(false)}
      >
        <Input
          aria-label={isEn ? 'Search business domains or apps' : '搜索应用或业务域'}
          placeholder={isEn ? 'Search biz or app (e.g. ziwei, tianquan)' : '搜索业务域或应用（如：ziwei、天权）'}
          value={drawerSearch}
          onChange={(event) => setDrawerSearch(event.target.value)}
          allowClear
          style={{ marginBottom: 16 }}
        />
        {applications.isPending ? (
          <Typography.Text role="status">{isEn ? 'Loading applications…' : '正在加载应用权限…'}</Typography.Text>
        ) : applications.isError ? (
          <Alert type="error" title={isEn ? 'Failed to load applications' : '应用权限加载失败'} action={
            <Button onClick={() => void applications.refetch()} loading={applications.isFetching}>
              {isEn ? 'Retry' : '重试'}
            </Button>
          } />
        ) : applications.isExpired ? (
          <Alert type="warning" title={isEn ? 'Application permissions expired' : '应用权限已过期'} action={
            <Button onClick={() => void applications.refetch()} loading={applications.isFetching}>
              {isEn ? 'Refresh' : '刷新应用权限'}
            </Button>
          } />
        ) : filteredByBiz.length === 0 ? (
          <Typography.Text type="secondary">
            {drawerSearch
              ? (isEn ? 'No matching applications' : '没有匹配的应用或业务域')
              : (isEn ? 'No subscribed applications' : '当前账号暂无可访问的应用')}
          </Typography.Text>
        ) : (
          <div role="menu" aria-label={isEn ? 'Application domains' : '应用业务域列表'} className="portal-launcher-domains">
            {filteredByBiz.map((group) => {
              const isCollapsed = !drawerSearch.trim() && Boolean(collapsedBiz[group.bizCode])
              return (
                <div key={group.bizCode} className="portal-launcher-domain-group">
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleBizGroup(group.bizCode)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 6px',
                      marginBottom: isCollapsed ? 0 : 8,
                      border: 'none',
                      borderRadius: 8,
                      background: 'transparent',
                      cursor: 'pointer',
                      color: '#334155',
                      fontWeight: 600,
                      fontSize: 13,
                    }}
                  >
                    <Space size={8}>
                      {isCollapsed ? <RightOutlined style={{ fontSize: 11 }} /> : <DownOutlined style={{ fontSize: 11 }} />}
                      <span>{group.bizLabel}</span>
                    </Space>
                    <Tag style={{ margin: 0 }}>{group.items.length}</Tag>
                  </button>
                  {!isCollapsed && (
                    <Space direction="vertical" style={{ width: '100%', paddingLeft: 6 }}>
                      {group.items.map((item) => (
                        <Button
                          key={item.key}
                          role="menuitem"
                          block
                          style={{ textAlign: 'left', justifyContent: 'space-between', display: 'flex' }}
                          onClick={() => handleOpenAppWorkbench(item.key)}
                        >
                          <span>{item.displayTitle}</span>
                        </Button>
                      ))}
                    </Space>
                  )}
                </div>
              )
            })}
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
