import { ArrowRightOutlined, RobotOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Result, Space, Tag, Typography } from 'antd'
import { standaloneEntry } from '../manifest/loader'
import type { PlatformKey } from '../manifest/types'
import { useOptionalWorkbenchNavigation } from '../app/workbench/WorkbenchTabs'
import { usePortalLocale } from '../i18n/portalMessages'

export interface AgentDeepLinkSpec {
  readonly id: string
  readonly platformKey: PlatformKey
  readonly title: string
  readonly titleEn: string
  readonly description: string
  readonly descriptionEn: string
  readonly canonicalUrl: string
  readonly expectedPattern: string
}

export const AGENT_DEEP_LINKS: readonly AgentDeepLinkSpec[] = [
  {
    id: 'agent.task.configs',
    platformKey: 'tianshu',
    title: '配置发布',
    titleEn: 'SI & Agent Catalog',
    description: '查看并管理平台元数据、AI 提示词与超级智能资源目录',
    descriptionEn: 'Browse and govern platform metadata, AI prompts, and SI resource catalog',
    canonicalUrl: '/xingyuan/tianshu/publish-tasks',
    expectedPattern: '/publish-tasks',
  },
  {
    id: 'agent.task.apis',
    platformKey: 'yuheng',
    title: 'API 接口',
    titleEn: 'API Catalog',
    description: '检视网关接口目录、路由与限流策略',
    descriptionEn: 'Inspect gateway interface catalog, routing, and rate-limit policies',
    canonicalUrl: '/xingyuan/yuheng/interface-catalog',
    expectedPattern: '/interface-catalog',
  },
  {
    id: 'agent.task.roles',
    platformKey: 'tianquan',
    title: '角色权限',
    titleEn: 'Roles & IAM',
    description: '管理角色继承、数据权限与资源目录',
    descriptionEn: 'Manage RBAC3 role inheritance, data scopes, and resource catalog',
    canonicalUrl: '/xingyuan/tianquan/workbench',
    expectedPattern: '/workbench',
  },
] as const

export interface AgentPageProps {
  readonly hasSession?: boolean
}

export const AgentPage = ({ hasSession = false }: AgentPageProps) => {
  const workbench = useOptionalWorkbenchNavigation()
  const { isEn } = usePortalLocale()

  return (
    <div className="portal-agent-page" data-testid="agent-page">
      <Card
        size="small"
        title={(
          <Space size={8}>
            <RobotOutlined />
            <span>{isEn ? 'Stellar Agent Assistant' : '星垣 Agent 助手'}</span>
          </Space>
        )}
        extra={<Typography.Text type="secondary">{isEn ? 'Pinned Entry · Preserves Open Tabs' : '固定入口 · 保留业务工作页签'}</Typography.Text>}
      >
        <div className="portal-agent-tasks">
          {AGENT_DEEP_LINKS.map((task) => {
            const catalog = workbench?.catalogs[task.platformKey]
            const bindingConfigured = Boolean(standaloneEntry(task.platformKey))
            const deniedByCatalog =
              catalog?.status === 'denied'
              || catalog?.status === 'failed'
              || (catalog?.status === 'ready'
                && !catalog.pages.some((page) => page.pattern === task.expectedPattern))
            const disabledReason = !bindingConfigured
              ? (isEn ? 'Entry not configured' : '子应用入口未配置')
              : deniedByCatalog
                ? (isEn ? 'No access permission' : '当前身份无权访问')
                : undefined
            const displayTitle = isEn ? task.titleEn : task.title
            const displayDesc = isEn ? task.descriptionEn : task.description

            return (
              <Card key={task.id} size="small" className="portal-agent-task-card">
                <Space direction="vertical" size={6} style={{ width: '100%' }}>
                  <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                    <Typography.Text strong>{displayTitle}</Typography.Text>
                    {disabledReason && <Tag color="warning">{disabledReason}</Tag>}
                  </Space>
                  <Typography.Text type="secondary">{displayDesc}</Typography.Text>
                  <Button
                    type="link"
                    size="small"
                    disabled={Boolean(disabledReason)}
                    icon={<ArrowRightOutlined />}
                    onClick={() => workbench?.openUrl(task.canonicalUrl)}
                    style={{ paddingInline: 0 }}
                  >
                    {isEn ? `Open ${displayTitle}` : `进入${displayTitle}`}
                  </Button>
                </Space>
              </Card>
            )
          })}
        </div>
      </Card>

      {!hasSession ? (
        <Result
          status="info"
          title={isEn ? 'Sign in to use Stellar Knowledge Assistant' : '登录后可使用星垣知识助手'}
          subTitle={isEn ? 'Yaoguang knowledge permissions mount after session verification. Portal never caches knowledge content.' : '瑶光知识库权限将在当前会话验证后挂载，Portal 不缓存知识内容。'}
        />
      ) : !standaloneEntry('yaoguang') ? (
        <Alert
          type="warning"
          showIcon
          title={isEn ? 'Yaoguang assistant entry is not configured; quick tasks remain available.' : '瑶光知识助手未配置子应用入口，业务快捷任务仍可正常使用。'}
        />
      ) : null}
    </div>
  )
}
