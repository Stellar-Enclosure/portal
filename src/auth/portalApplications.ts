import {useEffect, useReducer} from 'react'
import {useQuery} from '@tanstack/react-query'
import {isPlatformKey, type PlatformKey} from '../manifest/types'
import {portalAuth, usePortalSession} from './portalAuth'

export interface PortalApplications {
  readonly tenantId: string
  readonly subject: string
  readonly applications: readonly {readonly applicationCode: string}[]
  readonly expiresAt: string
}

export function applicationKeys(value: PortalApplications, tenantId: string, subject: string): readonly PlatformKey[] {
  if (value?.tenantId !== tenantId || value.subject !== subject || !Array.isArray(value.applications)
    || value.applications.length > 64 || !Number.isFinite(Date.parse(value.expiresAt))
    || Date.parse(value.expiresAt) <= Date.now()) {
    throw new Error('应用授权结果与当前身份不一致或已过期')
  }
  const codes = value.applications.map((application) => application.applicationCode)
  if (codes.some((code) => typeof code !== 'string') || new Set(codes).size !== codes.length) {
    throw new Error('应用授权结果无效')
  }
  return codes.filter(isPlatformKey)
}

export function usePortalApplications() {
  const session = usePortalSession()
  const identity = session.identity
  const [now, refreshClock] = useReducer(() => Date.now(), undefined, () => Date.now())
  const query = useQuery({
    queryKey: ['portal-applications', session.sessionKey, session.epoch],
    enabled: Boolean(identity && !session.pending),
    queryFn: async ({signal}) => {
      const result = await portalAuth.loadApplications(signal)
      const keys = applicationKeys(result, identity!.tenantId, identity!.subject)
      return {keys, expiresAt: Date.parse(result.expiresAt)}
    },
    staleTime: 0,
    refetchInterval: 15_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    retry: false,
  })
  const expiresAt = query.data?.expiresAt
  const refetch = query.refetch
  useEffect(() => {
    if (expiresAt === undefined) return
    const update = () => { refreshClock(); void refetch() }
    const timer = window.setTimeout(update, Math.max(0, expiresAt - Date.now()))
    const resume = () => { if (document.visibilityState === 'visible') update() }
    document.addEventListener('visibilitychange', resume)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [expiresAt, refetch])
  const expired = expiresAt !== undefined && expiresAt <= now
  return {
    data: expired || query.isError ? undefined : query.data?.keys,
    refreshingKeys: expired && !query.isError ? query.data?.keys : undefined,
    isError: query.isError,
    isPending: query.isPending || expired && !query.isError,
    isSuccess: query.isSuccess && !expired,
    refetch,
  }
}
