import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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

  it('loads unread count, opens drawer, marks item read, and navigates via actionUrl', async () => {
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
                severity: 'INFO',
                title: '智能体已完成：季度报告',
                bodyText: '报告已生成，点击查看详情',
                actionUrl: '/agent',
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

    fireEvent.click(screen.getByText('智能体已完成：季度报告'))

    await waitFor(() => {
      expect(onOpenUrl).toHaveBeenCalledWith('/agent')
    })
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/m%3A101/read'),
      expect.objectContaining({ method: 'POST' }),
    )
  })
})
