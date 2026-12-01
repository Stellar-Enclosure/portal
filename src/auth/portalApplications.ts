import {createContext, createElement, type PropsWithChildren, useContext, useEffect, useReducer, useRef} from 'react'
import {useQuery, useQueryClient} from '@tanstack/react-query'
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

function usePortalApplicationsQuery() {
  const session = usePortalSession()
  const identity = session.identity
  const queryClient = useQueryClient()
  const previous = useRef({sessionKey: session.sessionKey, epoch: session.epoch, pending: session.pending})
  useEffect(() => {
    const prior = previous.current
    previous.current = {sessionKey: session.sessionKey, epoch: session.epoch, pending: session.pending}
    const startingTransition = !prior.pending && session.pending
    if (!prior.sessionKey || (prior.epoch === session.epoch && !startingTransition)) return
    queryClient.removeQueries({predicate: ({queryKey}) => {
      const [kind, key] = queryKey
      if (kind === 'portal-manifest') return queryKey[4] === prior.epoch
      if (kind === 'portal-applications') return queryKey[2] === prior.epoch
      return (kind === 'portal-profile' || kind === 'portal-summary') && key === prior.sessionKey
    }})
  }, [queryClient, session.epoch, session.pending, session.sessionKey])

  const [now, refreshClock] = useReducer(() => Date.now(), undefined, () => Date.now())
  const query = useQuery({
    queryKey: ['portal-applications', session.sessionKey, session.epoch],
    enabled: Boolean(identity && !session.pending),
    queryFn: async ({signal}) => {
      const result = await portalAuth.loadApplications(signal)
      const keys = applicationKeys(result, identity!.tenantId, identity!.subject)
      return {keys, expiresAt: Date.parse(result.expiresAt)}
    },
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    retry: false,
  })
  const expiresAt = query.data?.expiresAt
  useEffect(() => {
    if (session.pending || expiresAt === undefined) return
    // Expire the grant locally even if the browser delayed a hidden tab's timer.
    const timer = window.setTimeout(refreshClock, Math.max(0, expiresAt - Date.now()))
    const resume = () => { if (document.visibilityState === 'visible') refreshClock() }
    document.addEventListener('visibilitychange', resume)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [expiresAt, session.pending])
  const expired = expiresAt !== undefined && expiresAt <= now
  return {
    data: expired || query.isError ? undefined : query.data?.keys,
    expiredKeys: expired && !query.isError ? query.data?.keys : undefined,
    isError: query.isError,
    isExpired: expired,
    isFetching: query.isFetching,
    isPending: query.isPending,
    isSuccess: query.isSuccess && !expired,
    refetch: () => query.refetch({cancelRefetch: false}),
  }
}

const PortalApplicationsContext = createContext<ReturnType<typeof usePortalApplicationsQuery> | null>(null)

function PortalApplicationsProvider({children}: PropsWithChildren) {
  const value = usePortalApplicationsQuery()
  return createElement(PortalApplicationsContext.Provider, {value}, children)
}

export function PortalApplicationsBoundary({children}: PropsWithChildren) {
  return useContext(PortalApplicationsContext) ? children : createElement(PortalApplicationsProvider, null, children)
}

export function usePortalApplications() {
  const value = useContext(PortalApplicationsContext)
  if (!value) throw new Error('PortalApplicationsBoundary is required')
  return value
}
