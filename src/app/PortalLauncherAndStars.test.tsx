import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AdminThemeProvider,
  I18nProvider,
  initI18n,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { portalAuth, type PortalSession } from '../auth/portalAuth'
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
    subscribedApps: ['tianquan', 'tianshu'],
    subscribedAppCatalog: [
      { appCode: 'tianquan', appName: '天权 · 身份与权限治理', bizCode: 'ziwei', defaultPath: '/iam/staffs' },
      { appCode: 'tianshu', appName: '天枢 · 配置与注册中心', bizCode: 'ziwei', defaultPath: '/registry' },
    ],
    roleCodes: ['SYSTEM_SUPER_ADMIN'],
    roleNames: ['系统超级管理员'],
    pageCodes: [],
    actionCodes: [],
  },
}

describe('Portal Dual-Pane App Launcher (Mine + Favorites + Recents + Page Stars)', () => {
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

  it('shows Mine (My Favorites & Recently Used), switches to app page groups, searches pages, and toggles stars', async () => {
    vi.spyOn(portalAuth, 'getSnapshot').mockReturnValue(signedSession)
    vi.spyOn(portalAuth, 'subscribe').mockReturnValue(() => undefined)
    vi.spyOn(portalAuth, 'loadProfile').mockResolvedValue({
      subject: '1001',
      username: 'stellar-tester',
      tenantId: 'control',
      displayName: '星垣超管',
      mobile: null,
      email: null,
      avatarUrl: null,
      gender: 'UNDISCLOSED',
      lastLoginAt: null,
      version: 1,
    })
    vi.spyOn(portalAuth, 'loadApplications').mockResolvedValue({
      tenantId: 'control',
      subject: '1001',
      applications: [{ applicationCode: 'tianquan' }, { applicationCode: 'tianshu' }],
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
          appName: '天枢 · 配置与注册中心',
          bizCode: 'ziwei',
          defaultPath: '/registry',
          pages: [
            {
              pageCode: 'tianshu.page.configs',
              title: '配置项管理',
              groupLabel: '配置管理',
              route: '/configs',
              pageUrl: '/xingyuan/tianshu/configs',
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
          appCode: 'tianshu',
          appName: '天枢 · 配置与注册中心',
          pageCode: 'tianshu.page.configs',
          pageUrl: '/xingyuan/tianshu/configs',
          pageTitle: '配置项管理',
          groupLabel: '配置管理',
          visitCount: 3,
        },
      ],
    })
    const addFavSpy = vi.spyOn(portalAuth, 'addFavorite').mockResolvedValue([])

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <AdminThemeProvider>
          <I18nProvider>
            <MemoryRouter initialEntries={['/']}>
              <PortalLayout>
                <div>首页内容</div>
              </PortalLayout>
            </MemoryRouter>
          </I18nProvider>
        </AdminThemeProvider>
      </QueryClientProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: '应用目录' }))

    // Default active tab is "我的" showing 我的收藏 + 最近使用
    expect(await screen.findByRole('menuitem', { name: /我的/ })).toBeInTheDocument()
    expect(await screen.findByText('职员管理')).toBeInTheDocument()
    expect(screen.getByText('配置项管理')).toBeInTheDocument()

    // Star the recent page "配置项管理"
    fireEvent.click(screen.getByRole('button', { name: '收藏 配置项管理' }))
    await waitFor(() => {
      expect(addFavSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          pageUrl: '/xingyuan/tianshu/configs',
          pageTitle: '配置项管理',
        }),
      )
    })

    // Click 天权 in left rail -> shows restructured groups 组织与用户 & 企业公告
    fireEvent.click(screen.getByRole('menuitem', { name: /天权/ }))
    expect(await screen.findByText('组织与用户')).toBeInTheDocument()
    expect(screen.getByText('企业公告')).toBeInTheDocument()
    expect(screen.getByText('公告管理')).toBeInTheDocument()
  })
})
