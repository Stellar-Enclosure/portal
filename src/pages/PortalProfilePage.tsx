import {
  BankOutlined,
  CameraOutlined,
  ClockCircleOutlined,
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  IdcardOutlined,
  PaperClipOutlined,
  PlusOutlined,
  SolutionOutlined,
  UploadOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  Avatar,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Skeleton,
  Space,
  Table,
  Tag,
  Typography,
  Upload,
  message,
} from 'antd'
import { useEffect, useMemo, useState } from 'react'
import {
  portalAuth,
  usePortalSession,
} from '../auth/portalAuth'
import { hasPortalActionPermission } from '../auth/portalPermissions'
import {
  IDENTITY_DOC_TYPE_OPTIONS,
  identityDocTypeLabel,
  profileQueryKey,
  useMyLoginLogs,
  usePortalProfile,
  type ProfileAttachment,
  type ProfileBankCard,
  type ProfileExperience,
  type ProfileGender,
  type ProfileIdentityDoc,
  type SelfLoginLogItem,
  type UpdatePortalProfile,
} from '../auth/portalProfile'
import { isPortalAvatarAddress, portalAvatarPath } from '../auth/portalAvatarPath'
import { usePortalLocale } from '../i18n/portalMessages'
import { formatLocalDateTime, getBrowserTimeZone } from '../utils/dateTime'

type ProfileSection = 'basic' | 'bank' | 'identity' | 'staff' | 'loginLogs'

interface BasicFormValues {
  displayName: string
  realName: string
  gender: ProfileGender
  ethnicity: string
  mobile: string
  email: string
  bio: string
}

const GENDER_OPTIONS: { value: ProfileGender; label: string }[] = [
  { value: 'MALE', label: '男' },
  { value: 'FEMALE', label: '女' },
  { value: 'UNDISCLOSED', label: '保密' },
]

const BANK_USAGE_OPTIONS = ['工资卡', '报销卡', '常用收款卡', '外币卡', '其他'].map((v) => ({
  value: v,
  label: v,
}))

const CURRENCY_OPTIONS = ['CNY', 'USD', 'SGD', 'HKD', 'EUR'].map((v) => ({ value: v, label: v }))
const DEGREE_OPTIONS = ['本科', '硕士', '博士', '专科', '其他'].map((v) => ({ value: v, label: v }))

const genderText = (g?: string | null) => (g === 'MALE' ? '男' : g === 'FEMALE' ? '女' : '保密')

const maskCardNo = (cardNo?: string) => {
  if (!cardNo) return '—'
  const clean = cardNo.replace(/\s+/g, '')
  if (clean.length <= 8) return clean
  return `${clean.slice(0, 4)} **** **** ${clean.slice(-4)}`
}

const formatCardFull = (cardNo?: string) =>
  String(cardNo ?? '')
    .replace(/\s+/g, '')
    .replace(/(.{4})/g, '$1 ')
    .trim()

const maskMiddle = (val?: string, head = 4, tail = 4) => {
  if (!val) return '—'
  if (val.length <= head + tail) return val
  return `${val.slice(0, head)} ${'*'.repeat(Math.min(8, val.length - head - tail))} ${val.slice(-tail)}`
}

const formatValidRange = (from?: string, until?: string) => {
  if (from && until) return `${from} 至 ${until}`
  if (from) return `${from} 起（长期）`
  if (until) return `至 ${until}`
  return '—'
}

function isTianquanProtectedFile(url?: string | null): boolean {
  return Boolean(url && url.startsWith('/tianquan/api/v1/tianquan/files/download'))
}

export function ProfileAvatar({ url, size = 28 }: { readonly url?: string | null; readonly size?: number }) {
  const [loaded, setLoaded] = useState<{ url: string; src: string }>()
  const privatePortalAvatar = Boolean(url && portalAvatarPath(url, window.location.origin))
  const privateTianquanAvatar = isTianquanProtectedFile(url)
  const needsAuthFetch = privatePortalAvatar || privateTianquanAvatar
  const protectedAddress = Boolean(url && isPortalAvatarAddress(url, window.location.origin))

  useEffect(() => {
    if (!url || !needsAuthFetch) return
    const controller = new AbortController()
    let objectUrl: string | undefined
    void portalAuth
      .loadAvatar(url, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted || blob.size === 0) return
        objectUrl = URL.createObjectURL(blob)
        setLoaded({ url, src: objectUrl })
      })
      .catch(() => {
        /* An unavailable image uses the account icon. */
      })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, needsAuthFetch])

  const src = needsAuthFetch
    ? loaded && loaded.url === url
      ? loaded.src
      : undefined
    : protectedAddress
      ? undefined
      : url || undefined
  return <Avatar size={size} src={src} icon={<UserOutlined />} />
}

export function PortalProfilePage() {
  const session = usePortalSession()
  const profile = usePortalProfile()
  const { isEn } = usePortalLocale()
  const queryClient = useQueryClient()
  const [messageApi, messageHolder] = message.useMessage()

  const [section, setSection] = useState<ProfileSection>('basic')
  const [editing, setEditing] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [draftAvatarUrl, setDraftAvatarUrl] = useState<string | null>(null)
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({})

  // Basic info form (used only in edit mode)
  const [basicForm] = Form.useForm<BasicFormValues>()

  // Modals for Bank Card, Identity Doc, Work Exp, Edu Exp
  const [bankModal, setBankModal] = useState<{ open: boolean; index: number | null }>({ open: false, index: null })
  const [bankForm] = Form.useForm<ProfileBankCard>()
  const [bankAttachments, setBankAttachments] = useState<ProfileAttachment[]>([])

  const [docModal, setDocModal] = useState<{ open: boolean; index: number | null }>({ open: false, index: null })
  const [docForm] = Form.useForm<ProfileIdentityDoc>()
  const [docAttachments, setDocAttachments] = useState<ProfileAttachment[]>([])

  const [workModal, setWorkModal] = useState<{ open: boolean; index: number | null }>({ open: false, index: null })
  const [workForm] = Form.useForm<ProfileExperience>()

  const [eduModal, setEduModal] = useState<{ open: boolean; index: number | null }>({ open: false, index: null })
  const [eduForm] = Form.useForm<ProfileExperience>()

  // Login logs filters & pagination
  const [logFilters, setLogFilters] = useState<{ result: string; keyword: string }>({ result: '', keyword: '' })
  const [logPage, setLogPage] = useState<{ pageNo: number; pageSize: number }>({ pageNo: 1, pageSize: 10 })

  const canEdit = hasPortalActionPermission(session.me, 'portal:profile:edit')
  const canViewLogs = hasPortalActionPermission(session.me, 'portal:profile:loginLogs')

  const loginLogsQuery = useMyLoginLogs({
    result: logFilters.result || undefined,
    keyword: logFilters.keyword.trim() || undefined,
    pageNo: logPage.pageNo,
    pageSize: logPage.pageSize,
    enabled: section === 'loginLogs' && canViewLogs,
  })

  const data = profile.data
  const hasStaff = Boolean(data?.staff)

  const saveMutation = useMutation({
    mutationFn: (payload: UpdatePortalProfile) => portalAuth.updateProfile(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(profileQueryKey(session.sessionKey), updated)
      void messageApi.success('保存成功')
    },
    onError: (err) => {
      void messageApi.error(err instanceof Error ? err.message : '保存失败，请重试')
    },
  })

  const toggleReveal = (key: string) => {
    setRevealedKeys((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const copyValue = (value: string, label: string) => {
    void navigator.clipboard
      ?.writeText(value)
      .then(() => messageApi.success(`已复制${label}`))
      .catch(() => messageApi.info(`${label}：${value}`))
  }

  const enterEditMode = () => {
    if (!data) return
    setDraftAvatarUrl(data.avatarUrl ?? '')
    basicForm.setFieldsValue({
      displayName: data.displayName || '',
      realName: data.realName || '',
      gender: (data.gender as ProfileGender) || 'UNDISCLOSED',
      ethnicity: data.ethnicity || '',
      mobile: data.mobile || '',
      email: data.email || '',
      bio: data.staff?.bio || '',
    })
    setEditing(true)
  }

  const cancelEditMode = () => {
    setEditing(false)
    setDraftAvatarUrl(null)
  }

  const handleSaveBasic = async () => {
    if (!data) return
    const values = await basicForm.validateFields()
    const payload: UpdatePortalProfile = {
      displayName: values.displayName.trim(),
      realName: values.realName.trim(),
      gender: values.gender,
      ethnicity: (values.ethnicity ?? '').trim(),
      mobile: (values.mobile ?? '').trim(),
      email: (values.email ?? '').trim(),
      avatarUrl: draftAvatarUrl ?? data.avatarUrl ?? '',
      ...(data.staff ? { bio: (values.bio ?? '').trim() } : {}),
    }
    await saveMutation.mutateAsync(payload)
    setEditing(false)
    setDraftAvatarUrl(null)
  }

  const handleAvatarUpload = async (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/gif'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      void messageApi.error('请选择 2 MB 以内的 PNG、JPEG 或 GIF 图片')
      return
    }
    setUploadingAvatar(true)
    try {
      const uploaded = await portalAuth.uploadAvatar(file)
      if (section === 'basic') {
        setDraftAvatarUrl(uploaded.url)
        void messageApi.success('头像已上传，点击保存生效')
      } else {
        await saveMutation.mutateAsync({ avatarUrl: uploaded.url })
      }
    } catch (err) {
      void messageApi.error(err instanceof Error ? err.message : '头像上传失败')
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handleUploadAttachment = async (
    file: File,
    category: string,
    onDone: (att: ProfileAttachment) => void,
  ) => {
    try {
      const uploaded = await portalAuth.uploadFile(file, category)
      const kb = Math.max(1, Math.round(uploaded.size / 1024))
      onDone({
        name: uploaded.fileName,
        url: uploaded.url,
        size: kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`,
      })
      void messageApi.success(`已上传：${uploaded.fileName}`)
    } catch (err) {
      void messageApi.error(err instanceof Error ? err.message : '附件上传失败')
    }
  }

  // Bank card CRUD (immediate save)
  const openBankModal = (index: number | null) => {
    if (!data) return
    const item = index !== null ? data.bankCards[index] : undefined
    setBankModal({ open: true, index })
    setBankAttachments([...(item?.attachments ?? [])])
    bankForm.setFieldsValue(
      item ?? {
        bankName: '',
        cardNo: '',
        accountHolder: data.realName || data.displayName || '',
        usage: '常用收款卡',
        currency: 'CNY',
        note: '',
      },
    )
  }

  const submitBankCard = async () => {
    if (!data) return
    const values = await bankForm.validateFields()
    const nextItem: ProfileBankCard = {
      bankName: values.bankName.trim(),
      cardNo: values.cardNo.replace(/\s+/g, ''),
      accountHolder: (values.accountHolder ?? '').trim() || data.realName || data.displayName,
      usage: values.usage || '',
      currency: values.currency || 'CNY',
      note: (values.note ?? '').trim(),
      attachments: bankAttachments,
    }
    const nextCards = [...data.bankCards]
    if (bankModal.index !== null) nextCards[bankModal.index] = nextItem
    else nextCards.push(nextItem)
    await saveMutation.mutateAsync({ bankCards: nextCards })
    setBankModal({ open: false, index: null })
  }

  const removeBankCard = async (index: number) => {
    if (!data) return
    const nextCards = data.bankCards.filter((_, idx) => idx !== index)
    await saveMutation.mutateAsync({ bankCards: nextCards })
  }

  // Identity docs CRUD (enum docType + date range validFrom ~ validUntil)
  const openDocModal = (index: number | null) => {
    if (!data) return
    const item = index !== null ? data.identityDocs[index] : undefined
    setDocModal({ open: true, index })
    setDocAttachments([...(item?.attachments ?? [])])
    docForm.setFieldsValue(
      item ?? {
        country: '',
        docType: 'CITIZENSHIP',
        idCardNo: '',
        passportNo: '',
        driverLicenseNo: '',
        validFrom: '',
        validUntil: '',
        note: '',
      },
    )
  }

  const submitIdentityDoc = async () => {
    if (!data) return
    const values = await docForm.validateFields()
    const validFrom = (values.validFrom ?? '').trim()
    const validUntil = (values.validUntil ?? '').trim()
    if (validFrom && validUntil && validFrom > validUntil) {
      void messageApi.error('证件有效期的起始日期不能晚于截止日期')
      return
    }
    const nextItem: ProfileIdentityDoc = {
      country: values.country.trim(),
      docType: values.docType || 'CITIZENSHIP',
      idCardNo: (values.idCardNo ?? '').trim(),
      passportNo: (values.passportNo ?? '').trim(),
      driverLicenseNo: (values.driverLicenseNo ?? '').trim(),
      validFrom,
      validUntil,
      note: (values.note ?? '').trim(),
      attachments: docAttachments,
    }
    const nextDocs = [...data.identityDocs]
    if (docModal.index !== null) nextDocs[docModal.index] = nextItem
    else nextDocs.push(nextItem)
    await saveMutation.mutateAsync({ identityDocs: nextDocs })
    setDocModal({ open: false, index: null })
  }

  const removeIdentityDoc = async (index: number) => {
    if (!data) return
    const nextDocs = data.identityDocs.filter((_, idx) => idx !== index)
    await saveMutation.mutateAsync({ identityDocs: nextDocs })
  }

  // Work & Education experience CRUD
  const openWorkModal = (index: number | null) => {
    if (!data?.staff) return
    const item = index !== null ? data.staff.workExperiences[index] : undefined
    setWorkModal({ open: true, index })
    workForm.setFieldsValue(item ?? { company: '', title: '', startDate: '', endDate: '', note: '' })
  }

  const submitWorkExp = async () => {
    if (!data?.staff) return
    const values = await workForm.validateFields()
    const nextList = [...data.staff.workExperiences]
    const nextItem: ProfileExperience = {
      company: (values.company ?? '').trim(),
      title: (values.title ?? '').trim(),
      startDate: (values.startDate ?? '').trim(),
      endDate: (values.endDate ?? '').trim() || '至今',
      note: (values.note ?? '').trim(),
      attachments: workModal.index !== null ? (data.staff.workExperiences[workModal.index]?.attachments ?? []) : [],
    }
    if (workModal.index !== null) nextList[workModal.index] = nextItem
    else nextList.unshift(nextItem)
    await saveMutation.mutateAsync({ workExperiences: nextList })
    setWorkModal({ open: false, index: null })
  }

  const removeWorkExp = async (index: number) => {
    if (!data?.staff) return
    await saveMutation.mutateAsync({
      workExperiences: data.staff.workExperiences.filter((_, idx) => idx !== index),
    })
  }

  const openEduModal = (index: number | null) => {
    if (!data?.staff) return
    const item = index !== null ? data.staff.educationExperiences[index] : undefined
    setEduModal({ open: true, index })
    eduForm.setFieldsValue(item ?? { school: '', major: '', degree: '本科', startDate: '', endDate: '', note: '' })
  }

  const submitEduExp = async () => {
    if (!data?.staff) return
    const values = await eduForm.validateFields()
    const nextList = [...data.staff.educationExperiences]
    const nextItem: ProfileExperience = {
      school: (values.school ?? '').trim(),
      major: (values.major ?? '').trim(),
      degree: values.degree || '本科',
      startDate: (values.startDate ?? '').trim(),
      endDate: (values.endDate ?? '').trim(),
      note: (values.note ?? '').trim(),
      attachments: eduModal.index !== null ? (data.staff.educationExperiences[eduModal.index]?.attachments ?? []) : [],
    }
    if (eduModal.index !== null) nextList[eduModal.index] = nextItem
    else nextList.unshift(nextItem)
    await saveMutation.mutateAsync({ educationExperiences: nextList })
    setEduModal({ open: false, index: null })
  }

  const removeEduExp = async (index: number) => {
    if (!data?.staff) return
    await saveMutation.mutateAsync({
      educationExperiences: data.staff.educationExperiences.filter((_, idx) => idx !== index),
    })
  }

  const navItems = useMemo(() => {
    const items: Array<{ key: ProfileSection; title: string; sub: string; icon: React.ReactNode; badge?: string }> = [
      {
        key: 'basic',
        title: isEn ? 'Basic Profile' : '基础信息',
        sub: isEn ? 'Personal profile and contact details' : '个人基本资料与联系方式',
        icon: <UserOutlined />,
      },
      {
        key: 'bank',
        title: isEn ? 'Bank Cards' : '银行卡',
        sub: isEn ? 'Payroll and reimbursement accounts' : '银行卡与收款账户',
        icon: <BankOutlined />,
        badge: String(data?.bankCards?.length ?? 0),
      },
      {
        key: 'identity',
        title: isEn ? 'Identity Documents' : '证件信息',
        sub: isEn ? 'National IDs, passports, and licenses' : '按国家聚合证件类型与法定证件',
        icon: <IdcardOutlined />,
        badge: String(data?.identityDocs?.length ?? 0),
      },
    ]
    if (hasStaff && data?.staff) {
      items.push({
        key: 'staff',
        title: isEn ? 'Staff & Career' : '职员与履历',
        sub: isEn ? 'Organization, work & education history' : '任职信息、工作与教育经历',
        icon: <SolutionOutlined />,
        badge: data.staff.grade || undefined,
      })
    }
    if (canViewLogs) {
      items.push({
        key: 'loginLogs',
        title: isEn ? 'Sign-In Logs' : '登录日志',
        sub: isEn ? 'Recent sign-in timestamps and devices' : '本人登录时间、设备与结果记录',
        icon: <ClockCircleOutlined />,
      })
    }
    return items
  }, [data, hasStaff, canViewLogs, isEn])

  if (profile.isPending) return <div className="portal-profile-page"><Skeleton active paragraph={{ rows: 8 }} /></div>
  if (!data || profile.isError) {
    return (
      <div className="portal-profile-page">
        <Alert
          type="error"
          showIcon
          title={isEn ? 'Failed to load profile' : '个人资料加载失败'}
          description={profile.error instanceof Error ? profile.error.message : undefined}
          action={<Button onClick={() => void profile.refetch()}>{isEn ? 'Retry' : '重试'}</Button>}
        />
      </div>
    )
  }

  const canEditCurrentSection = canEdit && section !== 'loginLogs'
  const effectiveAvatarUrl = editing && draftAvatarUrl !== null ? draftAvatarUrl : data.avatarUrl

  return (
    <div className="portal-profile-page">
      {messageHolder}
      <div className="portal-profile-heading">
        <div>
          <Space align="center" size={10}>
            <Typography.Title level={3} style={{ margin: 0 }}>{isEn ? 'My Profile' : '个人资料'}</Typography.Title>
            {editing && canEditCurrentSection && <Tag color="blue">{isEn ? 'Editing' : '编辑模式'}</Tag>}
          </Space>
          <Typography.Text type="secondary" style={{ display: 'block', marginTop: 4, fontSize: 13 }}>
            {editing && canEditCurrentSection
              ? (isEn ? 'Editing mode active. Save your changes when done.' : '当前处于编辑状态，修改后保存即可生效。')
              : (isEn ? 'View personal details, bank accounts, identity documents, and sign-in history.' : '查看个人基础资料、银行卡、证件信息与本人登录记录。')}
          </Typography.Text>
        </div>
        {canEditCurrentSection && (
          <Space>
            {!editing ? (
              <Button type="primary" icon={<EditOutlined />} onClick={enterEditMode}>
                {isEn ? 'Edit Profile' : '编辑信息'}
              </Button>
            ) : section === 'basic' ? (
              <>
                <Button disabled={saveMutation.isPending || uploadingAvatar} onClick={cancelEditMode}>
                  {isEn ? 'Cancel' : '取消'}
                </Button>
                <Button
                  type="primary"
                  loading={saveMutation.isPending}
                  disabled={uploadingAvatar}
                  onClick={() => void handleSaveBasic()}
                >
                  {isEn ? 'Save' : '保存'}
                </Button>
              </>
            ) : (
              <Button type="primary" onClick={cancelEditMode}>
                {isEn ? 'Done' : '完成编辑'}
              </Button>
            )}
          </Space>
        )}
      </div>

      <div className="portal-profile-columns">
        {/* 左侧名片 + 分区导航 */}
        <aside className="portal-profile-rail">
          <Card className="portal-profile-summary">
            <div className="portal-profile-summary-inner">
              <ProfileAvatar url={effectiveAvatarUrl} size={86} />
              <Typography.Title level={4} style={{ margin: '12px 0 2px' }}>
                {data.displayName || data.username}
              </Typography.Title>
              <Typography.Text type="secondary" className="portal-profile-mono">
                {data.username}
              </Typography.Text>
              <div className="portal-profile-org-pill">
                {data.staff
                  ? `${data.staff.deptName || data.staff.orgName}${data.staff.positionName ? ` · ${data.staff.positionName}` : ''}`
                  : '个人账号'}
              </div>
              {editing && canEditCurrentSection && (
                <div className="portal-profile-avatar-actions">
                  <Space size={8}>
                    <Upload
                      accept="image/png,image/jpeg,image/gif"
                      showUploadList={false}
                      beforeUpload={(file) => {
                        void handleAvatarUpload(file)
                        return Upload.LIST_IGNORE
                      }}
                      disabled={uploadingAvatar || saveMutation.isPending}
                    >
                      <Button size="small" icon={<CameraOutlined />} loading={uploadingAvatar}>
                        更换头像
                      </Button>
                    </Upload>
                    {effectiveAvatarUrl && (
                      <Button
                        size="small"
                        type="text"
                        danger
                        onClick={() => {
                          if (section === 'basic') setDraftAvatarUrl('')
                          else void saveMutation.mutateAsync({ avatarUrl: '' })
                        }}
                      >
                        移除头像
                      </Button>
                    )}
                  </Space>
                  <Typography.Text type="secondary" style={{ fontSize: 11.5 }}>
                    PNG、JPEG 或 GIF，最大 2 MB
                  </Typography.Text>
                </div>
              )}
            </div>
          </Card>

          <Card className="portal-profile-nav-card" styles={{ body: { padding: 8 } }}>
            <nav className="portal-profile-nav" aria-label="个人资料导航">
              {navItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`portal-profile-nav-btn${section === item.key ? ' active' : ''}`}
                  onClick={() => {
                    setSection(item.key)
                    if (item.key === 'loginLogs') {
                      setEditing(false)
                      setDraftAvatarUrl(null)
                    } else if (editing && item.key === 'basic') {
                      setDraftAvatarUrl(data.avatarUrl ?? '')
                      basicForm.setFieldsValue({
                        displayName: data.displayName || '',
                        realName: data.realName || '',
                        gender: (data.gender as ProfileGender) || 'UNDISCLOSED',
                        ethnicity: data.ethnicity || '',
                        mobile: data.mobile || '',
                        email: data.email || '',
                        bio: data.staff?.bio || '',
                      })
                    }
                  }}
                >
                  <span className="portal-profile-nav-icon">{item.icon}</span>
                  <span className="portal-profile-nav-text">
                    <strong>{item.title}</strong>
                    <small>{item.sub}</small>
                  </span>
                  {item.badge && <span className="portal-profile-nav-badge">{item.badge}</span>}
                </button>
              ))}
            </nav>
          </Card>
        </aside>

        {/* 右侧分区内容 */}
        <div className="portal-profile-details">
          {/* 1. 基础信息 */}
          {section === 'basic' && (
            <Card
              className={editing ? 'portal-profile-card-editing' : undefined}
              title="基础信息"
              extra={editing ? <Tag color="blue">编辑中</Tag> : undefined}
            >
              {editing ? (
                <Form<BasicFormValues> form={basicForm} layout="vertical" onFinish={() => void handleSaveBasic()}>
                  <div className="portal-profile-fields">
                    <Form.Item label="登录账号">
                      <Input value={data.username} disabled className="portal-profile-mono" />
                    </Form.Item>
                    <Form.Item
                      name="displayName"
                      label="显示名称"
                      rules={[
                        { required: true, whitespace: true, message: '请输入显示名称' },
                        { max: 128 },
                      ]}
                    >
                      <Input maxLength={128} />
                    </Form.Item>
                    <Form.Item
                      name="realName"
                      label="真实姓名"
                      rules={[
                        { required: true, whitespace: true, message: '请输入真实姓名' },
                        { max: 128 },
                      ]}
                    >
                      <Input maxLength={128} />
                    </Form.Item>
                    <Form.Item name="gender" label="性别">
                      <Select options={GENDER_OPTIONS} />
                    </Form.Item>
                    <Form.Item name="ethnicity" label="民族 / 种族">
                      <Input maxLength={64} placeholder="如：汉族" />
                    </Form.Item>
                    <Form.Item name="mobile" label="手机号">
                      <Input maxLength={32} placeholder="例如 +8613800000000" />
                    </Form.Item>
                    <Form.Item
                      name="email"
                      label="邮箱"
                      rules={[{ type: 'email', transform: (v?: string) => v?.trim(), message: '请输入有效邮箱' }]}
                      style={{ gridColumn: '1 / -1' }}
                    >
                      <Input maxLength={254} />
                    </Form.Item>
                    {data.staff && (
                      <Form.Item name="bio" label="个人介绍" style={{ gridColumn: '1 / -1' }}>
                        <Input.TextArea rows={3} placeholder="简要介绍专业方向或个人说明" />
                      </Form.Item>
                    )}
                  </div>
                  <div className="portal-profile-edit-footer">
                    <Button disabled={saveMutation.isPending} onClick={cancelEditMode}>
                      取消
                    </Button>
                    <Button type="primary" htmlType="submit" loading={saveMutation.isPending}>
                      保存
                    </Button>
                  </div>
                </Form>
              ) : (
                <div className="portal-profile-kv-grid">
                  <div className="portal-profile-kv">
                    <span className="k">登录账号</span>
                    <span className="v portal-profile-mono">{data.username}</span>
                  </div>
                  <div className="portal-profile-kv">
                    <span className="k">显示名称</span>
                    <span className="v">{data.displayName || '—'}</span>
                  </div>
                  <div className="portal-profile-kv">
                    <span className="k">真实姓名</span>
                    <span className="v">{data.realName || '—'}</span>
                  </div>
                  <div className="portal-profile-kv">
                    <span className="k">性别</span>
                    <span className="v">{genderText(data.gender)}</span>
                  </div>
                  <div className="portal-profile-kv">
                    <span className="k">民族 / 种族</span>
                    <span className="v">{data.ethnicity || '—'}</span>
                  </div>
                  <div className="portal-profile-kv">
                    <span className="k">手机号</span>
                    <span className="v portal-profile-mono">{data.mobile || '—'}</span>
                  </div>
                  <div className="portal-profile-kv span-2">
                    <span className="k">邮箱</span>
                    <span className="v">{data.email || '—'}</span>
                  </div>
                  {data.staff && (
                    <div className="portal-profile-kv span-2">
                      <span className="k">个人介绍</span>
                      <span className="v prose">{data.staff.bio || '—'}</span>
                    </div>
                  )}
                </div>
              )}
            </Card>
          )}

          {/* 2. 银行卡 */}
          {section === 'bank' && (
            <Card
              className={editing ? 'portal-profile-card-editing' : undefined}
              title="银行卡"
              extra={
                editing ? (
                  <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => openBankModal(null)}>
                    新增银行卡
                  </Button>
                ) : undefined
              }
            >
              {data.bankCards.length === 0 ? (
                <div className="portal-profile-empty">
                  <Typography.Text type="secondary">
                    {editing ? '暂未添加银行卡，点击右上角新增。' : '暂未添加银行卡，点击右上角「编辑信息」可维护。'}
                  </Typography.Text>
                </div>
              ) : (
                <div className="portal-profile-bank-grid">
                  {data.bankCards.map((card, idx) => {
                    const rKey = `card-${idx}`
                    const open = Boolean(revealedKeys[rKey])
                    return (
                      <div key={`${card.cardNo}-${idx}`} className="portal-profile-bank-tile">
                        <div className="portal-profile-bank-head">
                          <div>
                            <div className="portal-profile-bank-name">{card.bankName}</div>
                            <div className="portal-profile-bank-sub">
                              持卡人：{card.accountHolder || data.realName || '—'} · {card.currency || 'CNY'}
                            </div>
                          </div>
                          {card.usage && <Tag color={card.usage === '工资卡' ? 'blue' : card.usage === '报销卡' ? 'green' : 'purple'}>{card.usage}</Tag>}
                        </div>
                        <div className="portal-profile-card-no">
                          <code className="portal-profile-mono">
                            {open ? formatCardFull(card.cardNo) : maskCardNo(card.cardNo)}
                          </code>
                          <Space size={4}>
                            <Button
                              size="small"
                              type="text"
                              icon={open ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                              onClick={() => toggleReveal(rKey)}
                            />
                            <Button
                              size="small"
                              type="text"
                              icon={<CopyOutlined />}
                              onClick={() => copyValue(card.cardNo, '银行卡号')}
                            />
                          </Space>
                        </div>
                        {card.note && <div className="portal-profile-bank-note">备注：{card.note}</div>}
                        {((card.attachments?.length ?? 0) > 0 || editing) && (
                          <div className="portal-profile-bank-foot">
                            <div className="portal-profile-att-list">
                              {(card.attachments ?? []).map((att, aIdx) => (
                                <span key={`${att.name}-${aIdx}`} className="portal-profile-att-chip">
                                  <PaperClipOutlined /> {att.name}
                                </span>
                              ))}
                            </div>
                            {editing && (
                              <Space size={4}>
                                <Button size="small" onClick={() => openBankModal(idx)}>编辑</Button>
                                <Popconfirm title="确定删除这张银行卡？" onConfirm={() => void removeBankCard(idx)}>
                                  <Button size="small" danger type="text" icon={<DeleteOutlined />}>删除</Button>
                                </Popconfirm>
                              </Space>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>
          )}

          {/* 3. 证件信息 */}
          {section === 'identity' && (
            <Card
              className={editing ? 'portal-profile-card-editing' : undefined}
              title="国籍与法定证件列表"
              extra={
                editing ? (
                  <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => openDocModal(null)}>
                    添加国家证件组
                  </Button>
                ) : undefined
              }
            >
              {data.identityDocs.length === 0 ? (
                <div className="portal-profile-empty">
                  <Typography.Text type="secondary">
                    {editing ? '暂未添加证件记录，点击右上角添加。' : '暂未添加证件记录，点击右上角「编辑信息」可维护。'}
                  </Typography.Text>
                </div>
              ) : (
                <Space direction="vertical" size={14} style={{ width: '100%' }}>
                  {data.identityDocs.map((doc, idx) => {
                    const idKey = `doc-${idx}-id`
                    const ppKey = `doc-${idx}-pp`
                    return (
                      <div key={`${doc.country}-${idx}`} className="portal-profile-doc-card">
                        <div className="portal-profile-doc-head">
                          <Space size={8}>
                            <strong>{doc.country}</strong>
                            <Tag color="blue">{identityDocTypeLabel(doc.docType)}</Tag>
                          </Space>
                          {editing && (
                            <Space size={6}>
                              <Button size="small" onClick={() => openDocModal(idx)}>编辑</Button>
                              <Popconfirm title={`确定删除「${doc.country}」的证件记录？`} onConfirm={() => void removeIdentityDoc(idx)}>
                                <Button size="small" danger type="text" icon={<DeleteOutlined />}>删除</Button>
                              </Popconfirm>
                            </Space>
                          )}
                        </div>
                        <div className="portal-profile-kv-grid-3">
                          <div className="portal-profile-kv">
                            <span className="k">
                              身份证 / 国民号
                              {doc.idCardNo && (
                                <Button type="link" size="small" style={{ padding: 0, height: 'auto' }} onClick={() => toggleReveal(idKey)}>
                                  {revealedKeys[idKey] ? '隐藏' : '明文'}
                                </Button>
                              )}
                            </span>
                            <span className="v portal-profile-mono">
                              {doc.idCardNo ? (revealedKeys[idKey] ? doc.idCardNo : maskMiddle(doc.idCardNo, 6, 4)) : '—'}
                            </span>
                          </div>
                          <div className="portal-profile-kv">
                            <span className="k">
                              护照号
                              {doc.passportNo && (
                                <Button type="link" size="small" style={{ padding: 0, height: 'auto' }} onClick={() => toggleReveal(ppKey)}>
                                  {revealedKeys[ppKey] ? '隐藏' : '明文'}
                                </Button>
                              )}
                            </span>
                            <span className="v portal-profile-mono">
                              {doc.passportNo ? (revealedKeys[ppKey] ? doc.passportNo : maskMiddle(doc.passportNo, 2, 3)) : '—'}
                            </span>
                          </div>
                          <div className="portal-profile-kv">
                            <span className="k">驾照号及车型</span>
                            <span className="v portal-profile-mono">{doc.driverLicenseNo || '—'}</span>
                          </div>
                          <div className="portal-profile-kv">
                            <span className="k">证件有效期</span>
                            <span className="v portal-profile-mono">{formatValidRange(doc.validFrom, doc.validUntil)}</span>
                          </div>
                          <div className="portal-profile-kv span-2">
                            <span className="k">备注</span>
                            <span className="v prose">{doc.note || '—'}</span>
                          </div>
                        </div>
                        {(doc.attachments?.length ?? 0) > 0 && (
                          <div className="portal-profile-att-list" style={{ marginTop: 12 }}>
                            {(doc.attachments ?? []).map((att, aIdx) => (
                              <span key={`${att.name}-${aIdx}`} className="portal-profile-att-chip">
                                <PaperClipOutlined /> {att.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </Space>
              )}
            </Card>
          )}

          {/* 4. 职员与履历（仅有关联职员时展示，不含角色/权限上下文） */}
          {section === 'staff' && data.staff && (
            <>
              <Card title="任职信息" extra={<Tag>只读</Tag>}>
                <div className="portal-profile-kv-grid-3">
                  <div className="portal-profile-kv">
                    <span className="k">工号</span>
                    <span className="v portal-profile-mono">{data.staff.empNo || '—'}</span>
                  </div>
                  <div className="portal-profile-kv">
                    <span className="k">状态</span>
                    <span className="v">
                      <Tag color={data.staff.status === 'ACTIVE' ? 'success' : 'default'}>
                        {data.staff.status === 'ACTIVE' ? '在职' : data.staff.status}
                      </Tag>
                    </span>
                  </div>
                  <div className="portal-profile-kv">
                    <span className="k">入职日期</span>
                    <span className="v portal-profile-mono">{data.staff.hireDate || '—'}</span>
                  </div>
                  <div className="portal-profile-kv">
                    <span className="k">所属组织</span>
                    <span className="v">{data.staff.orgName || '—'}</span>
                  </div>
                  <div className="portal-profile-kv">
                    <span className="k">部门</span>
                    <span className="v">
                      {data.staff.deptName || '—'}
                      {(data.staff.extraDepts ?? []).map((d) => (
                        <Tag key={d} style={{ marginLeft: 4 }}>兼：{d}</Tag>
                      ))}
                    </span>
                  </div>
                  <div className="portal-profile-kv">
                    <span className="k">岗位与职级</span>
                    <span className="v">
                      {data.staff.positionName || '—'}
                      {data.staff.grade && <Tag color="blue" style={{ marginLeft: 4 }}>{data.staff.grade}</Tag>}
                    </span>
                  </div>
                </div>
              </Card>

              <Card
                className={editing ? 'portal-profile-card-editing' : undefined}
                title="工作经历"
                extra={
                  editing ? (
                    <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => openWorkModal(null)}>
                      新增工作经历
                    </Button>
                  ) : undefined
                }
              >
                {data.staff.workExperiences.length === 0 ? (
                  <Typography.Text type="secondary">暂无工作经历</Typography.Text>
                ) : (
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    {data.staff.workExperiences.map((w, idx) => (
                      <div key={`${w.company}-${idx}`} className="portal-profile-timeline-item">
                        <div className="portal-profile-timeline-head">
                          <div>
                            <strong>{w.company} · {w.title}</strong>
                            <div className="portal-profile-mono" style={{ fontSize: 12, color: '#64748b' }}>
                              {w.startDate || '—'} — {w.endDate || '至今'}
                            </div>
                          </div>
                          {editing && (
                            <Space size={4}>
                              <Button size="small" onClick={() => openWorkModal(idx)}>编辑</Button>
                              <Popconfirm title="确定删除这条工作经历？" onConfirm={() => void removeWorkExp(idx)}>
                                <Button size="small" danger type="text">删除</Button>
                              </Popconfirm>
                            </Space>
                          )}
                        </div>
                        {w.note && <div style={{ marginTop: 6, color: '#334155', fontSize: 13 }}>{w.note}</div>}
                      </div>
                    ))}
                  </Space>
                )}
              </Card>

              <Card
                className={editing ? 'portal-profile-card-editing' : undefined}
                title="教育经历与个人简历"
                extra={
                  editing ? (
                    <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => openEduModal(null)}>
                      新增教育经历
                    </Button>
                  ) : undefined
                }
              >
                {data.staff.educationExperiences.length === 0 ? (
                  <Typography.Text type="secondary">暂无教育经历</Typography.Text>
                ) : (
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    {data.staff.educationExperiences.map((ed, idx) => (
                      <div key={`${ed.school}-${idx}`} className="portal-profile-timeline-item edu">
                        <div className="portal-profile-timeline-head">
                          <div>
                            <strong>{ed.school} · {ed.major}</strong>{' '}
                            {ed.degree && <Tag color="blue">{ed.degree}</Tag>}
                            <div className="portal-profile-mono" style={{ fontSize: 12, color: '#64748b' }}>
                              {ed.startDate || '—'} — {ed.endDate || '—'}
                            </div>
                          </div>
                          {editing && (
                            <Space size={4}>
                              <Button size="small" onClick={() => openEduModal(idx)}>编辑</Button>
                              <Popconfirm title="确定删除这条教育经历？" onConfirm={() => void removeEduExp(idx)}>
                                <Button size="small" danger type="text">删除</Button>
                              </Popconfirm>
                            </Space>
                          )}
                        </div>
                        {ed.note && <div style={{ marginTop: 6, color: '#64748b', fontSize: 12.5 }}>备注：{ed.note}</div>}
                      </div>
                    ))}
                  </Space>
                )}

                <div className="portal-profile-resume-box">
                  <div className="portal-profile-resume-head">
                    <strong>个人简历附件 ({data.staff.resumes.length})</strong>
                    {editing && (
                      <Upload
                        showUploadList={false}
                        beforeUpload={(file) => {
                          void handleUploadAttachment(file, 'resumes', (att) => {
                            void saveMutation.mutateAsync({ resumes: [...(data.staff?.resumes ?? []), att] })
                          })
                          return Upload.LIST_IGNORE
                        }}
                      >
                        <Button size="small" icon={<UploadOutlined />}>上传简历</Button>
                      </Upload>
                    )}
                  </div>
                  <div className="portal-profile-att-list">
                    {data.staff.resumes.length === 0 ? (
                      <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>暂无简历附件</Typography.Text>
                    ) : (
                      data.staff.resumes.map((att, idx) => (
                        <span key={`${att.name}-${idx}`} className="portal-profile-att-chip">
                          <PaperClipOutlined /> {att.name}
                          {editing && (
                            <Button
                              type="text"
                              size="small"
                              danger
                              style={{ padding: '0 4px', height: 18 }}
                              onClick={() =>
                                void saveMutation.mutateAsync({
                                  resumes: (data.staff?.resumes ?? []).filter((_, i) => i !== idx),
                                })
                              }
                            >
                              ×
                            </Button>
                          )}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </Card>
            </>
          )}

          {/* 5. 登录日志（仅本人只读） */}
          {section === 'loginLogs' && (
            <Card
              title="本人登录日志"
              extra={
                <Space wrap size={8}>
                  <Select
                    placeholder="全部结果"
                    style={{ width: 110 }}
                    allowClear
                    value={logFilters.result || undefined}
                    onChange={(v) => {
                      setLogFilters((f) => ({ ...f, result: v ?? '' }))
                      setLogPage((p) => ({ ...p, pageNo: 1 }))
                    }}
                    options={[
                      { value: 'SUCCESS', label: '成功' },
                      { value: 'FAILED', label: '失败' },
                    ]}
                  />
                  <Input
                    placeholder="搜索 IP / 终端 / 客户端"
                    style={{ width: 200 }}
                    allowClear
                    value={logFilters.keyword}
                    onChange={(e) => {
                      setLogFilters((f) => ({ ...f, keyword: e.target.value }))
                      setLogPage((p) => ({ ...p, pageNo: 1 }))
                    }}
                  />
                </Space>
              }
            >
              <Table<SelfLoginLogItem>
                rowKey="id"
                size="middle"
                loading={loginLogsQuery.isPending}
                dataSource={[...(loginLogsQuery.data?.records ?? [])]}
                scroll={{ x: 720 }}
                pagination={{
                  current: logPage.pageNo,
                  pageSize: logPage.pageSize,
                  total: loginLogsQuery.data?.page?.total ?? 0,
                  showSizeChanger: true,
                  onChange: (pageNo, pageSize) => setLogPage({ pageNo, pageSize }),
                }}
                columns={[
                  {
                    title: `登录时间 (${getBrowserTimeZone()})`,
                    dataIndex: 'loginAt',
                    width: 180,
                    render: (v: string) => <span className="portal-profile-mono">{formatLocalDateTime(v)}</span>,
                  },
                  {
                    title: '结果',
                    dataIndex: 'result',
                    width: 86,
                    render: (v: string) =>
                      v === 'SUCCESS' ? <Tag color="success">成功</Tag> : <Tag color="error">失败</Tag>,
                  },
                  {
                    title: '端类型',
                    dataIndex: 'channel',
                    width: 96,
                    render: (v: string) => <Tag>{v || 'BROWSER'}</Tag>,
                  },
                  { title: '终端平台', dataIndex: 'platform', width: 170, ellipsis: true },
                  { title: '客户端', dataIndex: 'clientName', width: 150, ellipsis: true },
                  {
                    title: '登录 IP',
                    dataIndex: 'ipAddress',
                    width: 135,
                    render: (v: string) => <span className="portal-profile-mono">{v || '—'}</span>,
                  },
                  { title: '说明', dataIndex: 'message', ellipsis: true },
                ]}
              />
            </Card>
          )}
        </div>
      </div>

      {/* 银行卡弹窗 */}
      <Modal
        title={bankModal.index !== null ? '编辑银行卡' : '新增银行卡'}
        open={bankModal.open}
        onCancel={() => setBankModal({ open: false, index: null })}
        onOk={() => void submitBankCard()}
        confirmLoading={saveMutation.isPending}
        okText="保存"
      >
        <Form<ProfileBankCard> form={bankForm} layout="vertical">
          <Form.Item name="bankName" label="开户行" rules={[{ required: true, whitespace: true, message: '请输入开户行' }]}>
            <Input placeholder="如：招商银行上海张江支行" />
          </Form.Item>
          <Form.Item name="cardNo" label="银行卡号" rules={[{ required: true, whitespace: true, message: '请输入银行卡号' }]}>
            <Input className="portal-profile-mono" placeholder="请输入银行卡号" />
          </Form.Item>
          <div className="portal-profile-fields">
            <Form.Item name="accountHolder" label="持卡人">
              <Input />
            </Form.Item>
            <Form.Item name="usage" label="用途">
              <Select options={BANK_USAGE_OPTIONS} allowClear />
            </Form.Item>
            <Form.Item name="currency" label="币种">
              <Select options={CURRENCY_OPTIONS} />
            </Form.Item>
          </div>
          <Form.Item name="note" label="备注">
            <Input placeholder="可选说明" />
          </Form.Item>
          <Form.Item label="银行卡附件">
            <Space direction="vertical" size={8} style={{ width: '100%' }}>
              <Upload
                showUploadList={false}
                beforeUpload={(file) => {
                  void handleUploadAttachment(file, 'bank-cards', (att) => setBankAttachments((prev) => [...prev, att]))
                  return Upload.LIST_IGNORE
                }}
              >
                <Button size="small" icon={<UploadOutlined />}>上传卡面照片 / 附件</Button>
              </Upload>
              <div className="portal-profile-att-list">
                {bankAttachments.map((att, idx) => (
                  <span key={`${att.name}-${idx}`} className="portal-profile-att-chip">
                    <PaperClipOutlined /> {att.name}
                    <Button
                      type="text"
                      size="small"
                      danger
                      style={{ padding: '0 4px', height: 18 }}
                      onClick={() => setBankAttachments((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      ×
                    </Button>
                  </span>
                ))}
              </div>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      {/* 证件信息弹窗 */}
      <Modal
        title={docModal.index !== null ? '编辑国家证件组' : '添加国家证件组'}
        open={docModal.open}
        width={620}
        onCancel={() => setDocModal({ open: false, index: null })}
        onOk={() => void submitIdentityDoc()}
        confirmLoading={saveMutation.isPending}
        okText="保存"
      >
        <Form<ProfileIdentityDoc> form={docForm} layout="vertical">
          <div className="portal-profile-fields">
            <Form.Item name="country" label="国家 / 签发地" rules={[{ required: true, whitespace: true, message: '请输入国家 / 签发地' }]}>
              <Input placeholder="如：中国 (CN) / 新加坡 (SG)" />
            </Form.Item>
            <Form.Item name="docType" label="证件类型" rules={[{ required: true, message: '请选择证件类型' }]}>
              <Select options={[...IDENTITY_DOC_TYPE_OPTIONS]} />
            </Form.Item>
            <Form.Item name="idCardNo" label="身份证 / 国民号">
              <Input className="portal-profile-mono" />
            </Form.Item>
            <Form.Item name="passportNo" label="护照号">
              <Input className="portal-profile-mono" />
            </Form.Item>
            <Form.Item name="driverLicenseNo" label="驾照号及车型">
              <Input className="portal-profile-mono" placeholder="如：3101... (C1)" />
            </Form.Item>
          </div>
          <div className="portal-profile-fields">
            <Form.Item name="validFrom" label="有效期开始日期">
              <Input type="date" />
            </Form.Item>
            <Form.Item name="validUntil" label="有效期截止日期（留空表示长期）">
              <Input type="date" />
            </Form.Item>
          </div>
          <Form.Item name="note" label="备注">
            <Input placeholder="签发机关或补充说明" />
          </Form.Item>
          <Form.Item label="证件扫描件 / 照片附件">
            <Space direction="vertical" size={8} style={{ width: '100%' }}>
              <Upload
                showUploadList={false}
                beforeUpload={(file) => {
                  void handleUploadAttachment(file, 'identity-docs', (att) => setDocAttachments((prev) => [...prev, att]))
                  return Upload.LIST_IGNORE
                }}
              >
                <Button size="small" icon={<UploadOutlined />}>上传证件照片</Button>
              </Upload>
              <div className="portal-profile-att-list">
                {docAttachments.map((att, idx) => (
                  <span key={`${att.name}-${idx}`} className="portal-profile-att-chip">
                    <PaperClipOutlined /> {att.name}
                    <Button
                      type="text"
                      size="small"
                      danger
                      style={{ padding: '0 4px', height: 18 }}
                      onClick={() => setDocAttachments((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      ×
                    </Button>
                  </span>
                ))}
              </div>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      {/* 工作经历弹窗 */}
      <Modal
        title={workModal.index !== null ? '编辑工作经历' : '新增工作经历'}
        open={workModal.open}
        onCancel={() => setWorkModal({ open: false, index: null })}
        onOk={() => void submitWorkExp()}
        confirmLoading={saveMutation.isPending}
        okText="保存"
      >
        <Form<ProfileExperience> form={workForm} layout="vertical">
          <div className="portal-profile-fields">
            <Form.Item name="company" label="公司名称" rules={[{ required: true, whitespace: true, message: '请输入公司名称' }]}>
              <Input />
            </Form.Item>
            <Form.Item name="title" label="职位" rules={[{ required: true, whitespace: true, message: '请输入职位' }]}>
              <Input />
            </Form.Item>
            <Form.Item name="startDate" label="开始年月">
              <Input placeholder="如：2022-03" />
            </Form.Item>
            <Form.Item name="endDate" label="结束年月">
              <Input placeholder="如：2024-06 或 至今" />
            </Form.Item>
          </div>
          <Form.Item name="note" label="备注 / 职责说明">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 教育经历弹窗 */}
      <Modal
        title={eduModal.index !== null ? '编辑教育经历' : '新增教育经历'}
        open={eduModal.open}
        onCancel={() => setEduModal({ open: false, index: null })}
        onOk={() => void submitEduExp()}
        confirmLoading={saveMutation.isPending}
        okText="保存"
      >
        <Form<ProfileExperience> form={eduForm} layout="vertical">
          <div className="portal-profile-fields">
            <Form.Item name="school" label="院校名称" rules={[{ required: true, whitespace: true, message: '请输入院校名称' }]}>
              <Input />
            </Form.Item>
            <Form.Item name="major" label="专业" rules={[{ required: true, whitespace: true, message: '请输入专业' }]}>
              <Input />
            </Form.Item>
            <Form.Item name="degree" label="学历">
              <Select options={DEGREE_OPTIONS} />
            </Form.Item>
            <Form.Item name="startDate" label="开始年月">
              <Input placeholder="如：2015-09" />
            </Form.Item>
            <Form.Item name="endDate" label="结束年月">
              <Input placeholder="如：2019-06" />
            </Form.Item>
          </div>
          <Form.Item name="note" label="备注">
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
