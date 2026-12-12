import { useEffect, useRef, useState, type FormEvent } from 'react'
import { usePortalLocale } from '../i18n/portalMessages'
import { portalAuth, type ResolvedTenant } from './portalAuth'
import { LoginBackdrop, LoginIcon } from './PortalLoginArt'
import { PortalLoginSky } from './PortalLoginSky'
import './portalLogin.css'

// 浏览器按站点隔离存储，同一站点下再按租户隔离。此项不参与登录请求。
function readUsername(key: string) {
  try {
    return window.localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function rememberUsername(key: string, username: string) {
  try {
    if (username) window.localStorage.setItem(key, username)
    else window.localStorage.removeItem(key)
  } catch {
    // 禁用站点存储时仍然允许登录。
  }
}

interface LoginFormProps {
  isEn: boolean
  tenantCode?: string
  tenantError: string
  onForgot: () => void
}

function LoginForm({ isEn, tenantCode, tenantError, onForgot }: LoginFormProps) {
  const key = `stellar.portal.login.username.${tenantCode ?? ''}`
  const [saved] = useState(() => tenantCode ? readUsername(key) : '')
  const [remember, setRemember] = useState(Boolean(saved))
  const [submitting, setSubmitting] = useState(false)
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [missingUsername, setMissingUsername] = useState(false)
  const [missingPassword, setMissingPassword] = useState(false)
  const account = useRef<HTMLInputElement>(null)
  const password = useRef<HTMLInputElement>(null)
  const resolving = !tenantCode && !tenantError
  const disabled = submitting || !tenantCode

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled || !account.current || !password.current) return
    const username = account.current.value.trim()
    const secret = password.current.value
    setError('')
    setMissingUsername(!username)
    setMissingPassword(!secret)
    if (!username || !secret) {
      const firstMissing = !username ? account.current : password.current
      firstMissing.focus()
      return
    }
    setVisible(false)
    setSubmitting(true)
    try {
      await portalAuth.loginWithCredentials({ tenantCode, username, password: secret })
      if (remember) rememberUsername(key, username)
    } catch (err) {
      setError(err instanceof Error ? err.message : isEn ? 'Invalid credentials' : '账号或密码错误')
    } finally {
      setSubmitting(false)
    }
  }

  const usernamePrompt = isEn ? 'Enter your username' : '请输入账号'
  const passwordPrompt = isEn ? 'Enter your password' : '请输入密码'
  const toggleLabel = visible ? (isEn ? 'Hide password' : '隐藏密码') : (isEn ? 'Show password' : '显示密码')
  return (
    <form noValidate onSubmit={handleSubmit} method="post">
      {(tenantError || error) && <p className="login-alert" role="alert">{tenantError || error}</p>}
      <div className="field">
        <label htmlFor="username">{isEn ? 'Username' : '账号'}</label>
        <div className="control">
          <LoginIcon name="user" />
          <input
            id="username" name="username" ref={account} type="text" defaultValue={saved}
            autoComplete="username" autoCapitalize="none" spellCheck={false}
            placeholder={usernamePrompt} required disabled={disabled}
            aria-invalid={missingUsername} aria-describedby={missingUsername ? 'username-error' : undefined}
            onChange={e => { if (e.target.value.trim()) setMissingUsername(false) }}
          />
        </div>
        {missingUsername && <p className="error" id="username-error" role="alert">{usernamePrompt}</p>}
      </div>
      <div className="field">
        <label htmlFor="password">{isEn ? 'Password' : '密码'}</label>
        <div className="control">
          <LoginIcon name="lock" />
          <input
            id="password" name="password" ref={password} type={visible ? 'text' : 'password'}
            autoComplete="current-password" placeholder={passwordPrompt} required disabled={disabled}
            aria-invalid={missingPassword} aria-describedby={missingPassword ? 'password-error' : undefined}
            onChange={e => { if (e.target.value) setMissingPassword(false) }}
          />
          <button
            className="inline eye" type="button" aria-label={toggleLabel} aria-controls="password"
            onClick={() => setVisible(!visible)} disabled={disabled}
          >
            <LoginIcon name={visible ? 'show' : 'hide'} />
          </button>
        </div>
        {missingPassword && <p className="error" id="password-error" role="alert">{passwordPrompt}</p>}
      </div>
      <div className="options">
        <label className="remember inline">
          <input
            type="checkbox" checked={remember} disabled={disabled}
            onChange={event => {
              setRemember(event.target.checked)
              if (!event.target.checked) rememberUsername(key, '')
            }}
          />
          {isEn ? 'Remember username' : '记住账号'}
        </label>
        <button className="text-link" type="button" onClick={onForgot}>{isEn ? 'Forgot password?' : '忘记密码？'}</button>
      </div>
      <button className="primary inline rb-login-submit" type="submit" disabled={disabled} aria-busy={submitting || resolving}>
        <span>{submitting ? (isEn ? 'Signing in…' : '正在登录') : (isEn ? 'Sign In' : '登录')}</span>
        <LoginIcon name="arrow" />
      </button>
    </form>
  )
}

export function PortalLoginPage() {
  const { isEn, setLocale } = usePortalLocale()
  const [tenant, setTenant] = useState<ResolvedTenant | null>(null)
  const [tenantError, setTenantError] = useState('')
  const [paused, setPaused] = useState(() => Boolean(
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  ))
  const [passwordHelp, setPasswordHelp] = useState(false)
  const help = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    const host = window.location.hostname
    portalAuth.resolveCurrentTenant(host, controller.signal)
      .then(resolved => {
        if (controller.signal.aborted) return
        if (!resolved?.code) throw new Error('Domain is not bound to an active tenant')
        setTenant(resolved)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        if (host === 'localhost' || host === '127.0.0.1') {
          setTenant({ id: 1, code: 'control', name: 'control', subdomain: 'control', domain: host, status: 'ACTIVE' })
          return
        }
        setTenantError(err instanceof Error ? err.message : 'Domain is not bound to an active tenant')
      })
    return () => controller.abort()
  }, [])

  function showHelp(forgot: boolean) {
    setPasswordHelp(forgot)
    help.current?.showModal()
  }

  const helpLabel = isEn ? 'Sign-in help' : '登录帮助'
  return (
    <div className={paused ? 'portal-login-page paused' : 'portal-login-page'} lang={isEn ? 'en' : 'zh-CN'}>
      <LoginBackdrop />
      <header className="topbar">
        <div className="wordmark">
          <LoginIcon name="logo" className="mark" />
          <span className="zh-name" lang="zh-CN">星垣<span className="long-name">企业数字平台</span></span>
          <span className="en-name" lang="en">Xingyuan<span className="long-name"> Enterprise Digital Platform</span></span>
        </div>
        <div className="head-actions">
          <label className="language subtle inline">
            <LoginIcon name="globe" />
            {isEn ? 'English' : '简体中文'}
            <LoginIcon name="chevron" className="glyph down" />
            <select
              aria-label={isEn ? 'Language' : '切换语言'} value={isEn ? 'en-US' : 'zh-CN'}
              onChange={e => void setLocale(e.target.value === 'en-US' ? 'en-US' : 'zh-CN')}
            >
              <option value="zh-CN" lang="zh-CN">简体中文</option>
              <option value="en-US" lang="en">English</option>
            </select>
          </label>
          <button type="button" className="subtle inline" onClick={() => showHelp(false)} aria-label={helpLabel}>
            <LoginIcon name="help" /><span>{helpLabel}</span>
          </button>
        </div>
      </header>

      <main className="stage">
        <PortalLoginSky isEn={isEn} />
        <section className="portal-login-card panel" aria-label={isEn ? 'Sign in to Xingyuan' : '星垣工作台登录'}>
          <h1>{isEn ? 'Welcome back' : '欢迎回来'}</h1>
          <p className="intro">{isEn ? 'Sign in with your organization account.' : '使用组织账号登录星垣工作台'}</p>
          <LoginForm
            key={tenant?.code} isEn={isEn} tenantCode={tenant?.code} tenantError={tenantError}
            onForgot={() => showHelp(true)}
          />
          <div className="provider">
            <LoginIcon name="shield" />{isEn ? 'Tianquan · Unified Identity' : '天权 · 统一身份认证'}
          </div>
        </section>
      </main>
      <footer className="footer">
        <span lang="en">© {new Date().getFullYear()} Stellar Enclosure</span>
        <button className="subtle inline motion" type="button" onClick={() => setPaused(!paused)}>
          <LoginIcon name={paused ? 'play' : 'pause'} />
          {paused ? (isEn ? 'Play motion' : '开启动效') : (isEn ? 'Pause motion' : '暂停动效')}
        </button>
      </footer>

      <dialog ref={help} aria-labelledby="login-help-title">
        <button className="close inline" type="button" aria-label={isEn ? 'Close' : '关闭'} onClick={() => help.current?.close()}>
          <LoginIcon name="close" />
        </button>
        <h2 id="login-help-title">{passwordHelp ? (isEn ? 'Forgot password?' : '忘记密码？') : helpLabel}</h2>
        <dl>
          {!passwordHelp && <>
            <dt>{isEn ? 'Which account should I use?' : '应该使用哪个账号？'}</dt>
            <dd>{isEn ? 'Use the account assigned by your organization.' : '请使用组织分配的星垣账号。如未开通，请联系组织管理员。'}</dd>
            <dt>{isEn ? 'What does “Remember username” save?' : '“记住账号”会保存什么？'}</dt>
            <dd>{isEn ? 'Only your username is saved in this browser. Uncheck it to remove the name.' : '仅在当前浏览器保存账号，取消勾选即可清除。不会保存密码。'}</dd>
          </>}
          <dt>{isEn ? 'How do I reset my password?' : '如何重置密码？'}</dt>
          <dd>{isEn ? 'Contact your organization administrator to verify your identity and reset your password.' : '请联系组织管理员核实身份并重置密码，无需提供原密码。'}</dd>
        </dl>
      </dialog>
    </div>
  )
}
