import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Result, Space, Spin, Typography } from 'antd'
import { useEffect, useReducer, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import type { AppCatalogUpdate, RouteRequest, WorkbenchPort } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { PortalLayout } from '../app/PortalLayout'
import { usePortalSession, type PortalSession } from '../auth/portalAuth'
import { buildChildProps } from '../bridge/context'
import { usePortalLocale } from '../i18n/portalMessages'
import { ManifestLoadError, PORTAL_HOST_VERSION, loadManifest, standaloneEntry } from '../manifest/loader'
import { isPlatformKey, type PlatformKey } from '../manifest/types'
import { WujieChild } from '../lifecycle/WujieChild'
import {
  initialLifecycleState,
  reduceLifecycle,
} from '../lifecycle/lifecycleState'

const errorCopy = (error: unknown, isEn = false): string => {
  if (error instanceof ManifestLoadError) {
    switch (error.code) {
      case 'MANIFEST_VERSION_UNSUPPORTED':
        return isEn ? 'Incompatible application version' : '子应用版本不兼容，暂未挂载'
      case 'MANIFEST_RESOURCE_NOT_ALLOWED':
        return isEn ? 'Application resource is not approved' : '子应用资源未获部署批准，暂未挂载'
      case 'MANIFEST_URL_NOT_ALLOWED':
        return isEn ? 'Application URL is not allowed' : '子应用地址不安全，暂未挂载'
      case 'MANIFEST_FETCH_FAILED':
        return isEn ? 'Failed to load application manifest' : '子应用清单加载失败'
      default:
        return isEn ? 'Invalid application manifest' : '子应用清单无效'
    }
  }
  return isEn ? 'Failed to load application' : '子应用加载失败'
}

interface MountFailureProps {
  readonly message: string
  readonly standaloneUrl?: string
  readonly retryLabel: string
  readonly standaloneLabel?: string
  readonly onRetry: () => void
}

const MountFailure = ({ message, standaloneUrl, retryLabel, standaloneLabel = '独立打开', onRetry }: MountFailureProps) => (
  <Alert
    type="error"
    showIcon
    title={message}
    description={(
      <Space wrap>
        <Button type="primary" size="small" onClick={onRetry}>{retryLabel}</Button>
        {standaloneUrl && <a href={standaloneUrl}>{standaloneLabel}</a>}
      </Space>
    )}
  />
)

export const ChildRoutePage = () => {
  const { platformKey } = useParams()
  const { pathname, search } = useLocation()
  const session = usePortalSession()
  const { isEn } = usePortalLocale()
  const routeIntent = `${pathname}${search}`
  let child: React.ReactNode
  if (!isPlatformKey(platformKey)) {
    child = <Result status="404" title={isEn ? 'Application not found' : '平台不存在'} />
  } else if (!session.identity || session.pending) {
    const url = standaloneEntry(platformKey)
    child = (
      <Result
        status="info"
        title={isEn ? 'Sign in to open this application inside Portal' : '登录后可在门户中打开平台'}
        extra={url && <a href={url}>{isEn ? 'Open Standalone' : '独立打开'}</a>}
      />
    )
  } else {
    child = (
      <AuthorizedChild
        key={`${session.epoch}:${platformKey}`}
        platformKey={platformKey}
        pathname={routeIntent}
        identity={session.identity}
        epoch={session.epoch}
      />
    )
  }
  return <PortalLayout>{child}</PortalLayout>
}

export interface AuthorizedChildProps {
  readonly platformKey: PlatformKey
  readonly pathname: string
  readonly identity: NonNullable<PortalSession['identity']>
  readonly epoch: number
  readonly active?: boolean
  readonly activeTabKey?: string
  readonly onCatalogUpdate?: (platformKey: PlatformKey, update: AppCatalogUpdate) => void
  readonly onNavigationRequest?: (platformKey: PlatformKey, request: RouteRequest) => void
  readonly onPortReady?: (platformKey: PlatformKey, port: WorkbenchPort | undefined) => void
}

export const AuthorizedChild = ({
  platformKey,
  pathname,
  identity,
  epoch,
  active = true,
  activeTabKey,
  onCatalogUpdate,
  onNavigationRequest,
  onPortReady,
}: AuthorizedChildProps) => {
  const { isEn } = usePortalLocale()
  const environment = window.__STELLAR_CONFIG__?.portalEnvironment ?? import.meta.env.VITE_PORTAL_ENV ?? 'local'
  const [lifecycle, dispatch] = useReducer(
    reduceLifecycle,
    platformKey,
    initialLifecycleState,
  )
  const [mountKey, setMountKey] = useState(0)
  const [remounting, setRemounting] = useState(false)

  const manifestQuery = useQuery({
    queryKey: ['portal-manifest', platformKey, environment, identity.tenantId, epoch],
    queryFn: ({ signal }) => loadManifest(platformKey, environment, signal),
  })

  useEffect(() => {
    if (!remounting || lifecycle.status !== 'IDLE') return
    // The child has completed afterUnmount; only now is a new Wujie instance allowed.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMountKey((current) => current + 1)
    setRemounting(false)
  }, [lifecycle.status, remounting])

  let content: React.ReactNode
  if (manifestQuery.isPending) {
    content = <Spin description={isEn ? 'Loading application manifest…' : '加载子应用清单'} />
  } else if (manifestQuery.error) {
    content = (
      <MountFailure
        message={errorCopy(manifestQuery.error, isEn)}
        standaloneUrl={standaloneEntry(platformKey)}
        retryLabel={isEn ? 'Retry' : '重试加载'}
        standaloneLabel={isEn ? 'Open Standalone' : '独立打开'}
        onRetry={() => { void manifestQuery.refetch() }}
      />
    )
  } else if (!manifestQuery.data) {
    content = <Typography.Text type="secondary">{isEn ? 'Empty application manifest' : '子应用清单为空'}</Typography.Text>
  } else {
    const isFailure = lifecycle.status === 'MOUNT_FAILED' || lifecycle.status === 'CRASHED'
    const handleRemount = (): void => {
      setRemounting(true)
      dispatch({ type: 'UNMOUNT' })
    }
    const safeContext = buildChildProps({
      platformKey,
      routeIntent: pathname,
      scopeDisplay: identity.tenantId,
      resourceContext: { issuer: identity.issuer, tenantId: identity.tenantId, resource: manifestQuery.data.resource, subject: identity.subject },
      hostVersion: PORTAL_HOST_VERSION,
    })
    const instanceKey =
      manifestQuery.data.contractVersion === 'workbench-1'
        ? `${manifestQuery.data.key}:${mountKey}`
        : `${manifestQuery.data.key}:${mountKey}:${pathname}`
    content = (
      <div className="portal-child-stage" style={active ? undefined : { display: 'none' }}>
        {isFailure && (
          <MountFailure
            message={
              lifecycle.status === 'CRASHED'
                ? (isEn ? 'Application runtime error' : '子应用运行异常')
                : lifecycle.errorCode === 'CHILD_CATALOG_DENIED'
                  ? (isEn ? 'Application session unavailable or access denied' : '子应用会话尚未就绪或访问受限，可重新挂载')
                  : lifecycle.errorCode === 'CHILD_CATALOG_FAILED'
                    ? (isEn ? 'Failed to initialize application session' : '子应用会话初始化失败，可重新挂载')
                    : (isEn ? 'Failed to load application' : '子应用加载失败')
            }
            standaloneUrl={manifestQuery.data.standaloneUrl}
            retryLabel={isEn ? 'Remount' : '重新挂载'}
            standaloneLabel={isEn ? 'Open Standalone' : '独立打开'}
            onRetry={handleRemount}
          />
        )}
        {!remounting && (
          <div className="portal-child-mount" style={isFailure ? { display: 'none' } : undefined}>
            <WujieChild
              key={instanceKey}
              manifest={manifestQuery.data}
              context={safeContext}
              active={active}
              activeTabKey={activeTabKey}
              onState={dispatch}
              onCatalogUpdate={onCatalogUpdate ? (update) => onCatalogUpdate(platformKey, update) : undefined}
              onNavigationRequest={onNavigationRequest ? (req) => onNavigationRequest(platformKey, req) : undefined}
              onPortReady={onPortReady ? (port) => onPortReady(platformKey, port) : undefined}
            />
          </div>
        )}
      </div>
    )
  }

  return content
}
