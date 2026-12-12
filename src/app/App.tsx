import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ConfigProvider } from 'antd'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import { BrowserRouter } from 'react-router-dom'
import type { ComponentType, PropsWithChildren } from 'react'
import {
  AdminThemeProvider,
  AppErrorBoundary,
  I18nProvider,
  injectTokens,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { usePortalLocale } from '../i18n/portalMessages'
import { PortalRouter } from './router'
import { WorkbenchNavigationProvider } from './workbench/WorkbenchTabs'

injectTokens()

const configuredBase: string = import.meta.env.VITE_BASE_PATH ?? '/'
if (!configuredBase.startsWith('/') || configuredBase.startsWith('//')
  || /[\\?#%]/.test(configuredBase) || Array.from(configuredBase).some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127) || /\/{2,}/.test(configuredBase)
  || configuredBase.split('/').some((segment) => segment === '.' || segment === '..')) {
  throw new Error('Invalid VITE_BASE_PATH')
}
const basePath = configuredBase === '/' ? '/' : configuredBase.replace(/\/?$/, '/')

const PortalErrorBoundary = AppErrorBoundary as unknown as ComponentType<PropsWithChildren>

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: false,
      staleTime: 10_000,
    },
    mutations: { retry: false },
  },
})

function LocalizedProviders({ children }: PropsWithChildren) {
  const { locale } = usePortalLocale()
  return (
    <ConfigProvider locale={locale === 'en-US' ? enUS : zhCN}>
      {children}
    </ConfigProvider>
  )
}

export const App = () => (
  <QueryClientProvider client={queryClient}>
    <AdminThemeProvider>
      <LocalizedProviders>
        <I18nProvider>
          <BrowserRouter basename={basePath}>
            <PortalErrorBoundary>
              <WorkbenchNavigationProvider>
                <PortalRouter />
              </WorkbenchNavigationProvider>
            </PortalErrorBoundary>
          </BrowserRouter>
        </I18nProvider>
      </LocalizedProviders>
    </AdminThemeProvider>
  </QueryClientProvider>
)
