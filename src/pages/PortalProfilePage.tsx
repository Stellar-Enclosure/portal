import { CameraOutlined, UserOutlined } from '@ant-design/icons'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, Avatar, Button, Card, Descriptions, Form, Input, Select, Skeleton, Space, Typography, Upload, message } from 'antd'
import { useEffect, useState } from 'react'
import { ApiError } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { portalAuth, usePortalSession } from '../auth/portalAuth'
import { profileQueryKey, usePortalProfile, type PortalProfile, type ProfileGender, type UpdatePortalProfile } from '../auth/portalProfile'
import { isPortalAvatarAddress, portalAvatarPath } from '../auth/portalAvatarPath'
import { formatLocalDateTime } from '../utils/dateTime'

interface ProfileForm {
  displayName: string
  mobile: string
  email: string
  avatarUrl: string
  gender: ProfileGender
}

const profileValues = (value: PortalProfile): ProfileForm => ({
  displayName: value.displayName, mobile: value.mobile ?? '', email: value.email ?? '',
  avatarUrl: value.avatarUrl ?? '', gender: value.gender ?? 'UNDISCLOSED',
})

export function ProfileAvatar({ url, size = 28 }: { readonly url?: string | null; readonly size?: number }) {
  const [loaded, setLoaded] = useState<{ url: string; src: string }>()
  const privateAvatar = Boolean(url && portalAvatarPath(url, window.location.origin))
  const protectedAddress = Boolean(url && isPortalAvatarAddress(url, window.location.origin))
  useEffect(() => {
    if (!url || !privateAvatar) return
    const controller = new AbortController()
    let objectUrl: string | undefined
    void portalAuth.loadAvatar(url, controller.signal).then(blob => {
      if (controller.signal.aborted) return
      objectUrl = URL.createObjectURL(blob)
      setLoaded({ url, src: objectUrl })
    }).catch(() => { /* An unavailable image uses the account icon. */ })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, privateAvatar])
  const src = privateAvatar ? loaded && loaded.url === url ? loaded.src : undefined
    : protectedAddress ? undefined : url || undefined
  return <Avatar size={size} src={src} icon={<UserOutlined />} />
}

export function PortalProfilePage() {
  const session = usePortalSession()
  const profile = usePortalProfile()
  const queryClient = useQueryClient()
  const [form] = Form.useForm<ProfileForm>()
  const [messageApi, messageHolder] = message.useMessage()
  const [uploading, setUploading] = useState(false)
  const avatarUrl = Form.useWatch('avatarUrl', form)
  const data = profile.data

  const save = useMutation({
    mutationFn: (value: UpdatePortalProfile) => portalAuth.updateProfile(value),
    onSuccess: updated => {
      queryClient.setQueryData(profileQueryKey(session.sessionKey), updated)
      form.setFieldsValue(profileValues(updated))
      void messageApi.success('资料保存成功')
    },
    onError: error => {
      void messageApi.error(error instanceof ApiError && error.status === 409
        ? '资料已被更新，请刷新后重新修改'
        : error instanceof Error ? error.message : '保存失败，请重试')
    },
  })

  useEffect(() => {
    if (data) form.setFieldsValue(profileValues(data))
  }, [data, form])

  const upload = async (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/gif'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      void messageApi.error('请选择 2 MB 以内的 PNG、JPEG 或 GIF 图片')
      return
    }
    setUploading(true)
    try {
      const result = await portalAuth.uploadAvatar(file)
      form.setFieldValue('avatarUrl', result.url)
      void messageApi.success('头像已上传，保存资料后生效')
    } catch (error) {
      void messageApi.error(error instanceof Error ? error.message : '头像上传失败，请重试')
    } finally {
      setUploading(false)
    }
  }

  if (profile.isPending) return <Skeleton active />
  if (!data || profile.isError) return <Alert type="error" showIcon title="个人资料加载失败"
    action={<Button onClick={() => void profile.refetch()}>重试</Button>} />

  return <div className="portal-profile-page">
    {messageHolder}
    <div className="portal-profile-heading">
      <Typography.Title level={3}>个人资料</Typography.Title>
      <Space>
        <Button disabled={save.isPending || uploading} onClick={() => form.setFieldsValue(profileValues(data))}>重置</Button>
        <Button type="primary" loading={save.isPending} disabled={uploading} onClick={() => form.submit()}>保存资料</Button>
      </Space>
    </div>
    <div className="portal-profile-columns">
      <Card className="portal-profile-summary">
        <Space orientation="vertical" align="center" size={16} style={{ width: '100%' }}>
          <ProfileAvatar url={avatarUrl ?? data.avatarUrl} size={96} />
          <div style={{ textAlign: 'center' }}>
            <Typography.Title level={4} style={{ margin: '0 0 4px' }}>{data.displayName}</Typography.Title>
            <Typography.Text type="secondary">{data.username}</Typography.Text>
          </div>
          <Upload accept="image/png,image/jpeg,image/gif" showUploadList={false}
            beforeUpload={file => { void upload(file); return Upload.LIST_IGNORE }} disabled={uploading || save.isPending}>
            <Button icon={<CameraOutlined />} loading={uploading}>更换头像</Button>
          </Upload>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>PNG、JPEG 或 GIF，最大 2 MB</Typography.Text>
          {avatarUrl && <Button type="link" disabled={uploading || save.isPending} onClick={() => form.setFieldValue('avatarUrl', '')}>移除头像</Button>}
        </Space>
      </Card>
      <div className="portal-profile-details">
        <Card title="基本信息">
          <Form<ProfileForm> form={form} layout="vertical" initialValues={profileValues(data)}
            onFinish={value => save.mutate({ ...value, displayName: value.displayName.trim(),
              mobile: value.mobile.trim(), email: value.email.trim(), expectedVersion: data.version })}>
            <Form.Item name="avatarUrl" hidden><Input /></Form.Item>
            <div className="portal-profile-fields">
              <Form.Item name="displayName" label="显示名称" rules={[{ required: true, whitespace: true, message: '请输入显示名称' }, { max: 200 }]}>
                <Input maxLength={200} autoComplete="nickname" />
              </Form.Item>
              <Form.Item name="gender" label="性别">
                <Select options={[{ value: 'UNDISCLOSED', label: '保密' }, { value: 'FEMALE', label: '女' }, { value: 'MALE', label: '男' }]} />
              </Form.Item>
              <Form.Item name="mobile" label="手机号"><Input type="tel" autoComplete="tel" maxLength={32} placeholder="例如 +8613800000000" /></Form.Item>
              <Form.Item name="email" label="邮箱" rules={[{ type: 'email', transform: (value?: string) => value?.trim(), message: '请输入有效邮箱' }]}>
                <Input autoComplete="email" maxLength={254} />
              </Form.Item>
            </div>
          </Form>
        </Card>
        <Card title="账号信息">
          <Descriptions column={1} items={[
            { key: 'username', label: '登录账号', children: data.username },
            { key: 'subject', label: '主体标识', children: data.subject },
            { key: 'tenant', label: '当前租户', children: data.tenantId },
            { key: 'login', label: '最近登录时间', children: data.lastLoginAt ? formatLocalDateTime(data.lastLoginAt) : '—' },
          ]} />
        </Card>
      </div>
    </div>
  </div>
}
