import { useEffect, useState } from 'react'
import {
  ApartmentOutlined,
  AppstoreOutlined,
  GlobalOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Alert, Button, Form, Input, Spin } from 'antd'
import { portalAuth, type ResolvedTenant } from './portalAuth'
import './portalLogin.css'

export function PortalLoginPage() {
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [tenantLoading, setTenantLoading] = useState(true)
  const [resolvedTenant, setResolvedTenant] = useState<ResolvedTenant | null>(null)
  const [tenantError, setTenantError] = useState('')

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : ''

  useEffect(() => {
    const controller = new AbortController()
    portalAuth
      .resolveCurrentTenant(currentHost, controller.signal)
      .then((t) => {
        if (controller.signal.aborted) return
        setTenantError('')
        setResolvedTenant(t)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setResolvedTenant(null)
        setTenantError(err instanceof Error ? err.message : `当前域名 (${currentHost}) 未绑定已启用的租户`)
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setTenantLoading(false)
        }
      })
    return () => controller.abort()
  }, [currentHost])

  const handleFinish = async (values: { username: string; password: string }) => {
    setErrorMsg('')
    setSubmitting(true)
    try {
      await portalAuth.loginWithCredentials({
        tenantCode: resolvedTenant?.code,
        username: values.username.trim(),
        password: values.password,
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '登录失败，请检查账号与密码')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="portal-login-page">
      <div className="portal-login-grid">
        <section className="portal-login-brand">
          <div className="portal-login-badge">
            <SafetyCertificateOutlined />
            <span>STELLAR ENCLOSURE · UNIFIED PORTAL</span>
          </div>
          <h1 className="portal-login-title">星垣 · 企业统一工作台</h1>
          <p className="portal-login-subtitle">
            按企业专属子域名自动识别租户身份，一次登录即可按租户开通范围进入天权、天枢、玉衡、瑶光、天机与天璇工作台。
          </p>
          <div className="portal-login-highlights">
            <div className="portal-login-highlight-item">
              <SafetyCertificateOutlined style={{ color: '#38bdf8', fontSize: 18 }} />
              <span>天权统一身份 · RBAC3 角色继承 · 多端在线单端下线</span>
            </div>
            <div className="portal-login-highlight-item">
              <ApartmentOutlined style={{ color: '#818cf8', fontSize: 18 }} />
              <span>多租户域名隔离 · Cilium Gateway 子域名路由自动下发</span>
            </div>
            <div className="portal-login-highlight-item">
              <AppstoreOutlined style={{ color: '#34d399', fontSize: 18 }} />
              <span>同域共享会话 · 按租户已购应用动态编排工作台目录</span>
            </div>
          </div>
        </section>

        <section className="portal-login-card" aria-label="星垣统一登录">
          <div className="portal-login-card-header">
            <h2 className="portal-login-card-title">账号登录</h2>
          </div>

          <div className="portal-login-tenant-banner">
            {tenantLoading ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Spin size="small" />
                <span>正在根据访问域名识别租户…</span>
              </div>
            ) : resolvedTenant ? (
              <>
                <div className="portal-login-tenant-name">
                  <ApartmentOutlined style={{ color: '#38bdf8' }} />
                  <span>{resolvedTenant.name}</span>
                </div>
                <div className="portal-login-tenant-host">
                  <GlobalOutlined />
                  <span>{resolvedTenant.domain || currentHost}</span>
                </div>
              </>
            ) : (
              <div className="portal-login-tenant-host" style={{ color: '#fca5a5' }}>
                <GlobalOutlined />
                <span>{currentHost || '未知域名'}</span>
              </div>
            )}
          </div>

          {tenantError && (
            <Alert
              type="error"
              showIcon
              message="当前域名未绑定有效租户"
              description={tenantError}
              style={{ marginBottom: 16 }}
            />
          )}

          {errorMsg && (
            <Alert type="error" showIcon message={errorMsg} style={{ marginBottom: 16 }} />
          )}

          <Form
            form={form}
            layout="vertical"
            initialValues={{ username: '', password: '' }}
            onFinish={handleFinish}
            requiredMark={false}
          >
            <Form.Item
              name="username"
              label="账号"
              rules={[{ required: true, message: '请输入登录账号' }]}
            >
              <Input
                size="large"
                prefix={<UserOutlined />}
                placeholder="请输入登录账号"
                autoComplete="username"
                disabled={tenantLoading || !resolvedTenant}
              />
            </Form.Item>

            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password
                size="large"
                prefix={<LockOutlined />}
                placeholder="请输入密码"
                autoComplete="current-password"
                disabled={tenantLoading || !resolvedTenant}
              />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={submitting}
              disabled={tenantLoading || !resolvedTenant}
              style={{
                height: 44,
                marginTop: 6,
                fontWeight: 600,
                background: 'linear-gradient(90deg, #2563eb 0%, #4f46e5 100%)',
                border: 'none',
              }}
            >
              登录星垣工作台
            </Button>
          </Form>
        </section>
      </div>
    </div>
  )
}
