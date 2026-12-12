import { useEffect, useState, type MouseEvent } from 'react'
import { GlobalOutlined, LockOutlined, UserOutlined } from '@ant-design/icons'
import { Alert, Button, Form, Input } from 'antd'
import { usePortalLocale } from '../i18n/portalMessages'
import { AuroraBackground } from './AuroraBackground'
import { portalAuth, type ResolvedTenant } from './portalAuth'
import './portalLogin.css'

export function PortalLoginPage() {
  const [form] = Form.useForm()
  const { isEn, setLocale } = usePortalLocale()
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [tenantReady, setTenantReady] = useState(false)
  const [resolvedTenant, setResolvedTenant] = useState<ResolvedTenant | null>(null)
  const [tenantError, setTenantError] = useState('')
  const [spot, setSpot] = useState({ x: 50, y: 0, active: false })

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
        if (currentHost === 'localhost' || currentHost === '127.0.0.1') {
          setResolvedTenant({ id: 1, code: 'control', name: 'control', subdomain: 'control', domain: currentHost, status: 'ACTIVE' })
          return
        }
        setResolvedTenant(null)
        setTenantError(err instanceof Error ? err.message : 'Domain is not bound to an active tenant')
      })
      .finally(() => {
        if (!controller.signal.aborted) setTenantReady(true)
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
      setErrorMsg(err instanceof Error ? err.message : isEn ? 'Invalid credentials' : '账号或密码错误')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCardMouseMove = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    setSpot({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      active: true,
    })
  }

  return (
    <div className="portal-login-page">
      <AuroraBackground />
      <div className="rb-grid-overlay" aria-hidden="true" />

      <div className="portal-login-topbar">
        <button
          type="button"
          className="rb-lang-pill"
          onClick={() => void setLocale(isEn ? 'zh-CN' : 'en-US')}
          aria-label={isEn ? 'Switch to Chinese' : '切换到英文'}
        >
          <GlobalOutlined />
          <span>{isEn ? '简体中文' : 'English'}</span>
        </button>
      </div>

      <section
        className="portal-login-card"
        aria-label={isEn ? 'Sign In' : '登录'}
        onMouseMove={handleCardMouseMove}
        onMouseLeave={() => setSpot((s) => ({ ...s, active: false }))}
        style={
          {
            '--spot-x': `${spot.x}%`,
            '--spot-y': `${spot.y}%`,
            '--spot-opacity': spot.active ? 1 : 0,
          } as React.CSSProperties
        }
      >
        <div className="portal-login-brand-center">
          <div className="portal-login-logo-wrap">
            <img
              src={`${import.meta.env.BASE_URL}favicon.png`}
              alt="Stellar Enclosure"
              width={36}
              height={36}
              className="portal-login-logo"
            />
          </div>
          <h1 className="portal-login-card-title">
            {isEn ? 'Stellar Enclosure' : '星垣工作台'}
          </h1>
        </div>

        {tenantReady && tenantError && (
          <Alert
            type="error"
            showIcon
            message={tenantError}
            style={{ marginBottom: 16 }}
          />
        )}

        {errorMsg && (
          <Alert
            type="error"
            showIcon
            message={errorMsg}
            style={{ marginBottom: 16 }}
          />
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
            label={isEn ? 'Username' : '账号'}
            rules={[{ required: true, message: isEn ? 'Please enter your username' : '请输入账号' }]}
          >
            <Input
              size="large"
              prefix={<UserOutlined />}
              placeholder={isEn ? 'Username' : '请输入账号'}
              autoComplete="username"
              disabled={tenantReady && !resolvedTenant}
            />
          </Form.Item>

          <Form.Item
            name="password"
            label={isEn ? 'Password' : '密码'}
            rules={[{ required: true, message: isEn ? 'Please enter your password' : '请输入密码' }]}
          >
            <Input.Password
              size="large"
              prefix={<LockOutlined />}
              placeholder={isEn ? 'Password' : '请输入密码'}
              autoComplete="current-password"
              disabled={tenantReady && !resolvedTenant}
            />
          </Form.Item>

          <Button
            type="primary"
            htmlType="submit"
            size="large"
            block
            loading={submitting}
            disabled={tenantReady && !resolvedTenant}
            className="rb-login-submit"
          >
            {isEn ? 'Sign In' : '登录'}
          </Button>
        </Form>
      </section>
    </div>
  )
}
