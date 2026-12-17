import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ApartmentOutlined,
  ApiOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BookOutlined,
  ControlOutlined,
  CrownOutlined,
  DeploymentUnitOutlined,
  FileTextOutlined,
  GiftOutlined,
  KeyOutlined,
  LaptopOutlined,
  NotificationOutlined,
  PlusOutlined,
  PushpinFilled,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  StarFilled,
  TeamOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import { Button, Card, Col, Empty, Flex, Modal, Row, Skeleton, Space, Statistic, Tag, Tooltip, Typography } from 'antd'
import type { EnterpriseNavigationItem } from '@stellar-enclosure/stellar-enclosure-web-shared'
import {
  portalAuth,
  type DashboardOverview,
  type PortalAnnouncementItem,
  type PortalAnnouncementsFeed,
  type PortalWorkspaceData,
  type WorkspaceFavoriteItem,
} from '../auth/portalAuth'
import { useOptionalWorkbenchNavigation } from '../app/workbench/WorkbenchTabs'
import {
  appDisplayName,
  localizeGroupLabel,
  localizePageTitle,
  usePortalLocale,
} from '../i18n/portalMessages'
import type { PlatformKey } from '../manifest/types'
import { resources } from '../permissions/resources'
import { PLATFORM_KEYS, type SummaryAdapters } from '../summary/platformSummaryFacade'
import { formatLocalDateTime } from '../utils/dateTime'

export interface PortalPlatformItem {
  readonly resourceKey: (typeof resources)[number]['key']
  readonly key: PlatformKey
  readonly appName: string
  readonly domain: string
  readonly label: string
  readonly path: string
  readonly workbenchPath: string
}

export const PORTAL_PLATFORM_ITEMS: readonly PortalPlatformItem[] = [
  {
    resourceKey: 'portal.menu.tianquan',
    key: 'tianquan',
    appName: '天权',
    domain: 'ziwei',
    label: '身份与权限治理',
    path: '/xingyuan/tianquan/workbench',
    workbenchPath: '/xingyuan/tianquan/workbench',
  },
  {
    resourceKey: 'portal.menu.yuheng',
    key: 'yuheng',
    appName: '玉衡',
    domain: 'ziwei',
    label: 'API 网关',
    path: '/xingyuan/yuheng/dashboard',
    workbenchPath: '/xingyuan/yuheng/workbench',
  },
  {
    resourceKey: 'portal.menu.tianshu',
    key: 'tianshu',
    appName: '天枢',
    domain: 'ziwei',
    label: '元数据与智能体配置',
    path: '/xingyuan/tianshu/si/catalog',
    workbenchPath: '/xingyuan/tianshu/workbench',
  },
  {
    resourceKey: 'portal.menu.yaoguang',
    key: 'yaoguang',
    appName: '瑶光',
    domain: 'ziwei',
    label: '知识库与 Wiki',
    path: '/xingyuan/yaoguang/knowledge',
    workbenchPath: '/xingyuan/yaoguang/workbench',
  },
  {
    resourceKey: 'portal.menu.tianji',
    key: 'tianji',
    appName: '天机',
    domain: 'ziwei',
    label: '流程编排',
    path: '/xingyuan/tianji/process-definitions',
    workbenchPath: '/xingyuan/tianji/workbench',
  },
  {
    resourceKey: 'portal.menu.tianxuan',
    key: 'tianxuan',
    appName: '天璇',
    domain: 'ziwei',
    label: '云原生运维与运行治理',
    path: '/xingyuan/tianxuan/dashboard',
    workbenchPath: '/xingyuan/tianxuan/workbench',
  },
  {
    resourceKey: 'portal.menu.chuanshe',
    key: 'chuanshe',
    appName: '传舍',
    domain: 'ziwei',
    label: '消息中心',
    path: '/xingyuan/chuanshe/overview',
    workbenchPath: '/xingyuan/chuanshe/workbench',
  },
  {
    resourceKey: 'portal.menu.zongren',
    key: 'zongren',
    appName: '宗人',
    domain: 'tianshi',
    label: 'C 端用户与认证中心',
    path: '/xingyuan/zongren/customers',
    workbenchPath: '/xingyuan/zongren/workbench',
  },
  {
    resourceKey: 'portal.menu.bodu',
    key: 'bodu',
    appName: '帛度',
    domain: 'tianshi',
    label: '会员与权益配额中心',
    path: '/xingyuan/bodu/plans',
    workbenchPath: '/xingyuan/bodu/workbench',
  },
  {
    resourceKey: 'portal.menu.liesi',
    key: 'liesi',
    appName: '列肆',
    domain: 'tianshi',
    label: '活动与营销中心',
    path: '/xingyuan/liesi/campaigns',
    workbenchPath: '/xingyuan/liesi/workbench',
  },
]

export interface PortalHomePageProps {
  readonly adapters?: SummaryAdapters
  readonly allowedPlatformKeys?: readonly PlatformKey[]
  readonly scope?: string
}

export const navigationFor = (allowedPlatformKeys?: readonly PlatformKey[]): EnterpriseNavigationItem[] => {
  const allowed = new Set(allowedPlatformKeys ?? PLATFORM_KEYS)
  return PORTAL_PLATFORM_ITEMS
    .filter((item) => allowed.has(item.key) && resources.some((resource) => resource.key === item.resourceKey && resource.access === 'PUBLIC'))
    .map((item) => ({
      key: item.key,
      label: item.label,
      path: item.path,
      activePathPrefixes: [`/xingyuan/${item.key}`],
    }))
}

const TILE_PALETTE = [
  'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
  'linear-gradient(135deg, #ec4899 0%, #db2777 100%)',
  'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)',
  'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)',
  'linear-gradient(135deg, #10b981 0%, #059669 100%)',
  'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
  'linear-gradient(135deg, #14b8a6 0%, #0d9488 100%)',
  'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
] as const

function hashCode(str: string): number {
  let h = 0
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0
  }
  return Math.abs(h)
}

function resolveTileVisual(fav: WorkspaceFavoriteItem): { bg: string; icon: ReactNode } {
  const url = fav.pageUrl.toLowerCase()
  const bg = TILE_PALETTE[hashCode(fav.pageUrl) % TILE_PALETTE.length]
  if (url.endsWith('/workbench')) {
    if (url.includes('/tianquan/')) return { bg, icon: <SafetyCertificateOutlined /> }
    if (url.includes('/tianxuan/')) return { bg, icon: <ControlOutlined /> }
    if (url.includes('/chuanshe/')) return { bg, icon: <NotificationOutlined /> }
    if (url.includes('/tianshu/')) return { bg, icon: <SettingOutlined /> }
    if (url.includes('/yuheng/')) return { bg, icon: <ApiOutlined /> }
    if (url.includes('/yaoguang/')) return { bg, icon: <BookOutlined /> }
    if (url.includes('/tianji/')) return { bg, icon: <DeploymentUnitOutlined /> }
    if (url.includes('/zongren/')) return { bg, icon: <TeamOutlined /> }
    if (url.includes('/bodu/')) return { bg, icon: <CrownOutlined /> }
    if (url.includes('/liesi/')) return { bg, icon: <GiftOutlined /> }
    return { bg, icon: <AppstoreOutlined /> }
  }
  if (url.includes('/tianxuan/ops/')) return { bg, icon: <ControlOutlined /> }
  if (url.includes('announcement')) return { bg, icon: <NotificationOutlined /> }
  if (url.includes('staff') || url.includes('user')) return { bg, icon: <TeamOutlined /> }
  if (url.includes('org') || url.includes('dept') || url.includes('tenant') || url.includes('region')) {
    return { bg, icon: <ApartmentOutlined /> }
  }
  if (url.includes('role') || url.includes('catalog')) return { bg, icon: <SafetyCertificateOutlined /> }
  if (url.includes('oauth') || url.includes('key') || url.includes('session')) return { bg, icon: <KeyOutlined /> }
  if (url.includes('log') || url.includes('audit')) return { bg, icon: <AuditOutlined /> }
  if (url.includes('config') || url.includes('namespace') || url.includes('env')) return { bg, icon: <SettingOutlined /> }
  if (url.includes('yuheng') || url.includes('mcp') || url.includes('llm')) return { bg, icon: <ApiOutlined /> }
  if (url.includes('knowledge') || url.includes('yaoguang')) return { bg, icon: <BookOutlined /> }
  if (url.includes('process') || url.includes('tianji') || url.includes('run')) return { bg, icon: <DeploymentUnitOutlined /> }
  if (url.includes('tianxuan')) return { bg, icon: <ControlOutlined /> }
  if (url.includes('chuanshe')) return { bg, icon: <NotificationOutlined /> }
  if (url.includes('zongren') || url.includes('customer')) return { bg, icon: <TeamOutlined /> }
  if (url.includes('bodu') || url.includes('plan') || url.includes('quota')) return { bg, icon: <CrownOutlined /> }
  if (url.includes('liesi') || url.includes('campaign') || url.includes('redeem') || url.includes('referral')) {
    return { bg, icon: <GiftOutlined /> }
  }
  return { bg, icon: <FileTextOutlined /> }
}

const ANNOUNCEMENT_CATEGORY_LABELS: Record<string, { zh: string; en: string }> = {
  NOTICE: { zh: '通知公告', en: 'Notice' },
  SYSTEM: { zh: '系统升级', en: 'System Update' },
  POLICY: { zh: '制度规范', en: 'Policy' },
  ACTIVITY: { zh: '企业活动', en: 'Activity' },
}

function TrendBarChart({ data, isEn }: { data: readonly { date: string; count: number }[]; isEn: boolean }) {
  const max = Math.max(...data.map((d) => d.count), 1)
  const hasAny = data.some((d) => d.count > 0)
  if (!hasAny) {
    return (
      <div style={{ padding: '36px 0' }}>
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={isEn ? 'No activity records in the last 7 days' : '近 7 日暂无操作记录'} />
      </div>
    )
  }
  const width = 520
  const height = 210
  const padX = 28
  const padTop = 20
  const padBottom = 34
  const plotW = width - padX * 2
  const plotH = height - padTop - padBottom
  const barW = Math.min(36, plotW / Math.max(data.length, 1) - 16)

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 220, display: 'block' }} role="img" aria-label={isEn ? '7-day operation trend' : '近 7 日操作趋势'}>
      <defs>
        <linearGradient id="stellarBarGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0.65" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map((ratio) => {
        const y = padTop + plotH * (1 - ratio)
        return (
          <line key={ratio} x1={padX} y1={y} x2={width - padX} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
        )
      })}
      {data.map((item, idx) => {
        const step = plotW / data.length
        const cx = padX + step * idx + step / 2
        const barH = item.count === 0 ? 2 : Math.max(6, (item.count / max) * plotH)
        const y = padTop + plotH - barH
        return (
          <g key={item.date}>
            <rect
              x={cx - barW / 2}
              y={y}
              width={barW}
              height={barH}
              rx={5}
              fill={item.count > 0 ? 'url(#stellarBarGrad)' : '#e2e8f0'}
            />
            {item.count > 0 && (
              <text x={cx} y={y - 6} textAnchor="middle" fontSize={11} fill="#334155" fontWeight={600}>
                {item.count}
              </text>
            )}
            <text x={cx} y={height - 10} textAnchor="middle" fontSize={11} fill="#64748b">
              {item.date.slice(5)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function OrgDistributionChart({ data, isEn }: { data: readonly { name: string; count: number }[]; isEn: boolean }) {
  if (!data.length) {
    return (
      <div style={{ padding: '36px 0' }}>
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={isEn ? 'No organization records' : '暂无组织数据'} />
      </div>
    )
  }
  const max = Math.max(...data.map((d) => d.count), 1)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 8 }}>
      {data.map((item) => {
        const pct = Math.round((item.count / max) * 100)
        return (
          <div key={item.name}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
              <Typography.Text ellipsis style={{ maxWidth: '75%' }}>{item.name}</Typography.Text>
              <Typography.Text strong>{item.count}</Typography.Text>
            </div>
            <div style={{ height: 8, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${Math.max(item.count > 0 ? 6 : 0, pct)}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: 'linear-gradient(90deg, #0ea5e9 0%, #4f46e5 100%)',
                  transition: 'width 0.3s ease',
                }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

const EMPTY_OVERVIEW: DashboardOverview = {
  orgCount: 0,
  deptCount: 0,
  positionCount: 0,
  staffCount: 0,
  userCount: 0,
  roleCount: 0,
  activeSessionCount: 0,
  subscribedAppCount: 0,
  todayOpLogCount: 0,
  opLogTrend: [],
  orgStaffStats: [],
  subscribedAppCatalog: [],
}

export const PortalHomePage = ({ scope = 'anonymous' }: PortalHomePageProps) => {
  const { isEn } = usePortalLocale()
  const workbench = useOptionalWorkbenchNavigation()
  const qc = useQueryClient()
  const [viewingAnn, setViewingAnn] = useState<PortalAnnouncementItem | null>(null)

  const overviewQ = useQuery<DashboardOverview>({
    queryKey: ['portal-summary', scope],
    queryFn: async ({ signal }) => {
      if (typeof (portalAuth as Partial<typeof portalAuth>).loadDashboardOverview !== 'function') {
        return EMPTY_OVERVIEW
      }
      return portalAuth.loadDashboardOverview(signal)
    },
    staleTime: 30_000,
  })

  const workspaceQ = useQuery<PortalWorkspaceData>({
    queryKey: ['portal-workspace', scope],
    enabled: scope !== 'anonymous' && typeof (portalAuth as Partial<typeof portalAuth>).loadWorkspace === 'function',
    queryFn: ({ signal }) => portalAuth.loadWorkspace(signal),
    staleTime: 30_000,
  })

  const announcementsQ = useQuery<PortalAnnouncementsFeed>({
    queryKey: ['portal-announcements', scope],
    enabled:
      scope !== 'anonymous' &&
      typeof (portalAuth as Partial<typeof portalAuth>).loadPortalAnnouncements === 'function',
    queryFn: ({ signal }) => portalAuth.loadPortalAnnouncements(6, signal),
    staleTime: 30_000,
  })

  const removeFavMut = useMutation({
    mutationFn: (pageUrl: string) => portalAuth.removeFavorite(pageUrl),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['portal-workspace'] })
    },
  })

  const openAppLauncher = () => {
    window.dispatchEvent(new CustomEvent('stellar:open-app-launcher', { detail: { nav: 'mine' } }))
  }

  const openUrl = (url: string) => {
    workbench?.openUrl(url)
  }

  const data = overviewQ.data
  const favorites = (workspaceQ.data?.favorites ?? []).slice(0, 12)
  const annFeed = announcementsQ.data
  const announcements = annFeed?.items ?? []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={15}>
          <Card
            variant="borderless"
            style={{ height: '100%' }}
            title={
              <Space size={8}>
                <ThunderboltOutlined style={{ color: '#2563eb' }} />
                <span>{isEn ? 'Quick Launch' : '快捷入口'}</span>
              </Space>
            }
            extra={
              <Button type="link" size="small" icon={<PlusOutlined />} onClick={openAppLauncher}>
                {isEn ? 'Manage Favorites' : '管理星标'}
              </Button>
            }
          >
            {workspaceQ.isPending ? (
              <Skeleton active paragraph={{ rows: 3 }} />
            ) : favorites.length === 0 ? (
              <div style={{ padding: '24px 0', textAlign: 'center' }}>
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={
                    isEn
                      ? 'No starred pages yet. Star frequently used pages from the App Launcher.'
                      : '暂未添加星标页面，点击左上角应用清单为常用页面加星标即可在此一键直达'
                  }
                >
                  <Button type="primary" ghost size="small" onClick={openAppLauncher}>
                    {isEn ? 'Choose from App Launcher' : '从应用清单添加星标页面'}
                  </Button>
                </Empty>
              </div>
            ) : (
              <div className="portal-quick-grid">
                {favorites.map((fav) => {
                  const visual = resolveTileVisual(fav)
                  const localizedTitle = localizePageTitle(fav.pageCode, fav.pageTitle, isEn)
                  const localizedGroup = localizeGroupLabel(fav.groupLabel, isEn)
                  const localizedApp = appDisplayName(fav.appCode, fav.appName || fav.appCode, isEn)
                  const tip = [localizedApp, localizedGroup, localizedTitle].filter(Boolean).join(' · ')
                  return (
                    <Tooltip key={fav.pageUrl} title={tip} mouseEnterDelay={0.4}>
                      <div
                        role="button"
                        tabIndex={0}
                        className="portal-quick-tile"
                        onClick={() => openUrl(fav.pageUrl)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            openUrl(fav.pageUrl)
                          }
                        }}
                      >
                        <button
                          type="button"
                          aria-label={isEn ? `Unstar ${localizedTitle}` : `取消星标 ${localizedTitle}`}
                          className="portal-quick-unstar"
                          onClick={(e) => {
                            e.stopPropagation()
                            removeFavMut.mutate(fav.pageUrl)
                          }}
                        >
                          <StarFilled />
                        </button>
                        <div className="portal-quick-icon" style={{ background: visual.bg }}>
                          {visual.icon}
                        </div>
                        <span className="portal-quick-label">{localizedTitle}</span>
                      </div>
                    </Tooltip>
                  )
                })}
              </div>
            )}
          </Card>
        </Col>

        <Col xs={24} lg={9}>
          <Card
            variant="borderless"
            style={{ height: '100%' }}
            styles={{
              body: {
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: 208,
              },
            }}
            title={
              <Space size={8}>
                <NotificationOutlined style={{ color: '#4f46e5' }} />
                <span>{isEn ? 'Enterprise Announcements' : '企业公告'}</span>
              </Space>
            }
            extra={
              <Space size={4}>
                {annFeed?.canManage && (
                  <Button
                    type="link"
                    size="small"
                    onClick={() => openUrl('/xingyuan/tianquan/iam/announcements')}
                  >
                    {isEn ? 'View All' : '查看更多'}
                  </Button>
                )}
                <Tooltip title={isEn ? 'Refresh' : '刷新公告'}>
                  <Button
                    type="text"
                    size="small"
                    aria-label={isEn ? 'Refresh announcements' : '刷新公告'}
                    icon={<ReloadOutlined spin={announcementsQ.isFetching} />}
                    onClick={() => void announcementsQ.refetch()}
                  />
                </Tooltip>
              </Space>
            }
          >
            {announcementsQ.isPending ? (
              <Skeleton active paragraph={{ rows: 3 }} />
            ) : announcements.length === 0 ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={isEn ? 'No announcements published yet' : '暂未发布公告'}
                />
              </div>
            ) : (
              <div className="portal-ann-list">
                {announcements.map((ann) => (
                  <div
                    key={ann.id}
                    role="button"
                    tabIndex={0}
                    className="portal-ann-row"
                    onClick={() => setViewingAnn(ann)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setViewingAnn(ann)
                      }
                    }}
                  >
                    <Space size={6} style={{ minWidth: 0, flex: 1 }}>
                      {ann.pinned && (
                        <Tag color="gold" icon={<PushpinFilled />} style={{ margin: 0, flexShrink: 0 }}>
                          {isEn ? 'Pinned' : '置顶'}
                        </Tag>
                      )}
                      {ann.priority === 'URGENT' && (
                        <Tag color="error" style={{ margin: 0, flexShrink: 0 }}>
                          {isEn ? 'Urgent' : '紧急'}
                        </Tag>
                      )}
                      {ann.priority === 'IMPORTANT' && (
                        <Tag color="warning" style={{ margin: 0, flexShrink: 0 }}>
                          {isEn ? 'Important' : '重要'}
                        </Tag>
                      )}
                      <Typography.Text ellipsis style={{ fontWeight: ann.pinned ? 600 : 400 }}>
                        {ann.title}
                      </Typography.Text>
                    </Space>
                    <Typography.Text type="secondary" style={{ fontSize: 12, flexShrink: 0 }}>
                      {ann.publishTime ? formatLocalDateTime(ann.publishTime).slice(5, 16) : ''}
                    </Typography.Text>
                  </div>
                ))}
              </div>
            )}

            {annFeed?.canManage && (
              <Flex justify="flex-end" style={{ marginTop: 8 }}>
                <Button
                  type="link"
                  size="small"
                  style={{ paddingRight: 0 }}
                  onClick={() => openUrl('/xingyuan/tianquan/iam/announcements')}
                >
                  {isEn ? 'Publish >' : '前往发布 >'}
                </Button>
              </Flex>
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card variant="borderless" styles={{ body: { padding: '20px 24px' } }}>
            {overviewQ.isPending ? (
              <Skeleton active paragraph={{ rows: 1 }} />
            ) : (
              <Statistic
                title={isEn ? 'Organizations / Departments' : '组织 / 部门'}
                value={data?.orgCount ?? 0}
                suffix={`/ ${data?.deptCount ?? 0}`}
                prefix={<ApartmentOutlined style={{ color: '#2563eb' }} />}
              />
            )}
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card variant="borderless" styles={{ body: { padding: '20px 24px' } }}>
            {overviewQ.isPending ? (
              <Skeleton active paragraph={{ rows: 1 }} />
            ) : (
              <Statistic
                title={isEn ? 'Active Staff' : '在职职员'}
                value={data?.staffCount ?? 0}
                prefix={<TeamOutlined style={{ color: '#4f46e5' }} />}
              />
            )}
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card variant="borderless" styles={{ body: { padding: '20px 24px' } }}>
            {overviewQ.isPending ? (
              <Skeleton active paragraph={{ rows: 1 }} />
            ) : (
              <Statistic
                title={isEn ? 'Online Sessions' : '当前在线会话'}
                value={data?.activeSessionCount ?? 0}
                prefix={<LaptopOutlined style={{ color: '#0ea5e9' }} />}
              />
            )}
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card variant="borderless" styles={{ body: { padding: '20px 24px' } }}>
            {overviewQ.isPending ? (
              <Skeleton active paragraph={{ rows: 1 }} />
            ) : (
              <Statistic
                title={isEn ? 'Subscribed Apps' : '已开通应用'}
                value={data?.subscribedAppCount ?? 0}
                prefix={<AppstoreOutlined style={{ color: '#10b981' }} />}
              />
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Card
            variant="borderless"
            title={isEn ? 'Operation Activity (7 Days)' : '近 7 日操作趋势'}
            extra={
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {isEn ? `Today: ${data?.todayOpLogCount ?? 0}` : `今日: ${data?.todayOpLogCount ?? 0}`}
              </Typography.Text>
            }
          >
            {overviewQ.isPending ? (
              <Skeleton active paragraph={{ rows: 5 }} />
            ) : (
              <TrendBarChart data={data?.opLogTrend ?? []} isEn={isEn} />
            )}
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card
            variant="borderless"
            title={isEn ? 'Staff by Organization' : '各组织职员分布'}
            extra={
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {isEn ? `Roles: ${data?.roleCount ?? 0}` : `角色数: ${data?.roleCount ?? 0}`}
              </Typography.Text>
            }
          >
            {overviewQ.isPending ? (
              <Skeleton active paragraph={{ rows: 5 }} />
            ) : (
              <OrgDistributionChart data={data?.orgStaffStats ?? []} isEn={isEn} />
            )}
          </Card>
        </Col>
      </Row>

      <Modal
        title={viewingAnn?.title ?? (isEn ? 'Announcement' : '企业公告')}
        open={Boolean(viewingAnn)}
        width={620}
        onCancel={() => setViewingAnn(null)}
        footer={
          <Button type="primary" onClick={() => setViewingAnn(null)}>
            {isEn ? 'Close' : '关闭'}
          </Button>
        }
      >
        {viewingAnn && (
          <div>
            <Space wrap size={8} style={{ marginBottom: 12 }}>
              {viewingAnn.pinned && <Tag color="gold">{isEn ? 'Pinned' : '置顶'}</Tag>}
              <Tag color="blue">
                {ANNOUNCEMENT_CATEGORY_LABELS[viewingAnn.category]
                  ? (isEn
                      ? ANNOUNCEMENT_CATEGORY_LABELS[viewingAnn.category].en
                      : ANNOUNCEMENT_CATEGORY_LABELS[viewingAnn.category].zh)
                  : viewingAnn.category}
              </Tag>
              {viewingAnn.publisherName && (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {isEn ? `By ${viewingAnn.publisherName}` : `发布人：${viewingAnn.publisherName}`}
                </Typography.Text>
              )}
              {viewingAnn.publishTime && (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {formatLocalDateTime(viewingAnn.publishTime)}
                </Typography.Text>
              )}
            </Space>
            <div
              style={{
                padding: '14px 16px',
                background: '#f8fafc',
                borderRadius: 8,
                border: '1px solid #e2e8f0',
                whiteSpace: 'pre-wrap',
                lineHeight: 1.75,
                color: '#1e293b',
                maxHeight: 420,
                overflowY: 'auto',
              }}
            >
              {viewingAnn.content}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
