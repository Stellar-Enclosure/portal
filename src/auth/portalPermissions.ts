export interface PortalPermissionSubject {
  readonly superAdmin?: boolean
  readonly pageCodes?: readonly string[]
  readonly actionCodes?: readonly string[]
}

export function hasPortalPagePermission(
  me: PortalPermissionSubject | undefined,
  pageCode: string,
): boolean {
  if (!me) return true
  if (me.superAdmin) return true
  return (me.pageCodes ?? []).includes(pageCode)
}

export function hasPortalActionPermission(
  me: PortalPermissionSubject | undefined,
  actionCode: string,
): boolean {
  if (!me) return true
  if (me.superAdmin) return true
  return (me.actionCodes ?? []).includes(actionCode)
}
