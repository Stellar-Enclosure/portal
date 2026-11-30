import { useQuery } from '@tanstack/react-query'
import { portalAuth, usePortalSession } from './portalAuth'

export type ProfileGender = 'MALE' | 'FEMALE' | 'UNDISCLOSED'

export interface PortalProfile {
  readonly subject: string
  readonly username: string
  readonly tenantId: string
  readonly displayName: string
  readonly mobile?: string | null
  readonly email?: string | null
  readonly avatarUrl?: string | null
  readonly gender?: ProfileGender | null
  readonly lastLoginAt?: string | null
  readonly version: number
}

export interface UpdatePortalProfile {
  readonly expectedVersion: number
  readonly displayName: string
  readonly mobile: string
  readonly email: string
  readonly avatarUrl: string
  readonly gender: ProfileGender
}

export interface UploadedAvatar {
  readonly fileId: string
  readonly url: string
  readonly fileName: string
  readonly contentType: string
  readonly size: number
}

export const profileQueryKey = (sessionKey?: string) => ['portal-profile', sessionKey] as const

export function usePortalProfile() {
  const session = usePortalSession()
  return useQuery({
    queryKey: profileQueryKey(session.sessionKey),
    enabled: Boolean(session.identity && !session.pending),
    queryFn: ({ signal }) => portalAuth.loadProfile(signal),
    staleTime: 60_000,
  })
}
