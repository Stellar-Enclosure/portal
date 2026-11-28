import {describe, expect, it} from 'vitest'
import {applicationKeys, type PortalApplications} from './portalApplications'

const allowed: PortalApplications = {
  tenantId: '101', subject: 'verified-user', expiresAt: new Date(Date.now() + 60_000).toISOString(),
  applications: [{applicationCode: 'tianshu'}, {applicationCode: 'tianquan-jianshen'}],
}

describe('native Portal application authorization', () => {
  it('keeps only supported apps from a current matching identity result', () => {
    expect(applicationKeys(allowed, '101', 'verified-user')).toEqual(['tianshu', 'tianquan-jianshen'])
    expect(applicationKeys({...allowed, applications: []}, '101', 'verified-user')).toEqual([])
  })

  it('rejects another tenant, another user and expired or duplicate results', () => {
    expect(() => applicationKeys(allowed, '102', 'verified-user')).toThrow()
    expect(() => applicationKeys(allowed, '101', 'another-user')).toThrow()
    expect(() => applicationKeys({...allowed, expiresAt: new Date(0).toISOString()}, '101', 'verified-user')).toThrow()
    expect(() => applicationKeys({...allowed, applications: [{applicationCode:'tianshu'}, {applicationCode:'tianshu'}]}, '101', 'verified-user')).toThrow()
  })
})
