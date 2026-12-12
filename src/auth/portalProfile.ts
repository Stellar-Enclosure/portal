import { useQuery } from '@tanstack/react-query'
import { portalAuth, usePortalSession } from './portalAuth'

export type ProfileGender = 'MALE' | 'FEMALE' | 'UNDISCLOSED'

export type IdentityDocType =
  | 'CITIZENSHIP'
  | 'PERMANENT_RESIDENT'
  | 'GREEN_CARD'
  | 'WORK_VISA'
  | 'OTHER'

export const IDENTITY_DOC_TYPE_OPTIONS: readonly { readonly value: IdentityDocType; readonly label: string }[] = [
  { value: 'CITIZENSHIP', label: '国籍' },
  { value: 'PERMANENT_RESIDENT', label: '永居' },
  { value: 'GREEN_CARD', label: '绿卡' },
  { value: 'WORK_VISA', label: '工作签证 / 长期居留' },
  { value: 'OTHER', label: '其他居留身份' },
]

export function identityDocTypeLabel(docType?: string): string {
  return IDENTITY_DOC_TYPE_OPTIONS.find((item) => item.value === docType)?.label ?? docType ?? '国籍'
}

export interface ProfileAttachment {
  readonly name: string
  readonly url?: string
  readonly size?: string
}

export interface ProfileBankCard {
  readonly bankName: string
  readonly cardNo: string
  readonly accountHolder?: string
  readonly usage?: string
  readonly currency?: string
  readonly note?: string
  readonly attachments?: readonly ProfileAttachment[]
}

export interface ProfileIdentityDoc {
  readonly country: string
  readonly docType: IdentityDocType | string
  readonly idCardNo?: string
  readonly passportNo?: string
  readonly driverLicenseNo?: string
  readonly validFrom?: string
  readonly validUntil?: string
  readonly note?: string
  readonly attachments?: readonly ProfileAttachment[]
}

export interface ProfileExperience {
  readonly company?: string
  readonly title?: string
  readonly school?: string
  readonly major?: string
  readonly degree?: string
  readonly startDate?: string
  readonly endDate?: string
  readonly note?: string
  readonly attachments?: readonly ProfileAttachment[]
}

export interface ProfileStaff {
  readonly empNo: string
  readonly status: string
  readonly hireDate: string
  readonly orgName: string
  readonly deptName: string
  readonly extraDepts: readonly string[]
  readonly positionName: string
  readonly sequence: string
  readonly grade: string
  readonly bio: string
  readonly workExperiences: readonly ProfileExperience[]
  readonly educationExperiences: readonly ProfileExperience[]
  readonly resumes: readonly ProfileAttachment[]
}

export interface PortalProfile {
  readonly username: string
  readonly displayName: string
  readonly realName: string
  readonly avatarUrl?: string | null
  readonly gender?: ProfileGender | null
  readonly ethnicity?: string | null
  readonly mobile?: string | null
  readonly email?: string | null
  readonly bankCards: readonly ProfileBankCard[]
  readonly identityDocs: readonly ProfileIdentityDoc[]
  readonly staff?: ProfileStaff | null
}

export interface UpdatePortalProfile {
  readonly displayName?: string
  readonly realName?: string
  readonly avatarUrl?: string
  readonly gender?: ProfileGender
  readonly ethnicity?: string
  readonly mobile?: string
  readonly email?: string
  readonly bankCards?: readonly ProfileBankCard[]
  readonly identityDocs?: readonly ProfileIdentityDoc[]
  readonly bio?: string
  readonly workExperiences?: readonly ProfileExperience[]
  readonly educationExperiences?: readonly ProfileExperience[]
  readonly resumes?: readonly ProfileAttachment[]
}

export interface UploadedAvatar {
  readonly fileId: string
  readonly url: string
  readonly fileName: string
  readonly contentType: string
  readonly size: number
}

export interface SelfLoginLogItem {
  readonly id: number
  readonly channel: string
  readonly platform: string
  readonly clientName: string
  readonly ipAddress: string
  readonly result: 'SUCCESS' | 'FAILED' | string
  readonly message: string
  readonly loginAt: string
}

export interface SelfLoginLogPage {
  readonly records: readonly SelfLoginLogItem[]
  readonly page: {
    readonly pageNo: number
    readonly pageSize: number
    readonly total: number
    readonly totalPages: number
  }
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

export function useMyLoginLogs(params: {
  readonly result?: string
  readonly keyword?: string
  readonly pageNo: number
  readonly pageSize: number
  readonly enabled: boolean
}) {
  const session = usePortalSession()
  return useQuery({
    queryKey: ['portal-my-login-logs', session.sessionKey, params.result, params.keyword, params.pageNo, params.pageSize],
    enabled: Boolean(session.identity && !session.pending && params.enabled),
    queryFn: ({ signal }) =>
      portalAuth.loadMyLoginLogs(
        {
          result: params.result,
          keyword: params.keyword,
          pageNo: params.pageNo,
          pageSize: params.pageSize,
        },
        signal,
      ),
  })
}
