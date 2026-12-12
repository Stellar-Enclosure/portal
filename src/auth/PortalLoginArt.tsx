import { memo, useEffect, useRef } from 'react'

type LoginIconName = 'logo' | 'globe' | 'help' | 'user' | 'lock' | 'show' | 'hide' | 'shield' | 'arrow' | 'chevron' | 'close' | 'pause' | 'play' | 'spark' | 'orbit'

export function LoginIcon({ name, className = 'glyph' }: { name: LoginIconName; className?: string }) {
  return <svg aria-hidden="true" className={className}><use href={`#portal-login-${name}`} /></svg>
}

function drawStars(sky: HTMLCanvasElement) {
  const w = sky.clientWidth, h = sky.clientHeight
  if (!w || !h) return
  const ctx = sky.getContext('2d')
  if (!ctx) return
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.round(w * ratio), height = Math.round(h * ratio)
  if (sky.width === width && sky.height === height) return
  sky.width = width
  sky.height = height
  ctx.scale(ratio, ratio)
  let seed = 3989
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const colors = ['#d1ebff', '#c8dbff', '#fff7e7', '#f8fcff']
  const count = Math.min(2900, w * h / 790)
  for (let i = 0; i < count; i++) {
    const x = random() * w, y = random() * h * .748
    const intensity = Math.pow(random(), 4)
    const radius = .28 + intensity * .88
    const fade = Math.min(1, (.745 - y / h) * 11)
    ctx.globalAlpha = (.16 + random() * .63) * Math.max(0, fade)
    ctx.fillStyle = colors[Math.floor(random() * colors.length)]
    if (intensity > .86) {
      ctx.shadowBlur = radius * 5 * ratio
      ctx.shadowColor = '#b8dcff'
    }
    ctx.beginPath()
    ctx.arc(x,y,radius,0,2*Math.PI)
    ctx.fill()
    if (intensity > .968) {
      const s = radius * (2.2 + random() * 2.3)
      ctx.globalAlpha *= .7
      ctx.beginPath()
      ctx.moveTo(x,y-s); ctx.lineTo(x+.67,y-.53)
      ctx.lineTo(x+s,y); ctx.lineTo(x+.58,y+.56)
      ctx.lineTo(x,y+s); ctx.lineTo(x-.58,y+.56)
      ctx.lineTo(x-s,y); ctx.lineTo(x-.65,y-.57)
      ctx.fill()
    }
    ctx.shadowBlur = 0
  }
}

// 背景只在尺寸变化时重绘。星芒与流星使用 CSS 动画。
export const LoginBackdrop = memo(function LoginBackdrop() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const sky = canvas.current
    if (!sky) return
    const paint = () => drawStars(sky)
    paint()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', paint)
      return () => window.removeEventListener('resize', paint)
    }
    const observer = new ResizeObserver(paint)
    observer.observe(sky)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <svg className="sprite" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <symbol id="portal-login-logo" viewBox="0 0 48 48" fill="none">
            <g stroke="currentColor">
              <g strokeWidth="1.25">
                <path id="portal-login-quadrant" d="M27.1 3.7A20.7 20.7 0 0 1 36.6 8M40 11.4a20.7 20.7 0 0 1 4.3 9.5M17.1 16 9.4 8.3 8.3 9.4l7.7 7.7z" />
                <use href="#portal-login-quadrant" transform="rotate(90 24 24)"/><use href="#portal-login-quadrant" transform="rotate(180 24 24)"/><use href="#portal-login-quadrant" transform="rotate(270 24 24)"/>
              </g><g strokeWidth="1.7"><circle cx="24" cy="3.35" r="1.7"/><circle cx="44.65" cy="24" r="1.7"/><circle cx="24" cy="44.65" r="1.7"/><circle cx="3.35" cy="24" r="1.7"/></g>
              <path d="M17.6 15.9a10.4 10.4 0 0 1 12.8 0M32.1 17.6a10.4 10.4 0 0 1 0 12.8M30.4 32.1a10.4 10.4 0 0 1-12.8 0M15.9 30.4a10.4 10.4 0 0 1 0-12.8"/>
            </g>
            <path fill="currentColor" d="M24 15.8Q25.2 22.8 32.2 24 25.2 25.2 24 32.2 22.8 25.2 15.8 24 22.8 22.8 24 15.8Z"/>
          </symbol>
          <symbol id="portal-login-globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M2.5 12h19"/></symbol>
          <symbol id="portal-login-help" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M9.15 9a2.93 2.93 0 0 1 5.75.78c0 2.14-2.9 2.28-2.9 4.1M12 16.9v.1"/></symbol>
          <symbol id="portal-login-user" viewBox="0 0 24 24"><circle cx="12" cy="7.3" r="4"/><path d="M4.2 20.5v-1.2C4.2 16 7.5 14 12 14s7.8 2 7.8 5.3v1.2"/></symbol>
          <symbol id="portal-login-lock" viewBox="0 0 24 24"><rect x="4.5" y="10" width="15" height="11" rx="2.7"/><path d="M7.4 10V7.5a4.6 4.6 0 1 1 9.2 0V10M12 14.5v2.2"/></symbol>
          <symbol id="portal-login-show" viewBox="0 0 24 24"><path d="M2 12s3.6-6.4 10-6.4S22 12 22 12s-3.6 6.4-10 6.4S2 12 2 12Z"/><circle cx="12" cy="12" r="2.9"/></symbol>
          <symbol id="portal-login-hide" viewBox="0 0 24 24"><path d="M3 3l18 18M9.4 5.9c.84-.2 1.7-.3 2.6-.3 6.4 0 10 6.4 10 6.4a18 18 0 0 1-2.7 3.3m-3.2 2.25a10.8 10.8 0 0 1-4.1.85C5.6 18.4 2 12 2 12a17.6 17.6 0 0 1 4.1-4.45m3.8 2.4a2.9 2.9 0 0 0 4.1 4.1"/></symbol>
          <symbol id="portal-login-shield" viewBox="0 0 24 24"><path d="M12 2.5c2.9 2 5.5 3 8.1 3.4v5c0 5.2-3.2 8.4-8.1 10.7-4.9-2.3-8.1-5.5-8.1-10.7v-5C6.5 5.5 9.1 4.5 12 2.5Z"/><path d="m8.6 11.9 2.3 2.3 4.7-4.8"/></symbol>
          <symbol id="portal-login-arrow" viewBox="0 0 24 24"><path d="M3.5 12h17m-6.75-6.75L20.5 12l-6.75 6.75"/></symbol>
          <symbol id="portal-login-chevron" viewBox="0 0 24 24"><path d="m9.5 5.5 6.5 6.5-6.5 6.5"/></symbol>
          <symbol id="portal-login-close" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></symbol>
          <symbol id="portal-login-pause" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.6"/><path d="M9.6 8.4v7.2m4.8-7.2v7.2"/></symbol>
          <symbol id="portal-login-play" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.6"/><path d="m10 8.2 5.8 3.8-5.8 3.8z" fill="currentColor" strokeWidth="1.2"/></symbol>
          <symbol id="portal-login-spark" viewBox="-50 -50 100 100">
            <path d="M0-50Q1.4-2 6-1L50 0Q3 1 2 3L0 50Q-1 2-4 1L-50 0Q-2-1-1-5Z" fill="currentColor"/>
            <path d="m-13-13 26 26m0-26-26 26" stroke="currentColor" strokeWidth="1" opacity=".64"/>
          </symbol>
          <symbol id="portal-login-orbit" viewBox="0 0 64 64" fill="none" stroke="currentColor">
            <circle cx="32" cy="32" r="25" strokeOpacity=".57" strokeWidth=".85"/>
            <circle cx="32" cy="32" r="19.5" strokeOpacity=".47" strokeWidth=".85" strokeDasharray="1 3.4"/>
            <path d="M32 3v7m29 22h-7M32 61v-7M3 32h7" strokeWidth="1.2"/>
          </symbol>
        </defs>
      </svg>
      <div className="scene" aria-hidden="true">
        <div className="sky">
          <canvas ref={canvas} className="stardust" width={0} height={0} />
          <i className="meteor meteor-a"></i><i className="meteor meteor-b"></i>
          <svg className="summit" viewBox="0 0 220 160">
            <defs>
              <radialGradient id="portal-login-window-light"><stop stopColor="#ffe2a5" stopOpacity=".84"/><stop offset=".37" stopColor="#ffa24a" stopOpacity=".32"/><stop offset="1" stopColor="#ff9b38" stopOpacity="0"/></radialGradient>
              <linearGradient id="portal-login-lantern" x2="0" y2="1"><stop stopColor="#b45c2d"/><stop offset=".7" stopColor="#ffcc7c"/><stop offset="1" stopColor="#ffebbe"/></linearGradient>
              <path id="portal-login-pine" d="M0 0l-1.3-22-6 2 2-3-8 1 5-4h-3l6-4-4 1 5-5-4 .5 5-4-4 1 4-4-2-1 4-4-2 1 3-10 1 6 3 4-2 .4 4 5-2-.2 5 5-5-1 7 6-4-.4 4 3-4-.3 7 6-6-2 2 3-8-2L1.4 0Z"/>
            </defs>
            <g fill="#05132b">
              <path d="M0 172l9-8 6-3 7 1 5-6 4 1 13-9 6-1 7-2 4 1 8-3 8 .5 7-4 10-1 19 .4 10 1 8-2 10 5 3 4 4 1 3 6 4 1 1 8-4 5 2 9-19-1-16 4-10-5-21 3-16-7-14 4-32-2Z"/>
              <use href="#portal-login-pine" transform="translate(51 150) scale(.69 .81)"/><use href="#portal-login-pine" transform="translate(34 155) scale(.49 .58)"/>
              <use href="#portal-login-pine" transform="translate(64 149) scale(.36 .46)"/><use href="#portal-login-pine" transform="translate(140 148) scale(.36 .42)"/><use href="#portal-login-pine" transform="translate(149 153) scale(.35 .29)"/>
              <g transform="translate(4 0)">
                <path d="M82 142v-3h4v-3h2v-18h39v18h3v3h3v4z"/>
                <path fill="url(#portal-login-lantern)" d="M91 122h32v11H91zM97 102h20v10H97z"/>
                <path d="M85 114h44l-4 4H89zm7-14h30v3H92z"/>
                <path d="M94 104h26v12H94zm3 0v8h20v-8z" fillRule="evenodd"/>
                <path d="M107 70l1.2 12Q117 96 132 94l3-3-2 5-5 3-5 1-3 4H94l-3-4-7-2-4-4-1-3 4 3Q99 96 105.8 82Z"/>
                <path d="M96 109q-8 6-23 4l-4-5 2 6 5 3 8 2 5 4h36l4-4 9-2 5-3 2-6-4 5q-13 2-23-4Z"/>
                <path stroke="#09172b" strokeWidth="2.5" d="M98 121v15m9-15v15m9-15v15m-14-33v10m10-10v10"/>
                <path fill="none" stroke="#301e20" strokeWidth=".9" d="M90 127h34m-29-19h23"/>
                <path fill="none" stroke="#07162d" strokeWidth="1.7" d="M80 132v7m53-7v7m-53-5h53"/>
                <path fill="none" stroke="#7290bd" strokeWidth=".9" d="M107 82q13 15 25 12m-21-8 9 10m-2 13q12 6 23 4m-26-2 8 5"/>
                <circle cx="107" cy="80" r="1.8"/>
                <ellipse cx="107" cy="128" rx="32" ry="17" fill="url(#portal-login-window-light)" opacity=".57"/>
                <ellipse cx="107" cy="108" rx="21" ry="11" fill="url(#portal-login-window-light)" opacity=".43"/>
                <path d="M82 118v5m49-5v5" stroke="#0e1424"/>
                <g fill="#ffcb7b"><circle cx="82" cy="124" r="1.3"/><circle cx="131" cy="124" r="1.3"/></g>
              </g>
            </g>
          </svg>
        </div>
      </div>
    </>
  )
})
