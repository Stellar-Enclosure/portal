import { BellOutlined, CheckOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  Badge,
  Button,
  Divider,
  Drawer,
  Empty,
  Modal,
  Segmented,
  Space,
  Spin,
  Tag,
  Typography,
  message,
} from 'antd'
import { useCallback, useEffect, useRef, useState } from 'react'
import { MarkdownContent, markdownToPlainText } from '../components/MarkdownContent'

export interface StaffInboxMessage {
  readonly itemId: string
  readonly broadcast: boolean
  readonly taskId: string
  readonly sourceType: string
  readonly sourceRefId: string
  readonly category: string
  readonly severity: string
  readonly title: string
  readonly bodyText: string
  readonly actionUrl: string
  readonly read: boolean
  readonly readAt?: string | null
  readonly createdAt: string
}

interface InboxPageEnvelope {
  readonly success: boolean
  readonly data?: {
    readonly records: readonly StaffInboxMessage[]
    readonly total: number
  }
}

interface UnreadEnvelope {
  readonly success: boolean
  readonly data?: {
    readonly totalUnread: number
    readonly bySourceType: Record<string, number>
  }
}

export interface PortalInboxBellProps {
  readonly userKey: string
  readonly isEn: boolean
  readonly onOpenUrl?: (url: string) => void
}

const API_BASE = '/chuanshe/api/v1/chuanshe/staff/inbox'

async function resolveBearerToken(signal?: AbortSignal): Promise<string | null> {
  const bridge = window.__STELLAR_TIANQUAN_AUTH__
  if (!bridge) return null
  try {
    const fresh = await bridge.ensureFreshAccessToken(signal)
    if (fresh?.trim()) return fresh.trim()
  } catch {
    // ignore refresh race
  }
  const cached = bridge.getAccessToken()
  return cached?.trim() || null
}

function severityColor(sev: string): string {
  if (sev === 'URGENT') return 'red'
  if (sev === 'WARNING') return 'gold'
  return 'blue'
}

function sourceLabel(src: string, isEn: boolean): string {
  switch (src) {
    case 'ENTERPRISE':
      return isEn ? 'Enterprise' : '企业通知'
    case 'AGENT':
      return isEn ? 'Agent' : '智能体'
    case 'RULE_ENGINE':
      return isEn ? 'Rule Alert' : '规则引擎'
    case 'SCHEDULE':
      return isEn ? 'Schedule' : '定时任务'
    default:
      return src
  }
}

export function PortalInboxBell({ userKey, isEn }: PortalInboxBellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedMessage, setSelectedMessage] = useState<StaffInboxMessage | null>(null)
  const [filterTab, setFilterTab] = useState<string>('ALL')
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState<readonly StaffInboxMessage[]>([])
  const activeUserRef = useRef(userKey)

  useEffect(() => {
    activeUserRef.current = userKey
  }, [userKey])

  const loadUnreadCount = useCallback(async (signal?: AbortSignal) => {
    const token = await resolveBearerToken(signal)
    if (!token || signal?.aborted) return
    try {
      const resp = await globalThis.fetch(`${API_BASE}/unread-count`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        credentials: 'same-origin',
        signal,
      })
      if (!resp.ok) return
      const body = (await resp.json()) as UnreadEnvelope
      if (!signal?.aborted && activeUserRef.current === userKey && body.success && body.data) {
        setUnreadCount(body.data.totalUnread ?? 0)
      }
    } catch {
      // silent degrade when Chuanshe is offline or request aborted
    }
  }, [userKey])

  const loadInboxItems = useCallback(
    async (tab: string, signal?: AbortSignal) => {
      const token = await resolveBearerToken(signal)
      if (!token || signal?.aborted) return
      setLoading(true)
      try {
        const params = new URLSearchParams({ pageNo: '1', pageSize: '30' })
        if (tab === 'UNREAD') params.set('unreadOnly', 'true')
        else if (tab === 'ENTERPRISE' || tab === 'AGENT' || tab === 'RULE_ENGINE' || tab === 'SCHEDULE') {
          params.set('sourceType', tab)
        }
        const resp = await globalThis.fetch(`${API_BASE}?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          credentials: 'same-origin',
          signal,
        })
        if (!resp.ok) {
          if (!signal?.aborted) setItems([])
          return
        }
        const body = (await resp.json()) as InboxPageEnvelope
        if (!signal?.aborted && activeUserRef.current === userKey && body.success && body.data) {
          setItems(body.data.records ?? [])
        }
      } catch {
        // ignore abort/network error
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [userKey],
  )

  useEffect(() => {
    const controller = new AbortController()
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined

    queueMicrotask(() => {
      if (!controller.signal.aborted) {
        void loadUnreadCount(controller.signal)
      }
    })

    const connectSse = async () => {
      if (controller.signal.aborted) return
      const token = await resolveBearerToken(controller.signal)
      if (!token || controller.signal.aborted) return
      try {
        const resp = await globalThis.fetch(`${API_BASE}/stream`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          credentials: 'same-origin',
          signal: controller.signal,
        })
        if (!resp.ok || !resp.body) {
          reconnectTimer = setTimeout(() => void connectSse(), 30_000)
          return
        }
        const reader = resp.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let eventName = 'message'

        while (!controller.signal.aborted) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''
          for (const rawLine of lines) {
            const line = rawLine.trimEnd()
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim()
            } else if (line.startsWith('data:')) {
              const rawData = line.slice(5).trim()
              if (!rawData) continue
              try {
                const parsed = JSON.parse(rawData) as Record<string, unknown>
                if (eventName === 'connected' && typeof parsed.totalUnread === 'number') {
                  setUnreadCount(parsed.totalUnread)
                } else if (eventName === 'message' && typeof parsed.itemId === 'string') {
                  const incoming = parsed as unknown as StaffInboxMessage
                  setUnreadCount((prev) => prev + 1)
                  setItems((prev) => {
                    if (prev.some((m) => m.itemId === incoming.itemId)) return prev
                    return [incoming, ...prev]
                  })
                }
              } catch {
                // ignore malformed SSE chunk
              }
            } else if (line === '') {
              eventName = 'message'
            }
          }
        }
        if (!controller.signal.aborted) {
          reconnectTimer = setTimeout(() => void connectSse(), 3_000)
        }
      } catch {
        if (!controller.signal.aborted) {
          reconnectTimer = setTimeout(() => void connectSse(), 20_000)
        }
      }
    }

    if (typeof ReadableStream !== 'undefined') {
      void connectSse()
    }
    const fallbackPollTimer = setInterval(() => {
      void loadUnreadCount(controller.signal)
    }, 60_000)

    return () => {
      controller.abort()
      if (reconnectTimer) clearTimeout(reconnectTimer)
      clearInterval(fallbackPollTimer)
    }
  }, [userKey, loadUnreadCount])

  useEffect(() => {
    if (!drawerOpen) return
    const controller = new AbortController()
    queueMicrotask(() => {
      if (!controller.signal.aborted) {
        void loadInboxItems(filterTab, controller.signal)
      }
    })
    return () => controller.abort()
  }, [drawerOpen, filterTab, loadInboxItems])

  const handleOpenMessage = async (item: StaffInboxMessage) => {
    setSelectedMessage(item)
    if (!item.read) {
      const token = await resolveBearerToken()
      if (token) {
        try {
          const resp = await globalThis.fetch(`${API_BASE}/${encodeURIComponent(item.itemId)}/read`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
            credentials: 'same-origin',
          })
          if (resp.ok) {
            setItems((prev) =>
              prev.map((m) => (m.itemId === item.itemId ? { ...m, read: true } : m)),
            )
            setSelectedMessage((prev) =>
              prev && prev.itemId === item.itemId ? { ...prev, read: true } : prev,
            )
            setUnreadCount((prev) => Math.max(0, prev - 1))
          }
        } catch {
          // ignore
        }
      }
    }
  }

  const handleMarkAllRead = async () => {
    const token = await resolveBearerToken()
    if (!token) return
    try {
      const resp = await globalThis.fetch(`${API_BASE}/read-all`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        credentials: 'same-origin',
      })
      if (resp.ok) {
        setItems((prev) => prev.map((m) => ({ ...m, read: true })))
        setUnreadCount(0)
        message.success(isEn ? 'All messages marked as read' : '已全部标记为已读')
      }
    } catch {
      // ignore
    }
  }

  return (
    <>
      <Badge count={unreadCount} size="small" overflowCount={99} offset={[-4, 4]}>
        <Button
          type="text"
          icon={<BellOutlined />}
          aria-label={isEn ? 'Notifications' : '站内消息'}
          data-testid="portal-inbox-bell"
          onClick={() => setDrawerOpen(true)}
        />
      </Badge>

      <Drawer
        open={drawerOpen}
        size={440}
        title={isEn ? 'Notifications' : '站内消息'}
        onClose={() => setDrawerOpen(false)}
        extra={
          <Space size={4}>
            <Button
              size="small"
              type="text"
              icon={<CheckOutlined />}
              disabled={unreadCount === 0}
              onClick={() => void handleMarkAllRead()}
            >
              {isEn ? 'Read all' : '全部已读'}
            </Button>
            <Button
              size="small"
              type="text"
              icon={<ReloadOutlined />}
              onClick={() => {
                void loadUnreadCount()
                void loadInboxItems(filterTab)
              }}
            />
          </Space>
        }
      >
        <div style={{ marginBottom: 12 }}>
          <Segmented
            block
            size="small"
            value={filterTab}
            onChange={(val) => setFilterTab(String(val))}
            options={[
              { label: isEn ? 'All' : '全部', value: 'ALL' },
              { label: isEn ? 'Unread' : '未读', value: 'UNREAD' },
              { label: isEn ? 'Notice' : '企业通知', value: 'ENTERPRISE' },
              { label: isEn ? 'Agent' : '智能体', value: 'AGENT' },
              { label: isEn ? 'Alert' : '告警', value: 'RULE_ENGINE' },
            ]}
          />
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
            <Spin />
          </div>
        ) : items.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={isEn ? 'No notifications' : '暂无消息'}
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {items.map((item) => (
              <Button
                key={item.itemId}
                type="text"
                onClick={() => void handleOpenMessage(item)}
                style={{
                  height: 'auto',
                  padding: '10px 12px',
                  textAlign: 'left',
                  whiteSpace: 'normal',
                  border: '1px solid #f0f0f0',
                  borderRadius: 8,
                  background: item.read ? '#ffffff' : '#f0f7ff',
                  display: 'block',
                  width: '100%',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginBottom: 4,
                  }}
                >
                  <Space size={6}>
                    {!item.read && <Badge status="processing" />}
                    <Tag color={severityColor(item.severity)} style={{ marginInlineEnd: 0 }}>
                      {sourceLabel(item.sourceType, isEn)}
                    </Tag>
                  </Space>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}
                  </Typography.Text>
                </div>
                <Typography.Text strong={!item.read} style={{ display: 'block', marginBottom: 2 }}>
                  {item.title}
                </Typography.Text>
                <Typography.Paragraph
                  type="secondary"
                  ellipsis={{ rows: 2 }}
                  style={{ marginBottom: 0, fontSize: 13 }}
                >
                  {markdownToPlainText(item.bodyText)}
                </Typography.Paragraph>
              </Button>
            ))}
          </div>
        )}
      </Drawer>

      <Modal
        open={selectedMessage !== null}
        width={680}
        centered
        destroyOnHidden
        title={selectedMessage?.title ?? ''}
        onCancel={() => setSelectedMessage(null)}
        footer={
          <Button type="primary" onClick={() => setSelectedMessage(null)}>
            {isEn ? 'Close' : '关闭'}
          </Button>
        }
      >
        {selectedMessage && (
          <div data-testid="portal-inbox-detail-modal">
            <Space wrap size={6} style={{ marginBottom: 4 }}>
              <Tag color={severityColor(selectedMessage.severity)} style={{ marginInlineEnd: 0 }}>
                {sourceLabel(selectedMessage.sourceType, isEn)}
              </Tag>
              {selectedMessage.severity && (
                <Tag color={severityColor(selectedMessage.severity)} style={{ marginInlineEnd: 0 }}>
                  {selectedMessage.severity}
                </Tag>
              )}
              {selectedMessage.category && selectedMessage.category !== 'GENERAL' && (
                <Tag style={{ marginInlineEnd: 0 }}>{selectedMessage.category}</Tag>
              )}
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {selectedMessage.createdAt
                  ? new Date(selectedMessage.createdAt).toLocaleString()
                  : ''}
              </Typography.Text>
            </Space>
            <Divider style={{ margin: '10px 0 12px' }} />
            <div style={{ maxHeight: '60vh', overflowY: 'auto', paddingRight: 4 }}>
              <MarkdownContent
                content={selectedMessage.bodyText}
                emptyText={isEn ? 'No content' : '暂无正文内容'}
              />
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
