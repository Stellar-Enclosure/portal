import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AdminThemeProvider, I18nProvider, initI18n } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PortalSession } from '../auth/portalAuth'
import type { PortalProfile, SelfLoginLogPage } from '../auth/portalProfile'
import { PortalProfilePage } from './PortalProfilePage'

const mock = vi.hoisted(() => ({
  loadProfile: vi.fn(),
  updateProfile: vi.fn(),
  loadMyLoginLogs: vi.fn(),
  uploadAvatar: vi.fn(),
  uploadFile: vi.fn(),
  loadAvatar: vi.fn(),
  session: {} as PortalSession,
}))

vi.mock('../auth/portalAuth', () => ({
  portalAuth: {
    loadProfile: mock.loadProfile,
    updateProfile: mock.updateProfile,
    loadMyLoginLogs: mock.loadMyLoginLogs,
    uploadAvatar: mock.uploadAvatar,
    uploadFile: mock.uploadFile,
    loadAvatar: mock.loadAvatar,
  },
  usePortalSession: () => mock.session,
}))

const sampleProfile: PortalProfile = {
  username: 'lin.cheng',
  displayName: '林诚',
  realName: '林诚',
  gender: 'MALE',
  ethnicity: '汉族',
  email: 'lin.cheng@stellar.example',
  mobile: '13800138000',
  avatarUrl: null,
  bankCards: [
    {
      bankName: '招商银行',
      cardNo: '6225880112345678',
      accountHolder: '林诚',
      currency: 'CNY',
      usage: '工资卡',
    },
  ],
  identityDocs: [
    {
      docType: 'CITIZENSHIP',
      country: '中国',
      idCardNo: '310101199001011234',
      validFrom: '2020-01-01',
      validUntil: '2040-01-01',
    },
    {
      docType: 'GREEN_CARD',
      country: '新加坡',
      passportNo: 'S9012345Z',
      validFrom: '2023-06-01',
      validUntil: '',
    },
  ],
  staff: {
    empNo: 'SE-0088',
    status: 'ACTIVE',
    hireDate: '2022-03-01',
    orgName: '星垣总部',
    deptName: '平台架构部',
    extraDepts: ['安全委员会'],
    positionName: '架构师',
    sequence: '技术序列',
    grade: 'P8',
    bio: '负责身份平台架构',
    workExperiences: [
      {
        company: '星垣科技',
        title: '高级架构师',
        startDate: '2022-03',
        endDate: '',
        note: '负责身份平台架构',
      },
    ],
    educationExperiences: [],
    resumes: [
      {
        name: '林诚_简历_2026.pdf',
        url: '/api/v1/tianquan/files/download?key=resumes/lincheng.pdf',
      },
    ],
  },
}

const sampleLogs: SelfLoginLogPage = {
  records: [
    {
      id: 1,
      channel: 'PORTAL',
      platform: 'macOS',
      clientName: 'Chrome 131',
      ipAddress: '10.10.0.12',
      result: 'SUCCESS',
      message: '登录成功',
      loginAt: '2026-12-12T10:00:00Z',
    },
    {
      id: 2,
      channel: 'PORTAL',
      platform: 'macOS',
      clientName: 'Chrome 131',
      ipAddress: '10.10.0.12',
      result: 'FAILED',
      message: '密码错误',
      loginAt: '2026-12-11T09:15:00Z',
    },
  ],
  page: {
    pageNo: 1,
    pageSize: 10,
    total: 2,
    totalPages: 1,
  },
}

beforeAll(async () => {
  await initI18n({ lng: 'zh-CN', resources: { 'zh-CN': {} } })
})

beforeEach(() => {
  vi.clearAllMocks()
  mock.session = {
    tenants: ['control'],
    tenantId: 'control',
    epoch: 1,
    pending: false,
    sessionKey: 'tq|101|control',
    identity: {
      issuer: 'https://tianquan.local',
      tenantId: 'control',
      subject: '101',
      displayName: '林诚',
      username: 'lin.cheng',
      resource: 'https://tianquan.local',
      clientId: 'portal',
      accessExpiresAt: Date.now() + 60_000,
    },
    me: {
      tenantId: 1,
      userId: 101,
      username: 'lin.cheng',
      displayName: '林诚',
      realName: '林诚',
      tenantCode: 'control',
      superAdmin: false,
      subscribedApps: ['tianquan'],
      roleCodes: ['BASE_USER'],
      roleNames: ['基础用户'],
      pageCodes: ['portal.page.home', 'portal.page.profile', 'portal.page.agent'],
      actionCodes: ['portal:profile:edit', 'portal:profile:loginLogs'],
    },
  }
  mock.loadProfile.mockResolvedValue(sampleProfile)
  mock.updateProfile.mockImplementation(async (payload) => ({
    ...sampleProfile,
    ...payload,
  }))
  mock.loadMyLoginLogs.mockResolvedValue(sampleLogs)
  mock.loadAvatar.mockResolvedValue(new Blob())
})

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <AdminThemeProvider>
        <I18nProvider>
          <PortalProfilePage />
        </I18nProvider>
      </AdminThemeProvider>
    </QueryClientProvider>,
  )
}

describe('PortalProfilePage', () => {
  it('opens in read-only view, hides internal permission context, and navigates all sections', async () => {
    renderPage()

    expect((await screen.findAllByText('lin.cheng')).length).toBeGreaterThan(0)
    // Read-only on entry: no editable inputs and no reset button
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /重置/ })).not.toBeInTheDocument()

    // Exact section names & no financial scope creep or leaked account/role context
    expect(screen.getAllByText('银行卡').length).toBeGreaterThan(0)
    expect(screen.queryByText('个人财务信息')).not.toBeInTheDocument()
    expect(screen.queryByText('账号信息')).not.toBeInTheDocument()
    expect(screen.queryByText('当前租户已授角色')).not.toBeInTheDocument()

    // Switch to 证件信息 and verify enum labels (国籍 / 绿卡, never 主国籍 / 第二国籍) & date range
    fireEvent.click(screen.getByRole('button', { name: /证件信息/ }))
    expect(await screen.findByText('国籍')).toBeInTheDocument()
    expect(screen.getByText('绿卡')).toBeInTheDocument()
    expect(screen.queryByText('主国籍')).not.toBeInTheDocument()
    expect(screen.queryByText('第二国籍')).not.toBeInTheDocument()
    expect(screen.getByText('2020-01-01 至 2040-01-01')).toBeInTheDocument()
    expect(screen.getByText(/2023-06-01/)).toBeInTheDocument()

    // Switch to 登录日志 and verify self logs (both SUCCESS and FAILED)
    fireEvent.click(screen.getByRole('button', { name: /登录日志/ }))
    expect(await screen.findByText('密码错误')).toBeInTheDocument()
  })

  it('switches basic info into edit mode on click and saves directly without reset button', async () => {
    renderPage()
    await screen.findAllByText('lin.cheng')

    fireEvent.click(screen.getByRole('button', { name: /编辑信息/ }))

    const displayNameInput = await screen.findByLabelText('显示名称')
    fireEvent.change(displayNameInput, { target: { value: '林诚-更新' } })

    expect(screen.queryByRole('button', { name: /重置/ })).not.toBeInTheDocument()
    const saveButtons = screen.getAllByRole('button', { name: /保\s*存/ })
    fireEvent.click(saveButtons[0])

    await waitFor(() => {
      expect(mock.updateProfile).toHaveBeenCalledWith(
        expect.objectContaining({ displayName: '林诚-更新' }),
      )
    })
  })
})
