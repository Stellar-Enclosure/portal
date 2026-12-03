import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  apiBaseUrl: 'https://test1.stellar.k8s.internal.egon.top/portal',
  requestBlob: vi.fn(),
}))

vi.mock('@stellar-enclosure/stellar-enclosure-web-shared', async importOriginal => ({
  ...await importOriginal<object>(),
  createPublicOAuthClient: () => ({
    authority: () => ({ apiBaseUrl: state.apiBaseUrl, context: { subscribe: () => () => {} } }),
  }),
  createHttpClient: () => ({ requestBlob: state.requestBlob }),
}))

import { createPortalAuth, portalAuth } from './portalAuth'
import { ProfileAvatar } from '../pages/PortalProfilePage'

const origin = 'https://test1.stellar.k8s.internal.egon.top'
const fileId = '01234567-89ab-cdef-0123-456789abcdef'
const logicalPath = '/api/v1/portal/files/avatar/' + fileId
const makeAuth = () => createPortalAuth(JSON.stringify({
  activeResource: 'portal-path-v1',
  registrations: [{ id: 'portal-path-v1', tenantId: '101',
    redirectUri: origin + '/portal/auth/oidc/callback/portal-path-v1' }],
}), origin, '/portal/')

beforeEach(() => {
  state.apiBaseUrl = origin + '/portal'
  state.requestBlob.mockReset().mockResolvedValue(new Blob(['avatar']))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Portal private avatar paths', () => {
  it('uses the configured authority for both exact new and legacy same-origin paths', async () => {
    const auth = makeAuth()
    const signal = new AbortController().signal
    await auth.loadAvatar(origin + '/portal' + logicalPath, signal)
    await auth.loadAvatar(origin + logicalPath, signal)
    expect(state.requestBlob.mock.calls).toEqual([
      [logicalPath, { signal }], [logicalPath, { signal }],
    ])
  })

  it('rejects cross-host, non-avatar and ambiguous URLs before credentialed fetch', () => {
    const auth = makeAuth()
    for (const url of [
      'https://test2.stellar.k8s.internal.egon.top/portal' + logicalPath,
      'https://user:password@test1.stellar.k8s.internal.egon.top/portal' + logicalPath,
      origin + '/portal' + logicalPath + '/other',
      origin + '/portal' + logicalPath + '?tenant=102',
      origin + '/portal' + logicalPath + '#other',
      origin + '/portal' + logicalPath + '?',
      origin + '/portal' + logicalPath + '#',
      origin + '/portal/not/../' + logicalPath.slice(1),
      origin + '/portal/not/%2e%2e/' + logicalPath.slice(1),
      origin + '/portal' + logicalPath.toUpperCase(),
      origin + '/portal/api/v1/portal/files/avatar/' + fileId.toUpperCase(),
      origin + '/portal/api/v1/portal/files/avatar/not-a-file-id',
      origin + '/portal/api/v1/portal/files/avatar/%30' + fileId.slice(1),
    ]) expect(() => auth.loadAvatar(url)).toThrow('头像地址无效')
    expect(state.requestBlob).not.toHaveBeenCalled()
  })

  it.each([
    'https://old.stellar.k8s.internal.egon.top' + logicalPath,
    window.location.origin + '/portal' + logicalPath + '?',
    window.location.origin + '/portal/api/v1/portal/files/avatar/invalid',
    window.location.origin + '/portal/not/../' + logicalPath.slice(1),
  ])('keeps unusable protected avatar addresses as placeholders: %s', url => {
    const load = vi.spyOn(portalAuth, 'loadAvatar')
    const { container } = render(<ProfileAvatar url={url} />)
    expect(load).not.toHaveBeenCalled()
    expect(container.querySelector('img')).toBeNull()
  })

  it('loads a path-prefixed same-origin avatar through the authenticated API', async () => {
    const url = window.location.origin + '/portal' + logicalPath
    const load = vi.spyOn(portalAuth, 'loadAvatar').mockResolvedValue(new Blob(['avatar']))
    const create = vi.fn(() => 'blob:private-avatar')
    const revoke = vi.fn()
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = create
      static revokeObjectURL = revoke
    })
    const { unmount } = render(<ProfileAvatar url={url} />)
    await waitFor(() => expect(load).toHaveBeenCalledWith(url, expect.any(AbortSignal)))
    await waitFor(() => expect(create).toHaveBeenCalled())
    unmount()
    expect(revoke).toHaveBeenCalledWith('blob:private-avatar')
  })
})
