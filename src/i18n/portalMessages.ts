import { useSyncExternalStore } from 'react'
import { tianshuLocale } from '../bridge/tianshuLocale'

export type SupportedLocale = 'zh-CN' | 'en-US'

export function normalizeLocale(raw?: string): SupportedLocale {
  return raw?.toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
}

export function usePortalLocale() {
  const snap = useSyncExternalStore(tianshuLocale.subscribe, tianshuLocale.getSnapshot)
  const locale = normalizeLocale(snap.locale)
  const isEn = locale === 'en-US'
  return {
    locale,
    isEn,
    changing: snap.changing,
    locales: snap.locales,
    setLocale: (next: SupportedLocale) => tianshuLocale.select(next),
  }
}

export function bizDisplayName(bizCode: string, isEn: boolean): string {
  const code = (bizCode || 'ziwei').toLowerCase()
  if (code === 'ziwei') return isEn ? 'Ziwei Core Platform (ziwei)' : '紫微核心域 (ziwei)'
  if (code === 'tianshi') return isEn ? 'Tianshi Consumer & Growth (tianshi)' : '天市经营域 (tianshi)'
  if (code === 'sixiang') return isEn ? 'Sixiang Industry Suite (sixiang)' : '四象产业域 (sixiang)'
  if (code === 'xingyuan') return isEn ? 'Stellar Governance (xingyuan)' : '星垣治理域 (xingyuan)'
  return bizCode
}

const APP_DISPLAY_NAMES: Record<
  string,
  {
    brandZh: string
    brandEn: string
    zh: string
    en: string
    shortZh: string
    shortEn: string
    descZh: string
    descEn: string
  }
> = {
  tianquan: {
    brandZh: '天权',
    brandEn: 'Tianquan',
    zh: '天权 · 身份与权限治理',
    en: 'Tianquan · Identity & IAM',
    shortZh: '身份与权限治理',
    shortEn: 'Identity & IAM',
    descZh: '统一身份认证、企业多组织与职员架构、OAuth2/OIDC 凭据与 RBAC3 细粒度权限治理中心',
    descEn: 'Unified identity authentication, multi-organization & staff directory, OAuth2/OIDC credentials, and RBAC3 fine-grained authorization center.',
  },
  tianshu: {
    brandZh: '天枢',
    brandEn: 'Tianshu',
    zh: '天枢 · 元数据与智能体配置',
    en: 'Tianshu · Metadata & Agent Config',
    shortZh: '元数据与智能体配置',
    shortEn: 'Metadata & Agent Config',
    descZh: '系统业务域与应用环境元数据、企业建模主数据、国际化文案以及智能体（Agent/MCP/Prompt/Skill）注册配置中心',
    descEn: 'System business domain & application metadata, enterprise modeling master data, i18n bundles, and Agent/MCP/Prompt/Skill configuration center.',
  },
  yuheng: {
    brandZh: '玉衡',
    brandEn: 'Yuheng',
    zh: '玉衡 · API 网关与模型接入',
    en: 'Yuheng · API & Model Gateway',
    shortZh: 'API 网关',
    shortEn: 'API Gateway',
    descZh: '多租户网关路由治理、OpenAPI 接口目录同步、MCP 控制面与大模型多渠道代理网关',
    descEn: 'Multi-tenant gateway routing governance, OpenAPI catalog synchronization, MCP control plane, and multi-provider LLM proxy gateway.',
  },
  yaoguang: {
    brandZh: '瑶光',
    brandEn: 'Yaoguang',
    zh: '瑶光 · 知识库与 Wiki',
    en: 'Yaoguang · Knowledge & Wiki',
    shortZh: '知识库与 Wiki',
    shortEn: 'Knowledge & Wiki',
    descZh: '企业多级权限知识库、树状分类字典、混合检索问答助手与 Wiki 协同发布中心',
    descEn: 'Enterprise permission-aware knowledge bases, taxonomy dictionaries, hybrid RAG Q&A assistant, and collaborative Wiki publishing center.',
  },
  tianji: {
    brandZh: '天机',
    brandEn: 'Tianji',
    zh: '天机 · 流程与智能体编排',
    en: 'Tianji · Process & Agent Orchestration',
    shortZh: '流程编排',
    shortEn: 'Process Orchestration',
    descZh: 'BPMN/DMN/CMMN 流程建模发布、运行实例监控、Worker 诊断与智能体会话编排中心',
    descEn: 'BPMN/DMN/CMMN workflow modeling & release, runtime instance monitoring, worker diagnostics, and intelligent agent session orchestration.',
  },
  tianxuan: {
    brandZh: '天璇',
    brandEn: 'Tianxuan',
    zh: '天璇 · 云原生运维与运行治理',
    en: 'Tianxuan · Cloud-Native Ops & Governance',
    shortZh: '云原生运维与运行治理',
    shortEn: 'Cloud-Native Ops & Governance',
    descZh: 'Kubernetes 工作负载/服务发现/容器日志运行控制台、基础设施运维面板汇总、动态配置发布与动态线程池（DTP）实时治理中心',
    descEn: 'Kubernetes workloads, service discovery & pod logs runtime console, infrastructure ops consoles hub, dynamic configuration publishing, and Dynamic Thread Pool (DTP) governance center.',
  },
  chuanshe: {
    brandZh: '传舍',
    brandEn: 'Chuanshe',
    zh: '传舍 · 统一消息中心',
    en: 'Chuanshe · Unified Message Center',
    shortZh: '消息中心',
    shortEn: 'Message Center',
    descZh: '站内信与 SSE 实时推送、外发邮件、模拟短信与沙箱收件箱、Webhook 多管道消息治理中心',
    descEn: 'Multi-channel messaging center covering In-App SSE inbox, external email, simulated SMS sandbox, and webhook delivery.',
  },
  zongren: {
    brandZh: '宗人',
    brandEn: 'Zongren',
    zh: '宗人 · C 端用户与认证中心',
    en: 'Zongren · Consumer Identity & Sessions',
    shortZh: 'C 端用户与认证中心',
    shortEn: 'Consumer Identity & Sessions',
    descZh: 'C 端消费者无密码邮箱验证码/OAuth2.1 PKCE 注册登录、高校 .edu 学术身份核验、独立客户域 JWT 与多设备在线会话治理中心',
    descEn: 'Consumer passwordless Email OTP & OAuth2.1 PKCE sign-in, academic .edu identity verification, isolated customer-realm JWTs, and multi-device session governance.',
  },
  bodu: {
    brandZh: '帛度',
    brandEn: 'Bodu',
    zh: '帛度 · 会员与权益配额中心',
    en: 'Bodu · Membership & Entitlements',
    shortZh: '会员与权益配额中心',
    shortEn: 'Membership & Entitlements',
    descZh: 'C 端产品会员等级与功能权益矩阵、订阅有效期的生命周期管理、周期额度与永久加油包双桶配额账本中心',
    descEn: 'Consumer membership tiers & feature entitlement matrix, subscription lifecycle management, and periodic/permanent dual-bucket quota ledger center.',
  },
  liesi: {
    brandZh: '列肆',
    brandEn: 'Liesi',
    zh: '列肆 · 活动与营销中心',
    en: 'Liesi · Campaigns & Growth',
    shortZh: '活动与营销中心',
    shortEn: 'Campaigns & Growth',
    descZh: 'C 端新客与学术先锋营销活动、一码一用及公测通用兑换码批次核销、双边邀请裂变与跨服务权益发放中心',
    descEn: 'Consumer launch & academic scholar campaigns, single-use and public promo redeem codes, bilateral referral growth, and automated reward fulfillment.',
  },
  'tianquan-shoubing': {
    brandZh: '身份与安全',
    brandEn: 'Identity & Security',
    zh: '身份与安全',
    en: 'Identity & Security',
    shortZh: '身份与安全',
    shortEn: 'Identity & Security',
    descZh: 'OAuth2/OIDC 统一身份与会话安全中心',
    descEn: 'OAuth2/OIDC unified identity and session security center.',
  },
  'tianquan-jianshen': {
    brandZh: '权限治理',
    brandEn: 'Permission Governance',
    zh: '权限治理',
    en: 'Permission Governance',
    shortZh: '权限治理',
    shortEn: 'Permission Governance',
    descZh: 'RBAC3 角色继承与资源授权中心',
    descEn: 'RBAC3 role inheritance and resource authorization center.',
  },
}

export function appBrandName(appCode: string, fallbackName: string, isEn: boolean): string {
  const hit = APP_DISPLAY_NAMES[appCode]
  if (hit) return isEn ? hit.brandEn : hit.brandZh
  return fallbackName || appCode
}

export function appDisplayName(appCode: string, fallbackName: string, isEn: boolean): string {
  const hit = APP_DISPLAY_NAMES[appCode]
  if (hit) return isEn ? hit.en : hit.zh
  return fallbackName || appCode
}

export function appShortTitle(appCode: string, fallbackName: string, isEn: boolean): string {
  const hit = APP_DISPLAY_NAMES[appCode]
  if (hit) return isEn ? hit.shortEn : hit.shortZh
  return fallbackName || appCode
}

export function appDescription(appCode: string, isEn: boolean): string {
  const hit = APP_DISPLAY_NAMES[appCode]
  if (!hit) return ''
  return isEn ? hit.descEn : hit.descZh
}

const GROUP_LABELS: Record<string, { zh: string; en: string }> = {
  // Tianquan
  '组织与用户': { zh: '组织与用户', en: 'Organization & Users' },
  '授权': { zh: '授权与角色', en: 'Authorization & Roles' },
  '授权与角色': { zh: '授权与角色', en: 'Authorization & Roles' },
  '身份与安全': { zh: '身份与安全', en: 'Identity & Security' },
  '企业公告': { zh: '企业公告', en: 'Announcements' },
  '门户工作台': { zh: '门户工作台', en: 'Portal Workbench' },
  '应用工作台': { zh: '应用工作台', en: 'App Workbench' },
  // Tianshu
  '元数据': { zh: '系统元数据', en: 'System Metadata' },
  '系统元数据': { zh: '系统元数据', en: 'System Metadata' },
  '智能体与 AI 资产': { zh: '智能体与 AI 资产', en: 'Agent & AI Assets' },
  'AI 资源': { zh: '智能体与 AI 资产', en: 'Agent & AI Assets' },
  '超级智能 (SI)': { zh: '智能体与 AI 资产', en: 'Agent & AI Assets' },
  '超级智能与 Agent (SI)': { zh: '智能体与 AI 资产', en: 'Agent & AI Assets' },
  '企业建模基础资料': { zh: '企业建模基础资料', en: 'Enterprise Master Data' },
  '运行态': { zh: '运行态', en: 'Runtime' },
  '配置管理': { zh: '配置管理', en: 'Configuration' },
  // Tianxuan
  '运行概览': { zh: '运行概览', en: 'Runtime Overview' },
  '运行总览': { zh: '运行总览', en: 'Runtime Overview' },
  '运行治理': { zh: '运行治理', en: 'Runtime Governance' },
  '运维面板汇总': { zh: '运维面板汇总', en: 'Ops Consoles Hub' },
  '动态线程池': { zh: '动态线程池 (DTP)', en: 'Dynamic Thread Pools (DTP)' },
  '动态线程池 (DTP)': { zh: '动态线程池 (DTP)', en: 'Dynamic Thread Pools (DTP)' },
  '线程池治理': { zh: '线程池治理', en: 'Dynamic Thread Pools' },
  'Kubernetes 运行控制台': { zh: 'Kubernetes 运行控制台', en: 'Kubernetes Runtime Console' },
  'K8s 云原生面板': { zh: 'K8s 云原生面板', en: 'Kubernetes Runtime Console' },
  '动态配置与实例治理': { zh: '动态配置与实例治理', en: 'Dynamic Config & Instances' },
  '动态配置与运行': { zh: '动态配置与运行', en: 'Dynamic Config & Instances' },
  // Yuheng
  '网关治理': { zh: '网关治理', en: 'Gateway Governance' },
  'MCP': { zh: 'MCP 控制面', en: 'MCP Control Plane' },
  '模型网关': { zh: '模型网关', en: 'Model Gateway' },
  '观测与审计': { zh: '观测与审计', en: 'Observability & Audit' },
  // Yaoguang
  '知识管理': { zh: '知识管理', en: 'Knowledge Management' },
  '企业知识': { zh: '企业知识', en: 'Enterprise Knowledge' },
  '检索与问答': { zh: '检索与问答', en: 'Retrieval & Q&A' },
  // Tianji
  '编排设计': { zh: '编排设计', en: 'Orchestration Design' },
  '运行监控': { zh: '运行监控', en: 'Runtime Monitoring' },
  '运维诊断': { zh: '运维诊断', en: 'Ops Diagnostics' },
  // Tianshi (Zongren / Bodu / Liesi)
  '用户治理': { zh: '用户治理', en: 'Customer Governance' },
  '客户端与安全': { zh: '客户端与安全', en: 'Client Apps & Sessions' },
  '会员与套餐': { zh: '会员与套餐', en: 'Plans & Subscriptions' },
  '配额账本': { zh: '配额账本', en: 'Quota Wallets & Ledger' },
  '营销增长': { zh: '营销增长', en: 'Campaigns & Growth' },
  '兑换与裂变': { zh: '兑换与裂变', en: 'Redeem Codes & Referrals' },
}

export function localizeGroupLabel(rawGroup: string | undefined, isEn: boolean): string {
  if (!rawGroup) return ''
  const hit = GROUP_LABELS[rawGroup]
  if (hit) return isEn ? hit.en : hit.zh
  return rawGroup
}

const PAGE_TITLES_BY_CODE: Record<string, { zh: string; en: string }> = {
  // App Workbenches
  'tianquan.workbench': { zh: '天权', en: 'Tianquan' },
  'tianshu.workbench': { zh: '天枢', en: 'Tianshu' },
  'yuheng.workbench': { zh: '玉衡', en: 'Yuheng' },
  'yaoguang.workbench': { zh: '瑶光', en: 'Yaoguang' },
  'tianji.workbench': { zh: '天机', en: 'Tianji' },
  'tianxuan.workbench': { zh: '天璇', en: 'Tianxuan' },
  'chuanshe.workbench': { zh: '传舍', en: 'Chuanshe' },
  'zongren.workbench': { zh: '宗人', en: 'Zongren' },
  'bodu.workbench': { zh: '帛度', en: 'Bodu' },
  'liesi.workbench': { zh: '列肆', en: 'Liesi' },
  'tianquan-shoubing.workbench': { zh: '身份与安全', en: 'Identity & Security' },
  'tianquan-jianshen.workbench': { zh: '权限治理', en: 'Permission Governance' },
  // Tianquan
  'tianquan.page.tenants': { zh: '租户管理', en: 'Tenants' },
  'tianquan.page.regions': { zh: '监管区划', en: 'Regulatory Regions' },
  'tianquan.page.orgs': { zh: '组织管理', en: 'Organizations' },
  'tianquan.page.depts': { zh: '部门管理', en: 'Departments' },
  'tianquan.page.positions': { zh: '岗位管理', en: 'Positions' },
  'tianquan.page.staffs': { zh: '职员管理', en: 'Staff Directory' },
  'tianquan.page.users': { zh: '用户管理', en: 'Users' },
  'tianquan.page.roles': { zh: '角色与权限', en: 'Roles & Permissions' },
  'tianquan.page.catalog': { zh: '资源目录', en: 'Resource Catalog' },
  'tianquan.page.oauth.clients': { zh: 'OAuth 客户端', en: 'OAuth Clients' },
  'tianquan.page.oauth.servers': { zh: '资源服务器', en: 'Resource Servers' },
  'tianquan.page.security.sessions': { zh: '登录设备与会话', en: 'Devices & Sessions' },
  'tianquan.page.security.loginLogs': { zh: '登录日志', en: 'Sign-In Logs' },
  'tianquan.page.security.keys': { zh: '签名密钥', en: 'Signing Keys (JWKS)' },
  'tianquan.page.oplogs': { zh: '操作日志', en: 'Operation Logs' },
  'tianquan.page.announcements': { zh: '公告管理', en: 'Announcements' },
  // Tianshu
  'tianshu.page.siAgents': { zh: 'Agent 注册', en: 'Agent Registry' },
  'tianshu.page.siAgents.new': { zh: '新建 Agent', en: 'Register Agent' },
  'tianshu.page.siAgents.detail': { zh: '编辑 Agent', en: 'Edit Agent' },
  'tianshu.page.siMcps': { zh: 'MCP 注册', en: 'MCP Registry' },
  'tianshu.page.siMcps.new': { zh: '新建 MCP 服务', en: 'Register MCP Server' },
  'tianshu.page.siMcps.detail': { zh: '编辑 MCP 服务', en: 'Edit MCP Server' },
  'tianshu.page.bizs': { zh: '业务域管理', en: 'Business Domains' },
  'tianshu.page.envs': { zh: '环境管理', en: 'Environments' },
  'tianshu.page.apps': { zh: '应用管理', en: 'Applications' },
  'tianshu.page.namespaces': { zh: '命名空间', en: 'Namespaces' },
  'tianshu.page.bindings': { zh: '作用域绑定', en: 'Scope Bindings' },
  'tianshu.page.resourceMetadata': { zh: '元数据资源目录', en: 'Resource Metadata' },
  'tianshu.page.i18n': { zh: '国际化文案', en: 'I18n Messages' },
  'tianshu.page.prompts': { zh: 'Prompt 管理', en: 'Prompt Management' },
  'tianshu.page.skills': { zh: 'Skill 管理', en: 'Skill Management' },
  'tianshu.page.siCatalog': { zh: 'Agent 注册', en: 'Agent Registry' },
  'tianshu.page.siMatrix': { zh: '多环境版本', en: 'Multi-Env Versions' },
  'tianshu.page.modeling.currencies': { zh: '币种管理', en: 'Currencies' },
  'tianshu.page.modeling.exchangeRates': { zh: '汇率管理', en: 'Exchange Rates' },
  'tianshu.page.modeling.functionTypes': { zh: '职能类型', en: 'Function Types' },
  'tianshu.page.modeling.adminRegions': { zh: '行政区划', en: 'Administrative Divisions' },
  'tianshu.page.modeling.taxIdTypes': { zh: '注册与纳税标识', en: 'Tax & Registration IDs' },
  'tianshu.page.modeling.industries': { zh: '行业分类', en: 'Industry Classification' },
  'tianshu.page.registry': { zh: '服务注册中心', en: 'Service Registry' },
  'tianshu.page.configs': { zh: '配置项管理', en: 'Dynamic Configs' },
  'tianshu.page.instances': { zh: '配置客户端', en: 'Config Clients' },
  'tianshu.page.publishTasks': { zh: '发布任务', en: 'Publish Tasks' },
  'tianshu.page.cache': { zh: '缓存一致性', en: 'Cache Consistency' },
  'tianshu.page.operationLogs': { zh: '运行操作日志', en: 'Operation Audit' },
  // Tianxuan (DB menu codes + workbench-1 pageIds)
  'tianxuan.page.dashboard': { zh: '运行总览报表', en: 'Runtime Overview & Reports' },
  'tianxuan.page.logs': { zh: '系统运行日志', en: 'System Runtime Logs' },
  'tianxuan.dashboard': { zh: '运行总览报表', en: 'Runtime Overview & Reports' },
  'tianxuan.page.dtp': { zh: '运行总览报表', en: 'Runtime Overview & Reports' },
  'tianxuan.page.dtp.executors': { zh: '线程池实例', en: 'Thread Pool Executors' },
  'tianxuan.dtp.executors': { zh: '线程池实例', en: 'Thread Pool Executors' },
  'tianxuan.page.dtp.audit': { zh: '治理审计日志', en: 'DTP Governance Audit' },
  'tianxuan.dtp.audit': { zh: '治理审计日志', en: 'DTP Governance Audit' },
  'tianxuan.page.k8s.workloads': { zh: '工作负载', en: 'K8s Workloads' },
  'tianxuan.k8s.workloads': { zh: '工作负载', en: 'K8s Workloads' },
  'tianxuan.page.k8s.services': { zh: '服务发现与端点', en: 'Services & Endpoints' },
  'tianxuan.k8s.services': { zh: '服务发现与端点', en: 'Services & Endpoints' },
  'tianxuan.page.k8s.pods': { zh: 'Pod 实例诊断', en: 'Pod Diagnostics & Logs' },
  'tianxuan.k8s.pods': { zh: 'Pod 实例诊断', en: 'Pod Diagnostics & Logs' },
  'tianxuan.page.k8s.events': { zh: '集群事件流', en: 'Cluster Events' },
  'tianxuan.k8s.events': { zh: '集群事件流', en: 'Cluster Events' },
  'tianxuan.page.k8s.configmaps': { zh: 'ConfigMap 字典', en: 'ConfigMap Dictionary' },
  'tianxuan.k8s.configmaps': { zh: 'ConfigMap 字典', en: 'ConfigMap Dictionary' },
  'tianxuan.page.config.items': { zh: '动态配置列表', en: 'Dynamic Configurations' },
  'tianxuan.config.items': { zh: '动态配置列表', en: 'Dynamic Configurations' },
  'tianxuan.page.config.publishes': { zh: '配置发布任务', en: 'Config Publish Tasks' },
  'tianxuan.config.publishes': { zh: '配置发布任务', en: 'Config Publish Tasks' },
  'tianxuan.page.config.instances': { zh: '配置客户端实例', en: 'Config Client Instances' },
  'tianxuan.config.instances': { zh: '配置客户端实例', en: 'Config Client Instances' },
  'tianxuan.page.config.cache': { zh: '缓存一致性巡检', en: 'Cache Consistency Check' },
  'tianxuan.config.cache': { zh: '缓存一致性巡检', en: 'Cache Consistency Check' },
  'tianxuan.page.config.oplogs': { zh: '配置操作审计', en: 'Config Operation Audit' },
  'tianxuan.config.oplogs': { zh: '配置操作审计', en: 'Config Operation Audit' },
  'tianxuan.page.ops.pve': { zh: 'PVE 虚拟化控制台', en: 'Proxmox VE Console' },
  'tianxuan.page.ops.ceph': { zh: 'Ceph 存储控制台', en: 'Ceph Storage Dashboard' },
  'tianxuan.page.ops.rancher': { zh: 'Rancher 集群管理', en: 'Rancher Cluster Manager' },
  'tianxuan.page.ops.headlamp': { zh: 'Headlamp K8s 面板', en: 'Headlamp K8s Console' },
  'tianxuan.page.ops.hubble': { zh: 'Hubble 网络观测', en: 'Cilium Hubble UI' },
  'tianxuan.page.ops.grafana': { zh: 'Grafana 可观测大盘', en: 'Grafana Dashboards' },
  'tianxuan.page.ops.prometheus': { zh: 'Prometheus 指标查询', en: 'Prometheus Metrics' },
  'tianxuan.page.ops.alertmanager': { zh: 'Alertmanager 告警', en: 'Alertmanager Console' },
  'tianxuan.page.ops.argocd': { zh: 'Argo CD 持续交付', en: 'Argo CD GitOps' },
  'tianxuan.page.ops.gitlab': { zh: 'GitLab 代码与 CI', en: 'GitLab & CI/CD' },
  'tianxuan.page.ops.harbor': { zh: 'Harbor 镜像仓库', en: 'Harbor Registry' },
  'tianxuan.page.ops.nexus': { zh: 'Nexus 制品仓库', en: 'Nexus Repository' },
  'tianxuan.page.ops.rabbitmq': { zh: 'RabbitMQ 消息队列', en: 'RabbitMQ Management' },
  'tianxuan.page.ops.redis': { zh: 'Redis Insight 面板', en: 'Redis Insight' },
  // Yuheng
  'yuheng.page.dashboard': { zh: '网关总览', en: 'Gateway Overview' },
  'yuheng.page.yuheng.groups': { zh: '网关组管理', en: 'Gateway Groups' },
  'yuheng.page.applications': { zh: '应用与凭据', en: 'Apps & Credentials' },
  'yuheng.page.openapi.sync': { zh: 'OpenAPI 同步', en: 'OpenAPI Sync' },
  'yuheng.page.interface.catalog': { zh: '接口目录', en: 'Interface Catalog' },
  'yuheng.page.mcp.servers': { zh: 'MCP 控制面', en: 'MCP Servers' },
  'yuheng.page.llm.configuration': { zh: '模型与渠道', en: 'LLM Models & Channels' },
  'yuheng.page.observability.traces': { zh: '调用观测', en: 'Call Traces' },
  'yuheng.page.audit': { zh: '网关审计日志', en: 'Gateway Audit Logs' },
  // Yaoguang
  'yaoguang.page.knowledge': { zh: '知识库工作区', en: 'Knowledge Workspace' },
  'yaoguang.page.categories': { zh: '知识分类字典', en: 'Knowledge Taxonomy' },
  'yaoguang.page.wiki': { zh: 'Wiki 与知识图谱', en: 'Wiki & Knowledge Graph' },
  'yaoguang.page.assistant': { zh: '知识问答助手', en: 'RAG Q&A Assistant' },
  'yaoguang.page.retrieval': { zh: '召回与权限测试', en: 'Retrieval & ACL Debug' },
  'yaoguang.page.jobs': { zh: '索引任务监控', en: 'Indexing Jobs' },
  // Tianji
  'tianji.page.defs': { zh: '流程设计', en: 'Workflow Definitions' },
  'tianji.page.processInstances': { zh: '流程实例查找', en: 'Process Instances' },
  'tianji.page.runs': { zh: '运行记录', en: 'Agent & Flow Runs' },
  'tianji.page.cases': { zh: '案件查询', en: 'CMMN Cases' },
  'tianji.page.workerFailures': { zh: 'Worker 失败观察', en: 'Worker Failures' },
  'tianji.page.processReleases': { zh: '流程发布元数据', en: 'Release Metadata' },
  'tianji.page.processCorrelations': { zh: '流程关联查询', en: 'Process Correlations' },
  // Ziwei — Chuanshe Message Center
  'chuanshe.page.overview': { zh: '消息运营概览', en: 'Message Overview' },
  'chuanshe.page.templates': { zh: '消息模板', en: 'Message Templates' },
  'chuanshe.page.dispatches': { zh: '投递与日志', en: 'Dispatches & Logs' },
  'chuanshe.page.sandbox': { zh: '模拟与沙箱收件箱', en: 'Sandbox Inbox' },
  // Tianshi — Zongren / Bodu / Liesi
  'zongren.page.overview': { zh: '用户经营概览', en: 'Customer Overview' },
  'zongren.overview': { zh: '用户经营概览', en: 'Customer Overview' },
  'zongren.page.customers': { zh: 'C 端用户目录', en: 'Customer Directory' },
  'zongren.customers': { zh: 'C 端用户目录', en: 'Customer Directory' },
  'zongren.page.clients': { zh: '消费端应用接入', en: 'Client Apps (PKCE)' },
  'zongren.clients': { zh: '消费端应用接入', en: 'Client Apps (PKCE)' },
  'zongren.page.sessions': { zh: '在线设备与会话', en: 'Online Devices & Sessions' },
  'zongren.sessions': { zh: '在线设备与会话', en: 'Online Devices & Sessions' },
  'bodu.page.overview': { zh: '会员经营概览', en: 'Membership Overview' },
  'bodu.overview': { zh: '会员经营概览', en: 'Membership Overview' },
  'bodu.page.plans': { zh: '会员套餐与权益矩阵', en: 'Plans & Entitlement Matrix' },
  'bodu.plans': { zh: '会员套餐与权益矩阵', en: 'Plans & Entitlement Matrix' },
  'bodu.page.subscriptions': { zh: '会员订阅与发放', en: 'Subscriptions & Grants' },
  'bodu.subscriptions': { zh: '会员订阅与发放', en: 'Subscriptions & Grants' },
  'bodu.page.quotas': { zh: '额度钱包与流水账本', en: 'Quota Wallets & Ledger' },
  'bodu.quotas': { zh: '额度钱包与流水账本', en: 'Quota Wallets & Ledger' },
  'liesi.page.overview': { zh: '营销转化概览', en: 'Growth & Campaign Overview' },
  'liesi.overview': { zh: '营销转化概览', en: 'Growth & Campaign Overview' },
  'liesi.page.campaigns': { zh: '营销活动管理', en: 'Marketing Campaigns' },
  'liesi.campaigns': { zh: '营销活动管理', en: 'Marketing Campaigns' },
  'liesi.page.redeem': { zh: '兑换码批次与核销', en: 'Redeem Code Batches' },
  'liesi.redeem': { zh: '兑换码批次与核销', en: 'Redeem Code Batches' },
  'liesi.page.referrals': { zh: '邀请裂变与奖励日志', en: 'Referrals & Reward Logs' },
  'liesi.referrals': { zh: '邀请裂变与奖励日志', en: 'Referrals & Reward Logs' },
}

const PAGE_TITLES_BY_ZH: Record<string, string> = Object.fromEntries(
  Object.values(PAGE_TITLES_BY_CODE).map((v) => [v.zh, v.en]),
)

export function localizePageTitle(pageCode: string | undefined, rawTitle: string, isEn: boolean): string {
  if (pageCode && PAGE_TITLES_BY_CODE[pageCode]) {
    return isEn ? PAGE_TITLES_BY_CODE[pageCode].en : rawTitle || PAGE_TITLES_BY_CODE[pageCode].zh
  }
  if (isEn && rawTitle && PAGE_TITLES_BY_ZH[rawTitle]) {
    return PAGE_TITLES_BY_ZH[rawTitle]
  }
  return rawTitle
}
