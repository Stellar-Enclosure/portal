const preferenceKey = 'stellar.portal.tianshu.locale'
const defaultLocales = ['zh-CN', 'en-US'] as const

interface TianshuLocaleConnection {
  readonly locale: string
  readonly locales: readonly string[]
  readonly changeLocale: (locale: string) => Promise<boolean>
}

export interface TianshuLocaleHost {
  readonly getPreferredLocale: () => string | undefined
  readonly connect: (connection: TianshuLocaleConnection) => () => void
}

interface LocaleSnapshot {
  readonly locale: string
  readonly locales: readonly string[]
  readonly connecting: boolean
  readonly changing: boolean
}

// The Tianshu service defines locale IDs. Intl aliases differ from the server contract.
const isLocaleTag = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 64 && /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(value)

const storedLocale = (): string | undefined => {
  try {
    const value = window.localStorage.getItem(preferenceKey)
    return isLocaleTag(value) ? value : undefined
  } catch { return undefined }
}

const browserLocale = (): string => navigator.language.toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'

function createTianshuLocaleStore() {
  let preferred = storedLocale()
  let currentMount: { connection?: { locale: string; locales: string[]; changeLocale: TianshuLocaleConnection['changeLocale'] } } | undefined
  let pending: object | undefined
  const listeners = new Set<() => void>()

  const read = (): LocaleSnapshot => {
    const connection = currentMount?.connection
    const locale = connection?.locale ?? preferred ?? browserLocale()
    return {
      locale,
      locales: [...new Set([...(connection?.locales ?? defaultLocales), locale])],
      connecting: !!currentMount && !connection,
      changing: !!pending,
    }
  }
  let snapshot = read()
  const publish = () => {
    snapshot = read()
    listeners.forEach((listener) => listener())
  }

  const mount = (): { host: TianshuLocaleHost; dispose: () => void } => {
    const registration: NonNullable<typeof currentMount> = {}
    currentMount = registration
    pending = undefined
    publish()
    return {
      host: {
        getPreferredLocale: () => currentMount === registration ? preferred : undefined,
        connect: (connection) => {
          if (currentMount !== registration || !isLocaleTag(connection.locale)) return () => {}
          const active = { ...connection, locales: connection.locales.filter(isLocaleTag) }
          registration.connection = active
          publish()
          return () => {
            if (currentMount !== registration || registration.connection !== active) return
            registration.connection = undefined
            publish()
          }
        },
      },
      dispose: () => {
        if (currentMount !== registration) return
        currentMount = undefined
        pending = undefined
        publish()
      },
    }
  }

  const select = async (locale: string): Promise<'applied' | 'failed' | 'ignored'> => {
    if (pending || snapshot.connecting || !snapshot.locales.includes(locale)) return 'ignored'
    const connection = currentMount?.connection
    if (connection && locale !== connection.locale) {
      const request = {}
      pending = request
      publish()
      let applied: boolean
      try { applied = await connection.changeLocale(locale) } catch { applied = false }
      if (pending !== request) return 'ignored'
      pending = undefined
      if (!applied) {
        publish()
        return 'failed'
      }
      // React may report the new language on the next render after applying it.
      if (currentMount?.connection === connection) connection.locale = locale
    }
    preferred = locale
    try { window.localStorage.setItem(preferenceKey, locale) } catch { /* Keep the preference in memory. */ }
    try {
      document.documentElement.lang = locale
      window.dispatchEvent(new CustomEvent('stellar:locale-change', { detail: locale }))
    } catch { /* ignore non-DOM environments */ }
    publish()
    return 'applied'
  }

  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }

  return { mount, select, subscribe, getSnapshot: () => snapshot }
}

export const tianshuLocale = createTianshuLocaleStore()
