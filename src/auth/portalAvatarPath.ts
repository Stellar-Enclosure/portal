/** Resolve only the two registered, same-origin private avatar URL shapes. */
export function portalAvatarPath(value: string, baseUrl: string): string | undefined {
  try {
    if (/[?#%\\]/.test(value) || Array.from(value).some((ch) => ch.charCodeAt(0) <= 32 || ch.charCodeAt(0) === 127)) return undefined
    const origin = new URL(baseUrl).origin
    const path = value.startsWith('/') ? value : value.startsWith(origin + '/') ? value.slice(origin.length) : ''
    return /^(?:\/portal)?(\/api\/v1\/portal\/files\/avatar\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/
      .exec(path)?.[1]
  } catch {
    return undefined
  }
}

/** Protected avatar addresses that fail validation must remain account placeholders. */
export function isPortalAvatarAddress(value: string, baseUrl: string): boolean {
  try {
    return /^(?:\/portal)?\/api\/v1\/portal\/files\/avatar(?:\/|$)/i.test(new URL(value, baseUrl).pathname)
  } catch {
    return /\/api\/v1\/portal\/files\/avatar(?:[/?#]|$)/i.test(value)
  }
}
