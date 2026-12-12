import { useQuery } from '@tanstack/react-query'
import { ApartmentOutlined, AppstoreOutlined, LaptopOutlined, TeamOutlined } from '@ant-design/icons'
import { Card, Col, Empty, Row, Skeleton, Statistic, Typography } from 'antd'
import type { EnterpriseNavigationItem } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { portalAuth, type DashboardOverview } from '../auth/portalAuth'
import { usePortalLocale } from '../i18n/portalMessages'
import type { PlatformKey } from '../manifest/types'
import { resources } from '../permissions/resources'
import { PLATFORM_KEYS, type SummaryAdapters } from '../summary/platformSummaryFacade'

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
    label: '配置中心',
    path: '/xingyuan/tianshu/registry',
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
    label: '运行治理',
    path: '/xingyuan/tianxuan/workbench',
    workbenchPath: '/xingyuan/tianxuan/workbench',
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

export const PortalHomePage = ({ scope = 'anonymous' }: PortalHomePageProps) => {
  const { isEn } = usePortalLocale()

  const overviewQ = useQuery<DashboardOverview>({
    queryKey: ['portal', 'dashboard-overview', scope],
    queryFn: ({ signal }) => portalAuth.loadDashboardOverview(signal),
    staleTime: 30_000,
  })

  const data = overviewQ.data

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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
    </div>
  )
}
