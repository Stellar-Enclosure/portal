import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PortalInboxBell } from './PortalInboxBell'

describe('PortalInboxBell', () => {
  beforeEach(() => {
    window.__STELLAR_TIANQUAN_AUTH__ = {
      getAccessToken: () => 'staff-jwt-token',
      ensureFreshAccessToken: async () => 'staff-jwt-token',
      getTenantCode: () => 'control',
    }
  })

  afterEach(() => {
    delete window.__STELLAR_TIANQUAN_AUTH__
    vi.restoreAllMocks()
  })

  it('opens detail modal with rendered Markdown, marks message read, and does not navigate to dispatches', async () => {
    const onOpenUrl = vi.fn()
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url.includes('/unread-count')) {
        return new Response(
          JSON.stringify({ success: true, data: { totalUnread: 2, bySourceType: { ENTERPRISE: 1, AGENT: 1 } } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/stream')) {
        return new Response(null, { status: 404 })
      }
      if (url.includes('/read') && init?.method === 'POST') {
        return new Response(JSON.stringify({ success: true, data: { read: true } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            total: 1,
            records: [
              {
                itemId: 'm:101',
                broadcast: false,
                taskId: 'cs_1',
                sourceType: 'AGENT',
                sourceRefId: 'run-1',
                category: 'AGENT',
                severity: 'WARNING',
                title: '智能体已完成：季度报告',
                bodyText:
                  '## 执行摘要\n\n- 完成 **核心指标** 汇总\n- 任务编码：`job-2026`\n\n[安全文档](https://example.org/doc) [危险链接](javascript:alert(1))',
                actionUrl: '/xingyuan/chuanshe/dispatches',
                read: false,
                createdAt: '2026-12-17T06:00:00Z',
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    render(<PortalInboxBell userKey="1:1001" isEn={false} onOpenUrl={onOpenUrl} />)

    await waitFor(() => {
      expect(screen.getByText('2')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('portal-inbox-bell'))

    await waitFor(() => {
      expect(screen.getByText('智能体已完成：季度报告')).toBeInTheDocument()
    })

    // No unauthorized jump button to chuanshe admin console
    expect(screen.queryByText('前往传舍消息中心')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText('智能体已完成：季度报告'))

    await waitFor(() => {
      expect(screen.getByTestId('portal-inbox-detail-modal')).toBeInTheDocument()
    })

    const detail = screen.getByTestId('portal-inbox-detail-modal')
    expect(within(detail).getByRole('heading', { name: '执行摘要', level: 2 })).toBeInTheDocument()
    expect(within(detail).getByText('核心指标').tagName).toBe('STRONG')
    expect(within(detail).getByText('job-2026').tagName).toBe('CODE')

    const safeLink = within(detail).getByRole('link', { name: '安全文档' })
    expect(safeLink).toHaveAttribute('href', 'https://example.org/doc')
    expect(safeLink).toHaveAttribute('rel', 'noopener noreferrer')

    // javascript: link is neutralized to inert text
    expect(within(detail).queryByRole('link', { name: '危险链接' })).not.toBeInTheDocument()
    expect(within(detail).getByText(/危险链接/)).toBeInTheDocument()

    // Clicking message NEVER jumps to dispatches/admin pages
    expect(onOpenUrl).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/m%3A101/read'),
      expect.objectContaining({ method: 'POST' }),
    )
  })
})
