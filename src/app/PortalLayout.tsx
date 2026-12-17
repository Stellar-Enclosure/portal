import {
  AppstoreOutlined,
  CheckOutlined,
  CloseOutlined,
  GlobalOutlined,
  LoginOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  RightOutlined,
  SearchOutlined,
  StarFilled,
  StarOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Drawer, Dropdown, Empty, Grid, Input, Layout, Menu, message, Tag, Tooltip, Typography } from 'antd'
import type { MenuProps } from 'antd'
import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { useLocation } from 'react-router-dom'
import type { AppPageDescriptor } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { PortalApplicationsBoundary, usePortalApplications } from '../auth/portalApplications'
import {
  portalAuth,
  usePortalSession,
  type PortalWorkspaceData,
  type WorkspacePageItem,
} from '../auth/portalAuth'
import { hasPortalPagePermission } from '../auth/portalPermissions'
import { usePortalProfile } from '../auth/portalProfile'
import {
  appBrandName,
  appDescription,
  appDisplayName,
  appShortTitle,
  bizDisplayName,
  localizeGroupLabel,
  localizePageTitle,
  usePortalLocale,
} from '../i18n/portalMessages'
import { standaloneEntry } from '../manifest/loader'
import { isPlatformKey, type PlatformKey } from '../manifest/types'
import { PORTAL_PLATFORM_ITEMS } from '../pages/PortalHomePage'
import { resources } from '../permissions/resources'
import { ProfileAvatar } from '../pages/PortalProfilePage'
import { PortalInboxBell } from './PortalInboxBell'
import {
  WorkbenchNavigationProvider,
  WorkbenchTabs,
  useOptionalWorkbenchNavigation,
  type AppCatalogEntry,
} from './workbench/WorkbenchTabs'
import type { WorkbenchTab } from './workbench/workbenchNavigation'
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
  isEn: boolean,
): NonNullable<MenuProps['items']> => {
  if (!catalog || catalog.status !== 'ready') return []
  const groups = new Map<string, { label: string; children: AppPageDescriptor[] }>()
  const ungrouped: AppPageDescriptor[] = []
  for (const page of catalog.pages) {
    if (
      page.pattern.split('/').some((segment) => segment.startsWith(':')) ||
      (!page.groupKey && page.pattern.endsWith('/new'))
    ) {
      continue
    }
    if (page.groupKey) {
      const existing = groups.get(page.groupKey)
      if (existing) {
        existing.children.push(page)
      } else {
        groups.set(page.groupKey, {
          label: localizeGroupLabel(page.groupLabel ?? page.groupKey, isEn),
          children: [page],
        })
      }
    } else {
      ungrouped.push(page)
    }
  }
  const items: NonNullable<MenuProps['items']> = []
  for (const page of ungrouped) {
    items.push({
      key: `/xingyuan/${platformKey}${page.pattern}`,
      label: localizePageTitle(page.pageId, page.label, isEn),
    })
  }
  for (const [groupKey, group] of groups.entries()) {
    items.push({
      key: `group:${groupKey}`,
      label: group.label,
      children: group.children.map((page) => ({
        key: `/xingyuan/${platformKey}${page.pattern}`,
        label: localizePageTitle(page.pageId, page.label, isEn),
      })),
    })
  }
  return items
}

interface LauncherPageNode {
  readonly appCode: PlatformKey
  readonly appTitle: string
  readonly pageCode: string
  readonly pageTitle: string
  readonly rawTitle: string
  readonly groupLabel: string
  readonly rawGroupLabel: string
  readonly pageUrl: string
}

function PortalShellInner({ children }: PropsWithChildren) {
  const session = usePortalSession()
  const user = session.identity
  const profile = usePortalProfile()
  const applications = usePortalApplications()
  const location = useLocation()
  const screens = Grid.useBreakpoint()
  const workbench = useOptionalWorkbenchNavigation()!
  const qc = useQueryClient()
  const { locale, isEn, changing, locales, setLocale } = usePortalLocale()

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerSearch, setDrawerSearch] = useState('')
  const [activeLauncherNav, setActiveLauncherNav] = useState<'mine' | PlatformKey>('mine')
  const [activeAnchor, setActiveAnchor] = useState<'favorites' | 'recents'>('favorites')
  const [siderCollapsed, setSiderCollapsed] = useState(false)
  const [openGroups, setOpenGroups] = useState<string[]>([])
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const launcherButtonRef = useRef<HTMLButtonElement>(null)
  const userMenuButtonRef = useRef<HTMLButtonElement>(null)
  const favSectionRef = useRef<HTMLDivElement>(null)
  const recentSectionRef = useRef<HTMLDivElement>(null)
  const wasDrawerOpenRef = useRef(false)
  const lastRecordedRecentRef = useRef<string>('')
  const [languageMessage, languageMessageHolder] = message.useMessage()

  const hasWorkspaceApi = typeof (portalAuth as Partial<typeof portalAuth>).loadWorkspace === 'function'

  const workspaceQ = useQuery<PortalWorkspaceData>({
    queryKey: ['portal-workspace', session.sessionKey],
    enabled: Boolean(user && !session.pending && hasWorkspaceApi),
    queryFn: ({ signal }) => portalAuth.loadWorkspace(signal),
    staleTime: 30_000,
  })

  const toggleStarMut = useMutation({
    mutationFn: async (item: {
      starred: boolean
      pageUrl: string
      appCode: string
      pageCode?: string
      pageTitle: string
      groupLabel?: string
    }) => {
      if (!hasWorkspaceApi) return []
      if (item.starred) {
        return portalAuth.removeFavorite(item.pageUrl)
      }
      return portalAuth.addFavorite({
        pageUrl: item.pageUrl,
        appCode: item.appCode,
        pageCode: item.pageCode,
        pageTitle: item.pageTitle,
        groupLabel: item.groupLabel,
      })
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['portal-workspace'] })
    },
  })

  const recordRecentMut = useMutation({
    mutationFn: async (item: {
      pageUrl: string
      appCode: string
      pageCode?: string
      pageTitle: string
      groupLabel?: string
    }) => {
      if (typeof (portalAuth as Partial<typeof portalAuth>).recordRecent !== 'function') return []
      return portalAuth.recordRecent(item)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['portal-workspace'] })
    },
  })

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
    const onOpenLauncher = (evt: Event) => {
      const detail = (evt as CustomEvent<{ nav?: 'mine' | PlatformKey }>).detail
      if (detail?.nav) {
        setActiveLauncherNav(detail.nav)
      }
      setDrawerOpen(true)
    }
    window.addEventListener('stellar:open-app-launcher', onOpenLauncher)
    return () => window.removeEventListener('stellar:open-app-launcher', onOpenLauncher)
  }, [])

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
      void languageMessage.error(isEn ? 'TianShu language switch failed, please retry' : '天枢语言切换失败，请重试')
    }
  }

  const canViewProfile = hasPortalPagePermission(session.me, 'portal.page.profile')
  const userMenuItems: MenuProps['items'] = user
    ? [
        ...(canViewProfile
          ? [{ key: 'profile', label: isEn ? 'Profile' : '个人资料', icon: <UserOutlined />, onClick: () => workbench.openUrl('/profile') }]
          : []),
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
    const allowedSet = new Set(applications.data ?? [])
    const items: Array<{
      key: PlatformKey
      appName: string
      bizCode: string
      displayTitle: string
      shortTitle: string
      description: string
      workbenchPath: string
    }> = []

    for (const item of PORTAL_PLATFORM_ITEMS) {
      if (
        !applications.isError &&
        allowedSet.has(item.key) &&
        resources.some((resource) => resource.key === item.resourceKey && resource.access === 'PUBLIC') &&
        Boolean(standaloneEntry(item.key))
      ) {
        const remote = backendCatalog.get(item.key)
        items.push({
          key: item.key,
          appName: item.appName,
          bizCode: remote?.bizCode || item.domain || 'ziwei',
          displayTitle: appDisplayName(item.key, remote?.appName || `${item.appName} · ${item.label}`, isEn),
          shortTitle: appShortTitle(item.key, item.label, isEn),
          description: appDescription(item.key, isEn),
          workbenchPath: item.workbenchPath,
        })
      }
    }
    // Preserve compatibility with legacy platform keys in unit tests if returned by loadApplications
    for (const key of allowedSet) {
      if (items.some((x) => x.key === key)) continue
      if (!standaloneEntry(key)) continue
      items.push({
        key,
        appName: defaultAppTitle(key),
        bizCode: 'ziwei',
        displayTitle: appDisplayName(key, defaultAppTitle(key), isEn),
        shortTitle: appShortTitle(key, defaultAppTitle(key), isEn),
        description: appDescription(key, isEn),
        workbenchPath: `/xingyuan/${key}/workbench`,
      })
    }
    return items
  }, [applications.data, applications.isError, session.me?.subscribedAppCatalog, isEn])

  // Merge backend static workspace pages with live mounted Wujie child catalogs
  const pagesByApp = useMemo(() => {
    const map = new Map<PlatformKey, LauncherPageNode[]>()
    const titleByApp = new Map(approvedPlatforms.map((p) => [p.key, p.displayTitle]))
    const wsApps = workspaceQ.data?.apps ?? []

    for (const app of wsApps) {
      if (!isPlatformKey(app.appCode)) continue
      if (!titleByApp.has(app.appCode)) continue
      const appTitle = titleByApp.get(app.appCode) ?? app.appName
      const nodes: LauncherPageNode[] = app.pages.map((p: WorkspacePageItem) => ({
        appCode: app.appCode as PlatformKey,
        appTitle,
        pageCode: p.pageCode,
        pageTitle: localizePageTitle(p.pageCode, p.title, isEn),
        rawTitle: p.title,
        groupLabel: localizeGroupLabel(p.groupLabel, isEn) || appTitle,
        rawGroupLabel: p.groupLabel || appTitle,
        pageUrl: p.pageUrl,
      }))
      map.set(app.appCode, nodes)
    }

    for (const platform of approvedPlatforms) {
      const liveCat = workbench.catalogs[platform.key]
      if (!liveCat || liveCat.status !== 'ready') continue
      const existing = map.get(platform.key) ?? []
      const seenUrls = new Set(existing.map((e) => e.pageUrl))
      const merged = [...existing]
      for (const p of liveCat.pages) {
        if (p.pattern.split('/').some((seg) => seg.startsWith(':'))) continue
        const pageUrl = `/xingyuan/${platform.key}${p.pattern}`
        if (seenUrls.has(pageUrl)) continue
        seenUrls.add(pageUrl)
        merged.push({
          appCode: platform.key,
          appTitle: platform.displayTitle,
          pageCode: p.pageId,
          pageTitle: localizePageTitle(p.pageId, p.label, isEn),
          rawTitle: p.label,
          groupLabel: localizeGroupLabel(p.groupLabel, isEn) || platform.displayTitle,
          rawGroupLabel: p.groupLabel || platform.displayTitle,
          pageUrl,
        })
      }
      map.set(platform.key, merged)
    }
    return map
  }, [approvedPlatforms, workspaceQ.data?.apps, workbench.catalogs, isEn])

  const pageMetaByUrl = useMemo(() => {
    const idx = new Map<string, LauncherPageNode>()
    for (const list of pagesByApp.values()) {
      for (const node of list) {
        idx.set(node.pageUrl, node)
      }
    }
    return idx
  }, [pagesByApp])

  const MAX_WORKSPACE_FAVORITES = 12
  const MAX_WORKSPACE_RECENTS = 12

  const visibleFavorites = useMemo(
    () => (workspaceQ.data?.favorites ?? []).slice(0, MAX_WORKSPACE_FAVORITES),
    [workspaceQ.data?.favorites],
  )
  const visibleRecents = useMemo(
    () => (workspaceQ.data?.recents ?? []).slice(0, MAX_WORKSPACE_RECENTS),
    [workspaceQ.data?.recents],
  )

  const starredUrlSet = useMemo(
    () => new Set(visibleFavorites.map((f) => f.pageUrl)),
    [visibleFavorites],
  )

  // Auto-record recent page/workbench visits whenever user navigates to a workbench or business sub-page
  const { mutate: recordRecentMutate } = recordRecentMut
  useEffect(() => {
    if (!user || session.pending) return
    const loc = workbench.resolvedLocation
    if (loc.kind === 'app-workbench') {
      const plainUrl = `/xingyuan/${loc.platformKey}/workbench`
      const dedupeKey = `${session.sessionKey}|${plainUrl}`
      if (lastRecordedRecentRef.current === dedupeKey) return
      lastRecordedRecentRef.current = dedupeKey
      recordRecentMutate({
        pageUrl: plainUrl,
        appCode: loc.platformKey,
        pageCode: `${loc.platformKey}.workbench`,
        pageTitle: appBrandName(loc.platformKey, defaultAppTitle(loc.platformKey), isEn),
        groupLabel: isEn ? 'App Workbench' : '应用工作台',
      })
      return
    }
    if (loc.kind !== 'app-page') return
    if (loc.target.path.split('/').some((seg) => seg.startsWith(':'))) return
    const plainUrl = `/xingyuan/${loc.platformKey}${loc.target.path}`
    const meta = pageMetaByUrl.get(plainUrl)
    const activeTab = workbench.state.tabs.find((t) => t.tabKey === loc.tabKey)
    const resolvedTitle = meta?.pageTitle || loc.descriptor?.label || activeTab?.title
    if (!resolvedTitle || resolvedTitle.startsWith('/')) return

    const dedupeKey = `${session.sessionKey}|${plainUrl}`
    if (lastRecordedRecentRef.current === dedupeKey) return
    lastRecordedRecentRef.current = dedupeKey

    recordRecentMutate({
      pageUrl: plainUrl,
      appCode: loc.platformKey,
      pageCode: meta?.pageCode || loc.pageId,
      pageTitle: resolvedTitle,
      groupLabel: meta?.groupLabel || loc.descriptor?.groupLabel || defaultAppTitle(loc.platformKey),
    })
  }, [
    user,
    session.pending,
    session.sessionKey,
    workbench.resolvedLocation,
    workbench.state.tabs,
    pageMetaByUrl,
    recordRecentMutate,
    isEn,
  ])

  const handleToggleStar = useCallback(
    (node: { pageUrl: string; appCode: string; pageCode?: string; pageTitle: string; groupLabel?: string }) => {
      toggleStarMut.mutate({
        starred: starredUrlSet.has(node.pageUrl),
        ...node,
      })
    },
    [starredUrlSet, toggleStarMut],
  )

  const handleToggleStarTab = useCallback(
    (tab: WorkbenchTab) => {
      if (tab.isWorkbench && isPlatformKey(tab.appId)) {
        handleToggleStar({
          pageUrl: `/xingyuan/${tab.appId}/workbench`,
          appCode: tab.appId,
          pageCode: `${tab.appId}.workbench`,
          pageTitle: appBrandName(tab.appId, tab.title, isEn),
          groupLabel: isEn ? 'App Workbench' : '应用工作台',
        })
        return
      }
      const plainUrl = tab.canonicalUrl.split('?')[0] ?? tab.canonicalUrl
      const meta = pageMetaByUrl.get(plainUrl)
      handleToggleStar({
        pageUrl: plainUrl,
        appCode: tab.appId,
        pageCode: meta?.pageCode || tab.pageId,
        pageTitle: meta?.pageTitle || tab.title,
        groupLabel: meta?.groupLabel || (isPlatformKey(tab.appId) ? defaultAppTitle(tab.appId) : ''),
      })
    },
    [pageMetaByUrl, handleToggleStar, isEn],
  )

  const platformsByBiz = useMemo(() => {
    const grouped = new Map<string, typeof approvedPlatforms>()
    for (const item of approvedPlatforms) {
      const list = grouped.get(item.bizCode) ?? []
      list.push(item)
      grouped.set(item.bizCode, list)
    }
    return Array.from(grouped.entries()).map(([bizCode, items]) => ({
      bizCode,
      bizLabel: bizDisplayName(bizCode, isEn),
      items,
    }))
  }, [approvedPlatforms, isEn])

  const searchResultsByApp = useMemo(() => {
    const kw = drawerSearch.trim().toLowerCase()
    if (!kw) return []
    const results: Array<{
      platform: (typeof approvedPlatforms)[number]
      pages: LauncherPageNode[]
    }> = []
    for (const platform of approvedPlatforms) {
      const appPages = pagesByApp.get(platform.key) ?? []
      const appHit =
        platform.displayTitle.toLowerCase().includes(kw) ||
        platform.appName.toLowerCase().includes(kw) ||
        platform.key.toLowerCase().includes(kw) ||
        platform.bizCode.toLowerCase().includes(kw)
      const matchedPages = appHit
        ? appPages
        : appPages.filter(
            (p) =>
              p.pageTitle.toLowerCase().includes(kw) ||
              p.rawTitle.toLowerCase().includes(kw) ||
              p.groupLabel.toLowerCase().includes(kw) ||
              p.rawGroupLabel.toLowerCase().includes(kw) ||
              p.pageCode.toLowerCase().includes(kw),
          )
      if (appHit || matchedPages.length > 0) {
        results.push({ platform, pages: matchedPages })
      }
    }
    return results
  }, [drawerSearch, approvedPlatforms, pagesByApp])

  const selectedApp = useMemo(
    () => (activeLauncherNav === 'mine' ? undefined : approvedPlatforms.find((p) => p.key === activeLauncherNav)),
    [activeLauncherNav, approvedPlatforms],
  )

  const selectedAppGroups = useMemo(() => {
    if (!selectedApp) return []
    const pages = pagesByApp.get(selectedApp.key) ?? []
    const grouped = new Map<string, LauncherPageNode[]>()
    for (const p of pages) {
      const g = p.groupLabel || selectedApp.displayTitle
      const list = grouped.get(g) ?? []
      list.push(p)
      grouped.set(g, list)
    }
    return Array.from(grouped.entries()).map(([groupLabel, items]) => ({ groupLabel, items }))
  }, [selectedApp, pagesByApp])

  const resolvedKind = workbench.resolvedLocation.kind
  const isNarrow = screens.md === false
  const showHomeRail = resolvedKind === 'home'
  const activeWorkbenchKey =
    resolvedKind === 'app-workbench' ? workbench.resolvedLocation.platformKey : undefined
  const showAppSidebar = resolvedKind === 'app-workbench' && activeWorkbenchKey !== undefined
  const isChildBusinessPage =
    resolvedKind === 'app-page' ||
    activeWorkbenchKey === 'tianxuan' ||
    activeWorkbenchKey === 'chuanshe' ||
    activeWorkbenchKey === 'zongren' ||
    activeWorkbenchKey === 'bodu' ||
    activeWorkbenchKey === 'liesi' ||
    (location.pathname.startsWith('/xingyuan/') && !activeWorkbenchKey)

  const activeCatalog = activeWorkbenchKey && applications.data?.includes(activeWorkbenchKey)
    ? workbench.catalogs[activeWorkbenchKey] : undefined
  const appSidebarItems = useMemo(
    () => (activeWorkbenchKey ? buildAppSidebarItems(activeWorkbenchKey, activeCatalog, isEn) : []),
    [activeWorkbenchKey, activeCatalog, isEn],
  )

  const handleOpenPageUrl = (url: string) => {
    setDrawerOpen(false)
    setDrawerSearch('')
    workbench.openUrl(url)
  }

  const handleOpenAppWorkbench = (platformKey: PlatformKey) => {
    handleOpenPageUrl(`/xingyuan/${platformKey}/workbench`)
  }

  const renderPageCell = (item: {
    pageUrl: string
    appCode: string
    pageCode?: string
    pageTitle: string
    groupLabel?: string
    appNameHint?: string
  }) => {
    const isStarred = starredUrlSet.has(item.pageUrl)
    const tip = [item.appNameHint, item.groupLabel, item.pageTitle].filter(Boolean).join(' · ')
    return (
      <div key={item.pageUrl} className="portal-launcher-page-cell">
        <Tooltip title={tip} mouseEnterDelay={0.5}>
          <button
            type="button"
            className="portal-launcher-page-link"
            onClick={() => handleOpenPageUrl(item.pageUrl)}
          >
            {item.pageTitle}
          </button>
        </Tooltip>
        <Tooltip title={isStarred ? (isEn ? 'Remove star' : '取消收藏') : (isEn ? 'Star page' : '收藏至快捷入口')}>
          <button
            type="button"
            aria-label={isStarred ? (isEn ? `Unstar ${item.pageTitle}` : `取消收藏 ${item.pageTitle}`) : (isEn ? `Star ${item.pageTitle}` : `收藏 ${item.pageTitle}`)}
            className={`portal-launcher-star-btn${isStarred ? ' portal-launcher-star-btn-active' : ''}`}
            onClick={(e) => {
              e.stopPropagation()
              handleToggleStar(item)
            }}
          >
            {isStarred ? <StarFilled /> : <StarOutlined />}
          </button>
        </Tooltip>
      </div>
    )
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
            {user && (
              <PortalInboxBell
                key={`${session.tenantId ?? '1'}:${user.subject ?? user.username ?? 'user'}`}
                userKey={`${session.tenantId ?? '1'}:${user.subject ?? user.username ?? 'user'}`}
                isEn={isEn}
                onOpenUrl={(url) => workbench.openUrl(url)}
              />
            )}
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
          </div>
        </header>

        <WorkbenchTabs
          tabs={workbench.state.tabs}
          activeTabKey={workbench.state.activeTabKey}
          activeFixedEntry={workbench.state.activeFixedEntry}
          starredUrls={starredUrlSet}
          onSelectFixed={(entry) => workbench.openUrl(entry === 'agent' ? '/agent' : '/')}
          onSelectTab={(tab) => workbench.openUrl(tab.canonicalUrl)}
          onCloseTab={workbench.closeTab}
          onToggleStarTab={user ? handleToggleStarTab : undefined}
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
              width={264}
              collapsedWidth={isNarrow ? 44 : 54}
              collapsed={isNarrow || siderCollapsed}
              theme="light"
              className="portal-app-sider"
              data-testid="portal-app-sider"
            >
              <div className="portal-app-sider-header">
                {!(isNarrow || siderCollapsed) && (
                  <Typography.Text strong style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
                    {appBrandName(activeWorkbenchKey, defaultAppTitle(activeWorkbenchKey), isEn)}
                  </Typography.Text>
                )}
                {!isNarrow && (
                  <Button
                    type="text"
                    size="small"
                    style={{ flexShrink: 0 }}
                    aria-label={siderCollapsed ? (isEn ? 'Expand menu' : '展开菜单') : (isEn ? 'Collapse menu' : '收起菜单')}
                    icon={siderCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                    onClick={() => setSiderCollapsed((prev) => !prev)}
                  />
                )}
              </div>
              {activeCatalog?.status === 'ready' && appSidebarItems.length > 0 ? (
                <Menu
                  mode="inline"
                  aria-label={
                    isEn
                      ? `${appShortTitle(activeWorkbenchKey, defaultAppTitle(activeWorkbenchKey), true)} navigation`
                      : `${defaultAppTitle(activeWorkbenchKey)} 导航`
                  }
                  items={appSidebarItems}
                  selectedKeys={
                    activeWorkbenchKey === 'tianxuan'
                      ? ['/xingyuan/tianxuan/dashboard']
                      : activeWorkbenchKey === 'chuanshe' || activeWorkbenchKey === 'zongren' || activeWorkbenchKey === 'bodu' || activeWorkbenchKey === 'liesi'
                        ? [`/xingyuan/${activeWorkbenchKey}/overview`]
                        : []
                  }
                  openKeys={openGroups}
                  onOpenChange={(keys) => setOpenGroups(keys as string[])}
                  onClick={({ key }) => {
                    if (activeWorkbenchKey === 'tianxuan' && key === '/xingyuan/tianxuan/dashboard') {
                      workbench.openUrl('/xingyuan/tianxuan/workbench')
                      return
                    }
                    if (
                      (activeWorkbenchKey === 'chuanshe' || activeWorkbenchKey === 'zongren' || activeWorkbenchKey === 'bodu' || activeWorkbenchKey === 'liesi') &&
                      key === `/xingyuan/${activeWorkbenchKey}/overview`
                    ) {
                      workbench.openUrl(`/xingyuan/${activeWorkbenchKey}/workbench`)
                      return
                    }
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
        closable={false}
        styles={{
          wrapper: { width: 'min(1180px, 95vw)' },
          header: { display: 'none' },
          body: { padding: 0, overflow: 'hidden' },
        }}
        onClose={() => setDrawerOpen(false)}
      >
        <div className="portal-launcher-shell">
          <div className="portal-launcher-topbar">
            <Input
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              aria-label={isEn ? 'Search applications or pages' : '搜索应用或业务域'}
              placeholder={isEn ? 'Search application or page…' : '请输入应用或功能页面名称（如：职员管理、企业公告、配置项）'}
              value={drawerSearch}
              onChange={(event) => setDrawerSearch(event.target.value)}
              allowClear
              style={{ maxWidth: 380 }}
            />
            <Button
              type="text"
              icon={<CloseOutlined />}
              aria-label={isEn ? 'Close launcher' : '关闭应用清单'}
              onClick={() => setDrawerOpen(false)}
            />
          </div>

          {applications.isPending ? (
            <div style={{ padding: 24 }}>
              <Typography.Text role="status">{isEn ? 'Loading applications…' : '正在加载应用权限…'}</Typography.Text>
            </div>
          ) : applications.isError ? (
            <div style={{ padding: 24 }}>
              <Alert type="error" title={isEn ? 'Failed to load applications' : '应用权限加载失败'} action={
                <Button onClick={() => void applications.refetch()} loading={applications.isFetching}>
                  {isEn ? 'Retry' : '重试'}
                </Button>
              } />
            </div>
          ) : applications.isExpired ? (
            <div style={{ padding: 24 }}>
              <Alert type="warning" title={isEn ? 'Application permissions expired' : '应用权限已过期'} action={
                <Button onClick={() => void applications.refetch()} loading={applications.isFetching}>
                  {isEn ? 'Refresh' : '刷新应用权限'}
                </Button>
              } />
            </div>
          ) : (
            <div className="portal-launcher-body">
              <nav
                role="menu"
                aria-label={isEn ? 'Application domains' : '应用业务域列表'}
                className="portal-launcher-rail"
              >
                <button
                  type="button"
                  role="menuitem"
                  className={`portal-launcher-nav-btn portal-launcher-nav-btn-solo${!drawerSearch.trim() && activeLauncherNav === 'mine' ? ' portal-launcher-nav-btn-active' : ''}`}
                  onClick={() => {
                    setDrawerSearch('')
                    setActiveLauncherNav('mine')
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <UserOutlined />
                    <span>{isEn ? 'My Workspace' : '我的'}</span>
                  </span>
                </button>

                {platformsByBiz.map((group) => (
                  <div key={group.bizCode} className="portal-launcher-rail-group">
                    <div className="portal-launcher-rail-divider">{group.bizLabel}</div>
                    {group.items.map((item) => {
                      const appPages = pagesByApp.get(item.key) ?? []
                      const isActive = !drawerSearch.trim() && activeLauncherNav === item.key
                      const sepIdx = item.displayTitle.indexOf(' · ')
                      const titleHead = sepIdx >= 0 ? item.displayTitle.slice(0, sepIdx) : item.displayTitle
                      const titleSub = sepIdx >= 0 ? item.displayTitle.slice(sepIdx + 3) : ''
                      return (
                        <div
                          key={item.key}
                          className={`portal-launcher-nav-row${isActive ? ' portal-launcher-nav-row-active' : ''}`}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            aria-label={item.displayTitle}
                            className={`portal-launcher-nav-btn${isActive ? ' portal-launcher-nav-btn-active' : ''}`}
                            onClick={() => {
                              setDrawerSearch('')
                              if (appPages.length > 0 || hasWorkspaceApi) {
                                setActiveLauncherNav(item.key)
                              } else {
                                handleOpenAppWorkbench(item.key)
                              }
                            }}
                          >
                            <span className="portal-launcher-nav-label">
                              <span className="portal-launcher-nav-name">{titleHead}</span>
                              {titleSub && <span className="portal-launcher-nav-sub">{titleSub}</span>}
                            </span>
                            <RightOutlined className="portal-launcher-nav-chevron" />
                          </button>
                          <button
                            type="button"
                            className="portal-launcher-open-wb-btn"
                            aria-label={isEn ? `Open Workbench: ${item.displayTitle}` : `打开工作台: ${item.displayTitle}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenAppWorkbench(item.key)
                            }}
                          >
                            {isEn ? 'Open Workbench' : '打开工作台'}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </nav>

              <div className="portal-launcher-main">
                {drawerSearch.trim() ? (
                  <div className="portal-launcher-sections">
                    {searchResultsByApp.length === 0 ? (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={isEn ? 'No matching applications or pages' : '未找到匹配的应用或功能页面'}
                      />
                    ) : (
                      searchResultsByApp.map(({ platform, pages }) => (
                        <div key={platform.key}>
                          <div className="portal-launcher-section-header">
                            <span className="portal-launcher-section-title">{platform.displayTitle}</span>
                            <Button
                              type="link"
                              size="small"
                              onClick={() => handleOpenAppWorkbench(platform.key)}
                            >
                              {isEn ? 'Open Workbench >' : '进入工作台 >'}
                            </Button>
                          </div>
                          {pages.length > 0 ? (
                            <div className="portal-launcher-grid">
                              {pages.map((p) =>
                                renderPageCell({
                                  pageUrl: p.pageUrl,
                                  appCode: p.appCode,
                                  pageCode: p.pageCode,
                                  pageTitle: p.pageTitle,
                                  groupLabel: p.groupLabel,
                                  appNameHint: p.appTitle,
                                }),
                              )}
                            </div>
                          ) : (
                            <Button size="small" onClick={() => handleOpenAppWorkbench(platform.key)}>
                              {platform.displayTitle}
                            </Button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                ) : activeLauncherNav === 'mine' ? (
                  <>
                    <div className="portal-launcher-sections">
                      <div ref={favSectionRef}>
                        <div className="portal-launcher-section-header">
                          <span className="portal-launcher-section-title">
                            {isEn ? 'My Favorites' : '我的收藏'}
                            <Tag color="blue" style={{ margin: 0 }}>
                              {visibleFavorites.length}/{MAX_WORKSPACE_FAVORITES}
                            </Tag>
                          </span>
                        </div>
                        {visibleFavorites.length === 0 ? (
                          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                            {isEn
                              ? 'Hover any page in Recent or Left Applications and click ☆ to pin it to Quick Launch.'
                              : '暂无星标收藏页面；悬停下方「最近使用」或左侧各应用中的页面点击 ☆ 即可收藏，并在门户首页「快捷入口」直接打开。'}
                          </Typography.Text>
                        ) : (
                          <div className="portal-launcher-grid">
                            {visibleFavorites.map((fav) =>
                              renderPageCell({
                                pageUrl: fav.pageUrl,
                                appCode: fav.appCode,
                                pageCode: fav.pageCode,
                                pageTitle: localizePageTitle(fav.pageCode, fav.pageTitle, isEn),
                                groupLabel: localizeGroupLabel(fav.groupLabel, isEn),
                                appNameHint: appDisplayName(fav.appCode, fav.appName || fav.appCode, isEn),
                              }),
                            )}
                          </div>
                        )}
                      </div>

                      <div ref={recentSectionRef}>
                        <div className="portal-launcher-section-header">
                          <span className="portal-launcher-section-title">
                            {isEn ? 'Recently Used' : '最近使用'}
                            <Tag style={{ margin: 0 }}>
                              {visibleRecents.length}/{MAX_WORKSPACE_RECENTS}
                            </Tag>
                          </span>
                        </div>
                        {visibleRecents.length === 0 ? (
                          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                            {isEn ? 'No recently visited pages yet.' : '暂无最近访问的页面记录'}
                          </Typography.Text>
                        ) : (
                          <div className="portal-launcher-grid">
                            {visibleRecents.map((rec) =>
                              renderPageCell({
                                pageUrl: rec.pageUrl,
                                appCode: rec.appCode,
                                pageCode: rec.pageCode,
                                pageTitle: localizePageTitle(rec.pageCode, rec.pageTitle, isEn),
                                groupLabel: localizeGroupLabel(rec.groupLabel, isEn),
                                appNameHint: appDisplayName(rec.appCode, rec.appName || rec.appCode, isEn),
                              }),
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="portal-launcher-anchors" aria-label={isEn ? 'Section anchors' : '分组快速定位'}>
                      <button
                        type="button"
                        className={`portal-launcher-anchor-btn${activeAnchor === 'favorites' ? ' portal-launcher-anchor-btn-active' : ''}`}
                        onClick={() => {
                          setActiveAnchor('favorites')
                          favSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        }}
                      >
                        {isEn ? 'My Favorites' : '我的收藏'}
                      </button>
                      <button
                        type="button"
                        className={`portal-launcher-anchor-btn${activeAnchor === 'recents' ? ' portal-launcher-anchor-btn-active' : ''}`}
                        onClick={() => {
                          setActiveAnchor('recents')
                          recentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        }}
                      >
                        {isEn ? 'Recently Used' : '最近使用'}
                      </button>
                    </div>
                  </>
                ) : selectedApp ? (
                  <div className="portal-launcher-sections">
                    <div className="portal-launcher-app-hero">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                        <Typography.Title level={5} style={{ margin: 0 }}>
                          {selectedApp.displayTitle}
                        </Typography.Title>
                        {user && (() => {
                          const wbUrl = `/xingyuan/${selectedApp.key}/workbench`
                          const wbStarred = starredUrlSet.has(wbUrl)
                          const brand = appBrandName(selectedApp.key, selectedApp.appName, isEn)
                          return (
                            <Button
                              size="small"
                              type={wbStarred ? 'primary' : 'default'}
                              ghost={wbStarred}
                              icon={wbStarred ? <StarFilled style={{ color: '#f59e0b' }} /> : <StarOutlined />}
                              aria-label={
                                wbStarred
                                  ? (isEn ? `Unstar Workbench ${brand}` : `取消收藏工作台 ${brand}`)
                                  : (isEn ? `Star Workbench ${brand}` : `收藏工作台 ${brand}`)
                              }
                              onClick={() =>
                                handleToggleStar({
                                  pageUrl: wbUrl,
                                  appCode: selectedApp.key,
                                  pageCode: `${selectedApp.key}.workbench`,
                                  pageTitle: brand,
                                  groupLabel: isEn ? 'App Workbench' : '应用工作台',
                                })
                              }
                            >
                              {wbStarred
                                ? (isEn ? 'Workbench Starred' : '已收藏工作台')
                                : (isEn ? 'Star Workbench' : '收藏工作台')}
                            </Button>
                          )
                        })()}
                      </div>
                      {selectedApp.description && (
                        <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                          {selectedApp.description}
                        </Typography.Text>
                      )}
                    </div>
                    {selectedAppGroups.length === 0 ? (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={
                          isEn
                            ? 'No menu items available. Hover the application on the left and click "Open Workbench".'
                            : '当前暂无展示菜单，可悬浮左侧应用点击「打开工作台」直接进入。'
                        }
                      />
                    ) : (
                      selectedAppGroups.map((grp) => (
                        <div key={grp.groupLabel}>
                          <div className="portal-launcher-section-header">
                            <span className="portal-launcher-section-title">{grp.groupLabel}</span>
                          </div>
                          <div className="portal-launcher-grid">
                            {grp.items.map((p) =>
                              renderPageCell({
                                pageUrl: p.pageUrl,
                                appCode: p.appCode,
                                pageCode: p.pageCode,
                                pageTitle: p.pageTitle,
                                groupLabel: p.groupLabel,
                                appNameHint: p.appTitle,
                              }),
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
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
