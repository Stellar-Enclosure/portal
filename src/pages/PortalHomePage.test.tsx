import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AdminThemeProvider,
  I18nProvider,
  initI18n,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { portalAuth } from '../auth/portalAuth'
import { PortalHomePage, navigationFor } from './PortalHomePage'

describe('PortalHomePage', () => {
  beforeAll(async () => {
    await initI18n({ lng: 'zh-CN', resources: { 'zh-CN': {} } })
  })

  beforeEach(() => {
    vi.restoreAllMocks()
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

  it('renders Quick Launch starred page tiles, tenant Enterprise Announcements feed, and KPI overview charts', async () => {
    vi.spyOn(portalAuth, 'loadDashboardOverview').mockResolvedValue({
      orgCount: 3,
      deptCount: 8,
      positionCount: 12,
      staffCount: 46,
      userCount: 50,
      roleCount: 9,
      activeSessionCount: 4,
      subscribedAppCount: 6,
      todayOpLogCount: 15,
      opLogTrend: [
        { date: '2026-12-10', count: 5 },
        { date: '2026-12-11', count: 9 },
        { date: '2026-12-12', count: 15 },
      ],
      orgStaffStats: [{ name: '星垣平台总部', count: 46 }],
      subscribedAppCatalog: [],
    })

    vi.spyOn(portalAuth, 'loadWorkspace').mockResolvedValue({
      apps: [],
      favorites: [
        {
          appCode: 'tianquan',
          appName: '天权 · 身份与权限治理',
          pageCode: 'tianquan.page.staffs',
          pageUrl: '/xingyuan/tianquan/iam/staffs',
          pageTitle: '职员管理',
          groupLabel: '组织与用户',
        },
        {
          appCode: 'tianshu',
          appName: '天枢 · 配置与注册中心',
          pageCode: 'tianshu.page.configs',
          pageUrl: '/xingyuan/tianshu/configs',
          pageTitle: '配置项管理',
          groupLabel: '配置管理',
        },
      ],
      recents: [],
    })

    vi.spyOn(portalAuth, 'loadPortalAnnouncements').mockResolvedValue({
      total: 1,
      canManage: true,
      items: [
        {
          id: 9001,
          tenantId: 2,
          title: '关于岁末系统权限核查的企业公告',
          category: 'NOTICE',
          priority: 'IMPORTANT',
          pinned: true,
          summary: '请各部门核对人员岗位授权。',
          content: '请各部门负责人于本月底前完成本组织岗位授权复核。',
          status: 'PUBLISHED',
          publisherName: 'test1 管理员',
          publishTime: '2026-12-12T06:00:00Z',
          expireTime: null,
        },
      ],
    })

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <AdminThemeProvider>
          <I18nProvider>
            <MemoryRouter>
              <PortalHomePage scope="session-test1" />
            </MemoryRouter>
          </I18nProvider>
        </AdminThemeProvider>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('快捷入口')).toBeInTheDocument()
    expect(await screen.findByText('职员管理')).toBeInTheDocument()
    expect(screen.getByText('配置项管理')).toBeInTheDocument()
    expect(await screen.findByText('关于岁末系统权限核查的企业公告')).toBeInTheDocument()
    expect(screen.getByText('前往发布 >')).toBeInTheDocument()

    // Click announcement row opens reader modal with full content
    fireEvent.click(screen.getByText('关于岁末系统权限核查的企业公告'))
    expect(await screen.findByText('请各部门负责人于本月底前完成本组织岗位授权复核。')).toBeInTheDocument()
  })

  it('filters navigationFor by allowedPlatformKeys', () => {
    const items = navigationFor(['tianquan', 'tianshu'])
    expect(items.map((x) => x.key)).toEqual(['tianquan', 'tianshu'])
  })
})
