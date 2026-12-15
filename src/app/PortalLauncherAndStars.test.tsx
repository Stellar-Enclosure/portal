import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AdminThemeProvider,
  I18nProvider,
  initI18n,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { portalAuth, type PortalSession } from '../auth/portalAuth'
import { tianshuLocale } from '../bridge/tianshuLocale'
import { PortalLayout } from './PortalLayout'

const sessionKey = 'https://control.example/tianquan|1001|control'
const signedSession: PortalSession = {
  identity: {
    issuer: 'https://control.example/tianquan',
    resource: 'https://control.example/portal/api',
    subject: '1001',
    tenantId: 'control',
    clientId: 'stellar-portal-unified',
    username: 'stellar-tester',
    displayName: '星垣超管',
    accessExpiresAt: Date.now() + 3600_000,
  },
  sessionKey,
  tenants: ['control'],
  tenantId: 'control',
  epoch: 1,
  pending: false,
  me: {
    tenantId: 1,
    tenantCode: 'control',
    superAdmin: true,
    userId: 1001,
    staffId: 1001,
    username: 'stellar-tester',
    realName: '星垣超管',
    subscribedApps: ['tianquan', 'tianshu', 'tianxuan'],
    subscribedAppCatalog: [
      { appCode: 'tianquan', appName: '天权 · 身份与权限治理', bizCode: 'ziwei', defaultPath: '/iam/staffs' },
      { appCode: 'tianshu', appName: '天枢 · 元数据与智能体配置', bizCode: 'ziwei', defaultPath: '/si/catalog' },
      { appCode: 'tianxuan', appName: '天璇 · 云原生运维与运行治理', bizCode: 'ziwei', defaultPath: '/dashboard' },
    ],
    roleCodes: ['SYSTEM_SUPER_ADMIN'],
    roleNames: ['系统超级管理员'],
    pageCodes: [],
    actionCodes: [],
  },
}

function LocationProbe() {
  const location = useLocation()
  return <div data-testid="current-path">{location.pathname}</div>
}

describe('Portal Dual-Pane App Launcher (Hover Open Workbench + Tianxuan/Tianshu Menu Migration + ZH/EN i18n)', () => {
  beforeAll(async () => {
    await initI18n({ lng: 'zh-CN', resources: { 'zh-CN': {} } })
  })

  beforeEach(async () => {
    vi.restoreAllMocks()
    await tianshuLocale.select('zh-CN')
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
  })

  afterEach(async () => {
    await tianshuLocale.select('zh-CN')
  })

  it('shows updated Tianshu/Tianxuan descriptions, left-rail hover Open Workbench action, and live ZH/EN switching', async () => {
    vi.spyOn(portalAuth, 'getSnapshot').mockReturnValue(signedSession)
    vi.spyOn(portalAuth, 'subscribe').mockReturnValue(() => undefined)
    vi.spyOn(portalAuth, 'loadProfile').mockResolvedValue({
      username: 'stellar-tester',
      displayName: '星垣超管',
      realName: '星垣超管',
      mobile: null,
      email: null,
      avatarUrl: null,
      gender: 'UNDISCLOSED',
      bankCards: [],
      identityDocs: [],
    })
    vi.spyOn(portalAuth, 'loadApplications').mockResolvedValue({
      tenantId: 'control',
      subject: '1001',
      applications: [
        { applicationCode: 'tianquan' },
        { applicationCode: 'tianshu' },
        { applicationCode: 'tianxuan' },
      ],
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    })
    vi.spyOn(portalAuth, 'loadWorkspace').mockResolvedValue({
      apps: [
        {
          appCode: 'tianquan',
          appName: '天权 · 身份与权限治理',
          bizCode: 'ziwei',
          defaultPath: '/iam/staffs',
          pages: [
            {
              pageCode: 'tianquan.page.staffs',
              title: '职员管理',
              groupLabel: '组织与用户',
              route: '/iam/staffs',
              pageUrl: '/xingyuan/tianquan/iam/staffs',
            },
            {
              pageCode: 'tianquan.page.announcements',
              title: '公告管理',
              groupLabel: '企业公告',
              route: '/iam/announcements',
              pageUrl: '/xingyuan/tianquan/iam/announcements',
            },
          ],
        },
        {
          appCode: 'tianshu',
          appName: '天枢 · 元数据与智能体配置',
          bizCode: 'ziwei',
          defaultPath: '/si/catalog',
          pages: [
            {
              pageCode: 'tianshu.page.siCatalog',
              title: 'SI 资源目录',
              groupLabel: '超级智能 (SI)',
              route: '/si/catalog',
              pageUrl: '/xingyuan/tianshu/si/catalog',
            },
          ],
        },
        {
          appCode: 'tianxuan',
          appName: '天璇 · 云原生运维与运行治理',
          bizCode: 'ziwei',
          defaultPath: '/dashboard',
          pages: [
            {
              pageCode: 'tianxuan.page.dashboard',
              title: '运行总览报表',
              groupLabel: '运行概览',
              route: '/dashboard',
              pageUrl: '/xingyuan/tianxuan/dashboard',
            },
            {
              pageCode: 'tianxuan.page.k8s.workloads',
              title: '工作负载',
              groupLabel: 'Kubernetes 运行控制台',
              route: '/k8s/workloads',
              pageUrl: '/xingyuan/tianxuan/k8s/workloads',
            },
            {
              pageCode: 'tianxuan.page.config.items',
              title: '动态配置列表',
              groupLabel: '动态配置与实例治理',
              route: '/configs',
              pageUrl: '/xingyuan/tianxuan/configs',
            },
          ],
        },
      ],
      favorites: [
        {
          appCode: 'tianquan',
          appName: '天权 · 身份与权限治理',
          pageCode: 'tianquan.page.staffs',
          pageUrl: '/xingyuan/tianquan/iam/staffs',
          pageTitle: '职员管理',
          groupLabel: '组织与用户',
        },
      ],
      recents: [
        {
          appCode: 'tianxuan',
          appName: '天璇 · 云原生运维与运行治理',
          pageCode: 'tianxuan.page.config.items',
          pageUrl: '/xingyuan/tianxuan/configs',
          pageTitle: '动态配置列表',
          groupLabel: '动态配置与实例治理',
          visitCount: 3,
        },
      ],
    })
    const addFavSpy = vi.spyOn(portalAuth, 'addFavorite').mockResolvedValue([])
    const recordRecentSpy = vi.spyOn(portalAuth, 'recordRecent').mockResolvedValue([])

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <AdminThemeProvider>
          <I18nProvider>
            <MemoryRouter initialEntries={['/']}>
              <PortalLayout>
                <LocationProbe />
              </PortalLayout>
            </MemoryRouter>
          </I18nProvider>
        </AdminThemeProvider>
      </QueryClientProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: '应用目录' }))

    // Default active tab is "我的" showing 我的收藏 + 最近使用 (with 12-item caps)
    expect(await screen.findByRole('menuitem', { name: /我的/ })).toBeInTheDocument()
    expect(await screen.findByText('职员管理')).toBeInTheDocument()
    expect(screen.getByText('动态配置列表')).toBeInTheDocument()
    expect(screen.getAllByText('1/12')).toHaveLength(2)

    // Star the recent page "动态配置列表" under Tianxuan
    fireEvent.click(screen.getByRole('button', { name: '收藏 动态配置列表' }))
    await waitFor(() => {
      expect(addFavSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          pageUrl: '/xingyuan/tianxuan/configs',
          pageTitle: '动态配置列表',
        }),
      )
    })

    // Click 天璇 in left rail -> shows Tianxuan menus & cloud-native ops introduction, with NO far-right "打开应用工作台" button
    fireEvent.click(screen.getByRole('menuitem', { name: /天璇 · 云原生运维与运行治理/ }))
    expect(await screen.findByText('Kubernetes 运行控制台')).toBeInTheDocument()
    expect(screen.getByText('动态配置与实例治理')).toBeInTheDocument()
    expect(screen.getByText(/Kubernetes 工作负载\/服务发现\/容器日志运行控制台/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '打开应用工作台' })).not.toBeInTheDocument()

    // No duplicate outer language toggle button in top-right header; switching language via user menu locale store translates App Center
    expect(screen.queryByTestId('portal-lang-toggle')).not.toBeInTheDocument()
    await act(async () => {
      await tianshuLocale.select('en-US')
    })
    const myWorkspaceBtn = await screen.findByRole('menuitem', { name: /My Workspace/ })
    expect(myWorkspaceBtn).toHaveClass('portal-launcher-nav-btn-solo')
    const tianxuanBtn = await screen.findByRole('menuitem', { name: /Tianxuan · Cloud-Native Ops & Governance/ })
    expect(tianxuanBtn.querySelector('.portal-launcher-nav-name')).toHaveTextContent('Tianxuan')
    expect(tianxuanBtn.querySelector('.portal-launcher-nav-sub')).toHaveTextContent('Cloud-Native Ops & Governance')
    expect(screen.getByText('Kubernetes Runtime Console')).toBeInTheDocument()
    expect(screen.getByText('K8s Workloads')).toBeInTheDocument()
    expect(screen.getByText('Dynamic Configurations')).toBeInTheDocument()

    // Click the inline left-rail hover "Open Workbench" button next to Tianxuan -> navigates straight to /xingyuan/tianxuan/workbench
    fireEvent.click(screen.getByRole('button', { name: 'Open Workbench: Tianxuan · Cloud-Native Ops & Governance' }))
    await waitFor(() => {
      expect(screen.getByTestId('current-path')).toHaveTextContent('/xingyuan/tianxuan/workbench')
    })

    // Workbench tab displays concise brand name ("Tianxuan" / "天璇") instead of description, records recent visit, and supports starring
    expect(await screen.findByRole('tab', { name: 'Tianxuan' })).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => {
      expect(recordRecentSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          pageUrl: '/xingyuan/tianxuan/workbench',
          appCode: 'tianxuan',
          pageCode: 'tianxuan.workbench',
        }),
      )
    })

    await act(async () => {
      await tianshuLocale.select('zh-CN')
    })
    expect(await screen.findByRole('tab', { name: '天璇' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '收藏 天璇' }))
    await waitFor(() => {
      expect(addFavSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          pageUrl: '/xingyuan/tianxuan/workbench',
          appCode: 'tianxuan',
          pageCode: 'tianxuan.workbench',
          pageTitle: '天璇',
        }),
      )
    })
  })

  it('renders Tianshi domain (zongren, bodu, liesi) in Application Center with ZH/EN localization and workbench routing', async () => {
    const tianshiSession: PortalSession = {
      ...signedSession,
      me: {
        ...signedSession.me!,
        subscribedApps: ['tianquan', 'zongren', 'bodu', 'liesi'],
        subscribedAppCatalog: [
          { appCode: 'tianquan', appName: '天权 · 身份与权限治理', bizCode: 'ziwei', defaultPath: '/iam/staffs' },
          { appCode: 'zongren', appName: '宗人 · C 端用户与认证中心', bizCode: 'tianshi', defaultPath: '/customers' },
          { appCode: 'bodu', appName: '帛度 · 会员与权益配额中心', bizCode: 'tianshi', defaultPath: '/plans' },
          { appCode: 'liesi', appName: '列肆 · 活动与营销中心', bizCode: 'tianshi', defaultPath: '/campaigns' },
        ],
      },
    }
    vi.spyOn(portalAuth, 'getSnapshot').mockReturnValue(tianshiSession)
    vi.spyOn(portalAuth, 'subscribe').mockReturnValue(() => undefined)
    vi.spyOn(portalAuth, 'loadProfile').mockResolvedValue({
      username: 'stellar-tester',
      displayName: '星垣超管',
      realName: '星垣超管',
      mobile: null,
      email: null,
      avatarUrl: null,
      gender: 'UNDISCLOSED',
      bankCards: [],
      identityDocs: [],
    })
    vi.spyOn(portalAuth, 'loadApplications').mockResolvedValue({
      tenantId: 'control',
      subject: '1001',
      applications: [
        { applicationCode: 'tianquan' },
        { applicationCode: 'zongren' },
        { applicationCode: 'bodu' },
        { applicationCode: 'liesi' },
      ],
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    })
    vi.spyOn(portalAuth, 'loadWorkspace').mockResolvedValue({
      apps: [
        {
          appCode: 'zongren',
          appName: '宗人 · C 端用户与认证中心',
          bizCode: 'tianshi',
          defaultPath: '/customers',
          pages: [
            {
              pageCode: 'zongren.page.customers',
              title: 'C 端用户目录',
              groupLabel: '用户治理',
              route: '/customers',
              pageUrl: '/xingyuan/zongren/customers',
            },
          ],
        },
        {
          appCode: 'bodu',
          appName: '帛度 · 会员与权益配额中心',
          bizCode: 'tianshi',
          defaultPath: '/plans',
          pages: [
            {
              pageCode: 'bodu.page.plans',
              title: '会员套餐与权益矩阵',
              groupLabel: '会员与套餐',
              route: '/plans',
              pageUrl: '/xingyuan/bodu/plans',
            },
          ],
        },
        {
          appCode: 'liesi',
          appName: '列肆 · 活动与营销中心',
          bizCode: 'tianshi',
          defaultPath: '/campaigns',
          pages: [
            {
              pageCode: 'liesi.page.campaigns',
              title: '营销活动管理',
              groupLabel: '营销增长',
              route: '/campaigns',
              pageUrl: '/xingyuan/liesi/campaigns',
            },
          ],
        },
      ],
      favorites: [],
      recents: [],
    })
    vi.spyOn(portalAuth, 'recordRecent').mockResolvedValue([])

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <AdminThemeProvider>
          <I18nProvider>
            <MemoryRouter initialEntries={['/']}>
              <PortalLayout>
                <LocationProbe />
              </PortalLayout>
            </MemoryRouter>
          </I18nProvider>
        </AdminThemeProvider>
      </QueryClientProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: '应用目录' }))

    expect(await screen.findByText('天市经营域 (tianshi)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: /宗人 · C 端用户与认证中心/ }))
    expect(await screen.findByText('用户治理')).toBeInTheDocument()
    expect(screen.getByText('C 端用户目录')).toBeInTheDocument()

    await act(async () => {
      await tianshuLocale.select('en-US')
    })
    expect(await screen.findByText('Tianshi Consumer & Growth (tianshi)')).toBeInTheDocument()
    expect(screen.getByText('Customer Governance')).toBeInTheDocument()
    expect(screen.getByText('Customer Directory')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Open Workbench: Zongren · Consumer Identity & Sessions' }))
    await waitFor(() => {
      expect(screen.getByTestId('current-path')).toHaveTextContent('/xingyuan/zongren/workbench')
    })
  })
})
