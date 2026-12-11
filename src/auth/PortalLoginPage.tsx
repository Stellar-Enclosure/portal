import { useState } from 'react'
import {
  ApartmentOutlined,
  AppstoreOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Alert, Button, Form, Input, Select, Space } from 'antd'
import { detectDefaultTenantCode, portalAuth } from './portalAuth'
import './portalLogin.css'

const TENANT_OPTIONS = [
  { value: 'control', label: 'control（平台总控租户）' },
  { value: 'test1', label: 'test1（星垣测试企业一）' },
  { value: 'test2', label: 'test2（星垣测试企业二）' },
]

export function PortalLoginPage() {
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const defaultTenant = detectDefaultTenantCode()

  const handleFinish = async (values: { tenantCode: string; username: string; password: string }) => {
    setErrorMsg('')
    setSubmitting(true)
    try {
      await portalAuth.loginWithCredentials({
        tenantCode: values.tenantCode.trim(),
        username: values.username.trim(),
        password: values.password,
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '登录失败，请检查租户、账号与密码')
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
            直连新版天权（Tianquan）统一身份认证与权限治理引擎，一次登录即可按租户开通范围进入天权、天枢、玉衡、瑶光、天机与天璇工作台。
          </p>
          <div className="portal-login-highlights">
            <div className="portal-login-highlight-item">
              <SafetyCertificateOutlined style={{ color: '#38bdf8', fontSize: 18 }} />
              <span>天权统一身份 · RBAC3 角色继承 · 多端在线单端下线</span>
            </div>
            <div className="portal-login-highlight-item">
              <ApartmentOutlined style={{ color: '#818cf8', fontSize: 18 }} />
              <span>多租户隔离 · 开通应用自动联动门户工作台目录</span>
            </div>
            <div className="portal-login-highlight-item">
              <AppstoreOutlined style={{ color: '#34d399', fontSize: 18 }} />
              <span>同域共享会话 · 免重复跳转认证直达各业务控制台</span>
            </div>
          </div>
        </section>

        <section className="portal-login-card" aria-label="星垣统一登录">
          <div className="portal-login-card-header">
            <h2 className="portal-login-card-title">账号登录</h2>
          </div>

          {errorMsg && (
            <Alert type="error" showIcon message={errorMsg} style={{ marginBottom: 16 }} />
          )}

          <Form
            form={form}
            layout="vertical"
            initialValues={{ tenantCode: defaultTenant, username: '', password: '' }}
            onFinish={handleFinish}
            requiredMark={false}
          >
            <Form.Item
              name="tenantCode"
              label="所属租户"
              rules={[{ required: true, message: '请选择所属租户' }]}
            >
              <Select options={TENANT_OPTIONS} size="large" />
            </Form.Item>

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
              />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={submitting}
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

          <div className="portal-login-quick">
            <span>快捷填充测试账号：</span>
            <Space size={6}>
              <Button
                size="small"
                type="link"
                style={{ padding: 0, color: '#7dd3fc' }}
                onClick={() => form.setFieldsValue({ tenantCode: 'control', username: 'stellar-tester' })}
              >
                control 超管
              </Button>
              <span>·</span>
              <Button
                size="small"
                type="link"
                style={{ padding: 0, color: '#a5b4fc' }}
                onClick={() => form.setFieldsValue({ tenantCode: 'test1', username: 'tenant-admin' })}
              >
                test1 管理员
              </Button>
              <span>·</span>
              <Button
                size="small"
                type="link"
                style={{ padding: 0, color: '#6ee7b7' }}
                onClick={() => form.setFieldsValue({ tenantCode: 'test2', username: 'tenant2-admin' })}
              >
                test2 管理员
              </Button>
            </Space>
          </div>
        </section>
      </div>
    </div>
  )
}
