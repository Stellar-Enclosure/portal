import {expect, it, vi} from 'vitest'

it('keeps Tianshu locale IDs intact across the menu, API selection and browser storage', async () => {
  const preferenceKey = 'stellar.portal.tianshu.locale'
  window.localStorage.setItem(preferenceKey, 'sh')
  const {tianshuLocale} = await import('./tianshuLocale')
  const mount = tianshuLocale.mount()

  try {
    expect(mount.host.getPreferredLocale()).toBe('sh')
    const locales = ['zh-CN', 'sh', 'eng', 'tl', 'en-US-POSIX', 'en-US-posix-posix']
    const changeLocale = vi.fn<(locale: string) => Promise<boolean>>().mockResolvedValue(true)
    mount.host.connect({locale: 'zh-CN', locales, changeLocale})
    expect(tianshuLocale.getSnapshot().locales).toEqual(locales)

    for (const locale of locales.slice(1)) {
      expect(await tianshuLocale.select(locale)).toBe('applied')
      expect(changeLocale).toHaveBeenLastCalledWith(locale)
      expect(tianshuLocale.getSnapshot().locale).toBe(locale)
      expect(window.localStorage.getItem(preferenceKey)).toBe(locale)
    }
  } finally {
    mount.dispose()
    window.localStorage.removeItem(preferenceKey)
  }
})
