import { memo, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { LoginIcon } from './PortalLoginArt'

/*
 * 四个视图各自取景。星点的坐标为赤经、赤纬（度），页面朝向和金色强调是界面设计。
 * 北斗采用 BSC5 的 J2000 坐标。星官名称、垣墙成员及宿序参考以下资料。
 * https://atlas.starparty.ca/asterisms/big-dipper
 * https://hk.space.museum/sc/web/spm/resources/teachers-corner/constellations-and-myths/glossary-of-chinese-star-regions-asterisms-and-star-names.html
 * https://sprite.phys.ncku.edu.tw/astrolab/e_book/astron_chinese/captions/chinese_stars.html
 * https://cialloshushu.com/hunyi/xingbiao.html
 */
const domains = [
  { id: 'ziwei', name: ['紫微技术域', 'Ziwei Technology Domain'], title: ['北斗七星', 'Big Dipper'], hint: ['平台工程与技术服务', 'Platform engineering'] },
  { id: 'taiwei', name: ['太微治理域', 'Taiwei Enterprise Governance Domain'], title: ['太微垣', 'Supreme Palace'], hint: ['组织、财务与内部治理', 'People, finance & governance'] },
  { id: 'tianshi', name: ['天市经营域', 'Tianshi Business Operations Domain'], title: ['天市垣', 'Heavenly Market'], hint: ['客户、交易与供应链', 'Customers, trade & supply chains'] },
  { id: 'sixiang', name: ['四象产业域', 'Sixiang Industrial Operations Domain'], title: ['四象二十八宿', '28 Lunar Mansions'], hint: ['产品研发与生产运营', 'Product development & production'] }
] as const

const dipper = [
  { name: ['天枢', 'Tianshu'], star: 'Dubhe',   eq: [165.9321, 61.7508], role: ['服务治理与配置', 'Service configuration'], upper: true },
  { name: ['天璇', 'Tianxuan'], star: 'Merak',  eq: [165.4604, 56.3825], role: ['运维与可观测性', 'Operations & observability'] },
  { name: ['天玑', 'Tianji'], star: 'Phecda',   eq: [178.4575, 53.6947], role: ['业务流程与智能编排', 'Workflow orchestration'] },
  { name: ['天权', 'Tianquan'], star: 'Megrez', eq: [183.8567, 57.0325], role: ['身份与访问管理', 'Identity & access'], upper: true },
  { name: ['玉衡', 'Yuheng'], star: 'Alioth',   eq: [193.5071, 55.9597], role: ['AI 与业务融合网关', 'Business & AI gateway'] },
  { name: ['开阳', 'Kaiyang'], star: 'Mizar',   eq: [200.9812, 54.9253], role: ['研发效能与持续交付', 'Developer productivity'], upper: true },
  { name: ['瑶光', 'Yaoguang'], star: 'Alkaid', eq: [206.8850, 49.3133], role: ['数据治理与决策智能', 'Data & decision intelligence'] }
] as const

// 每垣的两列星独立连线，保留垣门。数组按星表次序排列。
const enclosures = {
  taiwei: {
    center: [183, 10, 5],
    left: [[184.975, -.667], [190.425, -1.45], [193.90, 3.4], [195.55, 10.967], [197.50, 17.533]],
    right: [[177.675, 1.767], [170.275, 6.033], [170.975, 10.533], [168.55, 15.433], [168.525, 20.517]],
    leftNames: ['左执法', '东上相', '东次相', '东次将', '东上将'],
    rightNames: ['右执法', '西上将', '西次将', '西次相', '西上相'],
    focus: ['五帝座一', 'Denebola'],
    interior: [[177.275, 14.567], [177.3, 16.25], [176.3, 14.267], [178.925, 15.65], [177.725, 12.283]]
  },
  tianshi: {
    center: [260, 7, 2],
    left: [[258.75, 24.833], [262.675, 26.117], [266.625, 27.717], [271.875, 28.767], [283.075, 21.433],
       [286.35, 13.867], [284.05, 4.20], [275.325, -2.90], [269.75, -9.767], [264.4, -15.4], [257.6, -15.717]],
    right: [[247.55, 21.483], [245.475, 19.15], [242.025, 17.05], [239.125, 15.667], [236.55, 15.417],
      [233.7, 10.533], [236.075, 6.433], [237.7, 4.483], [243.575, -3.70], [244.575, -4.70], [249.3, -10.567]],
    leftNames: ['魏', '赵', '九河', '中山', '齐', '吴越', '徐', '东海', '燕', '南海', '宋'],
    rightNames: ['河中', '河间', '晋', '郑', '周', '秦', '蜀', '巴', '梁', '楚', '韩'],
    focus: ['帝座', 'Emperor’s Seat'],
    interior: [[258.65, 14.383]]
  }
} as const

// 二十八宿用各宿距星标记。取自邱国光《中国二十八宿对应2000年分点图考》表五。
// https://photino.cwa.gov.tw/rdcweb/lib/cd/cd07mb/MB/PDF/37/No.3/04.pdf#page=10
const mansions = [
  { name: ['东方青龙', 'Azure Dragon'], titles: '角亢氐房心尾箕',
    eq: [[201.2979, -11.1614], [213.2233, -10.2736], [222.7192, -16.0417], [239.7125, -26.1139], [245.2967, -25.5928], [252.9671, -38.0475], [271.4513, -30.4239]]},
  { name: ['北方玄武', 'Black Tortoise'], titles: '斗牛女虚危室壁',
    eq: [[281.4133, -26.9908], [305.2521, -14.7814], [311.9179, -9.4958], [322.8888, -5.5711], [331.445, -.3197], [346.1896, 15.2053], [3.3088, 15.1836]]},
  { name: ['西方白虎', 'White Tiger'], titles: '奎娄胃昴毕觜参',
    eq: [[14.3017, 23.4178], [28.6596, 20.8081], [40.8625, 27.7072], [56.2188, 24.1133], [67.1538, 19.1803], [83.7842, 9.9339], [85.1896, -1.9428]]},
  { name: ['南方朱雀', 'Vermilion Bird'], titles: '井鬼柳星张翼轸',
    eq: [[95.74, 22.5136], [127.8988, 18.0942], [129.4137, 5.7036], [141.8967, -8.659], [147.8692, -14.8467], [164.9433, -18.2989], [183.9512, -17.5419]]}
] as const
type Point = readonly [number, number]
type Size = { width: number; height: number }
type Language = 0 | 1
const rad = Math.PI / 180

// 以视场中心做球极投影，东在左。只旋转、等比缩放，避免拉长斗柄。
function project(field: readonly [number, number, number], stars: readonly Point[], size: Size, padX: number, padY: number): Point[] {
  const [ra, dec, turn] = field.map(value => value * rad)
  const raw = stars.map(([a, d]) => {
    const ha = a * rad - ra, b = d * rad
    const east = Math.cos(b) * Math.sin(ha)
    const meridian = Math.cos(b) * Math.cos(ha)
    const north = Math.cos(dec) * Math.sin(b) - Math.sin(dec) * meridian
    const k = 2 / (1 + Math.sin(dec) * Math.sin(b) + Math.cos(dec) * meridian)
    return [
      k * (-east * Math.cos(turn) + north * Math.sin(turn)),
      k * (-east * Math.sin(turn) - north * Math.cos(turn)),
    ]
  })
  function bounds(axis: number) {
    const values = raw.map(point => point[axis])
    const lo = Math.min(...values), hi = Math.max(...values)
    return [(lo + hi) / 2, hi - lo]
  }
  const [cx, dx] = bounds(0), [cy, dy] = bounds(1)
  const scale = Math.min((size.width - padX * 2) / dx, (size.height - padY * 2) / dy)
  return raw.map(([x, y]) => [(x - cx) * scale + size.width / 2, (y - cy) * scale + size.height / 2])
}

function Trace({ points, active = false }: { points: Point[]; active?: boolean }) {
  const path = points.map(p => p.join(',')).join(' ')
  return (
    <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      <polyline points={path} stroke="#80b8ff" strokeWidth="5" opacity=".1" />
      <polyline points={path} stroke="url(#portal-login-silver-line)" strokeWidth="1.24" opacity=".85" />
      {active && <polyline className="signal" points={path} pathLength="1000" stroke="white" strokeWidth="1.6" />}
    </g>
  )
}

function Star({ point, r, title, gold = false }: { point: Point; r: number; title: string; gold?: boolean }) {
  const length = r * (gold ? 4.9 : r < 2.5 ? 3.8 : 5.4)
  const t = r / 2
  return (
    <g transform={`translate(${point.join(' ')})`}>
      <title>{title}</title>
      <circle r={r * 9} fill={gold ? 'url(#portal-login-gold-bloom)' : 'url(#portal-login-silver-bloom)'} />
      {r >= 2 && <path fill="white" d={`M0 ${-length} L${t} ${-t} ${length} 0 ${t} ${t} 0 ${length} ${-t} ${t} ${-length} 0 ${-t} ${-t}Z`} />}
      <circle r={r} fill="#fff" />
      <circle r={Math.max(5, r)} fill="transparent" pointerEvents="all" />
    </g>
  )
}

function Enclosure({ id, size, lang }: { id: keyof typeof enclosures; size: Size; lang: Language }) {
  const set = enclosures[id]
  const { width: w, height: h } = size
  const palace = id === 'taiwei'
  const padX = Math.min(w * .253, w < 410 ? 79 : 112)
  const points = project(set.center, [...set.left, ...set.right, ...set.interior], size, padX, Math.max(13, h * .074))
  const n = set.left.length
  const [focus, ...others] = points.slice(n + set.right.length)
  const fontSize = w < 410 ? 12 : w < 480 ? 13 : 15
  const ratio = Math.min(1, Math.max(.62, w / 585))

  function wall(stars: Point[], names: readonly string[], side: number, at: number) {
    const name = lang ? (side < 0 ? 'Left wall' : 'Right wall') : (palace ? '太微' : '天市') + (side < 0 ? '左垣' : '右垣')
    const [x, y] = stars[at]
    const gap = Math.max(14, Math.min(w * .081, Math.min(x, w - x) - fontSize * 4.9))
    return (
      <g>
        <Trace points={stars} />
        {stars.map((point, i) => {
          const strong = i === at || i === 0 || i === stars.length - 1
          const r = (strong ? 3.95 : palace ? 2.85 : 2.15) * ratio
          return <Star point={point} key={names[i]} title={name + ' · ' + names[i]} r={r} />
        })}
        <line x1={x + side * 7} x2={x + side * (gap - 4)} y1={y} y2={y} stroke="#cbe2ff" opacity=".58" />
        <text x={x + side * gap} y={y} textAnchor={side < 0 ? 'end' : 'start'}>{name}</text>
      </g>
    )
  }
  return (
    <g fontSize={fontSize} fill="#f1f7ff" dominantBaseline="central">
      {wall(points.slice(0, n), set.leftNames, -1, palace ? 3 : 5)}
      {wall(points.slice(n, n + set.right.length), set.rightNames, 1, palace ? 2 : 5)}
      {others.map((point, i) => <Star key={i} point={point} title={'五帝座' + '二三四五'[i]} r={1.55 * ratio} />)}
      <circle cx={focus[0]} cy={focus[1]} r={22 * ratio} fill="none" stroke="#ffde9b" opacity=".52" />
      <Star point={focus} title={set.focus[lang]} r={5.5 * ratio} gold />
      <text x={focus[0] - (palace ? 36 * ratio : 0)} y={focus[1] + (palace ? 0 : 39 * ratio)}
        textAnchor={palace ? 'end' : 'middle'} fill="#ffe0a5">{set.focus[lang]}</text>
    </g>
  )
}

// 从角宿与轸宿之间展开天球。虚线为天赤道，金色曲线为黄道。
function LunarMansions({ size, lang }: { size: Size; lang: Language }) {
  const { width: w, height: h } = size
  const span = w * .936, unit = Math.min(span / 360, h / 153), middle = h * .5 - 4 * unit
  const toX = (a: number) => w * .032 + ((552 - a) % 360) * span / 360
  const ratio = Math.max(.57, Math.min(w / 585, 1))
  const track = Array.from({ length: 181 }, (_, i) => {
    const a = 192 - i * 2
    const delta = Math.atan(Math.tan(23.4393 * rad) * Math.sin(a * rad)) / rad
    return [w * .032 + i * span / 180, middle - delta * unit].join(',')
  }).join(' ')
  return (
    <g fontSize={w < 418 ? 12 : w < 510 ? 13 : 15} fill="#f1f7ff" dominantBaseline="central">
      <line x2={w} y1={middle} y2={middle} stroke="#d3e4ff" strokeDasharray="3 6" opacity=".43" />
      <polyline points={track} fill="none" stroke="url(#portal-login-gold-line)" strokeWidth="1.2" />
      {mansions.map(({ name, titles, eq }, i) => {
        const endX = i === 3 ? w * .032 : toX(mansions[i + 1].eq[0][0])
        const labelX = (toX(eq[0][0]) + endX) / 2
        const shortName = ['Dragon', 'Tortoise', 'Tiger', 'Bird'][i]
        return (
          <g key={name[0]}>
            <text x={labelX} y={h * [.9, .18, .1, .83][i]} textAnchor="middle">
              {lang && w < 455 ? shortName : name[lang]}
            </text>
            {eq.map(([a, d], j) => (
              <g key={titles[j]}>
                <line x1={toX(a)} x2={toX(a)} y1={middle - 4} y2={middle + 4} stroke="#b9d9ff" opacity=".42" />
                <Star point={[toX(a), middle - d * unit]} r={(j ? 2.15 : 4.35) * ratio}
                  title={titles[j] + '宿'} gold={j === 0} />
              </g>
            ))}
          </g>
        )
      })}
    </g>
  )
}

export const PortalLoginSky = memo(function PortalLoginSky({ isEn }: { isEn: boolean }) {
  const lang = isEn ? 1 : 0
  const chart = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size>({ width: 650, height: 302 })
  const [domainIndex, setDomainIndex] = useState(0)
  const [selected, setSelected] = useState(3)
  const domain = domains[domainIndex]
  const isDipper = domain.id === 'ziwei'

  useLayoutEffect(() => {
    const node = chart.current
    if (!node) return
    const measure = () => {
      const width = node.clientWidth, height = node.clientHeight
      if (width && height) setSize(prev => prev.width === width && prev.height === height ? prev : { width, height })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number, stars: boolean) {
    const direction = stars ? -1 : 1
    const count = stars ? dipper.length : domains.length
    const keys: Record<string, number> = { ArrowLeft: index - direction, ArrowRight: index + direction, Home: 0, End: count - 1 }
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    const next = (keys[event.key] + count) % count
    if (stars) setSelected(next)
    else setDomainIndex(next)
    event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
  }

  const { width, height } = size
  const positions = project([186, 56, 18], dipper.map(star => star.eq), size,
    Math.max(18, width * .057), Math.min(height * .225, width <= 440 ? 33 : 45))

  return (
    <figure className="atlas" aria-label={isEn ? 'Stellar Enclosure · Four domains' : '星垣企业数字平台 · 四域总览'}>
      <p className="motto"><span>{isEn ? 'One platform' : '群星有序'}</span><span>{isEn ? 'Four domains' : '四域协同'}</span></p>
      <div className="domains" role="tablist" aria-label={isEn ? 'Stellar Enclosure domains' : '星垣四域'}>
        {domains.map(({ id, name, title }, i) => (
          <button
            key={id} type="button" id={'login-' + id} role="tab" aria-controls="portal-login-map"
            aria-selected={domainIndex === i} tabIndex={domainIndex === i ? 0 : -1}
            aria-label={name[lang]} title={name[lang] + ' · ' + title[lang]}
            onClick={() => setDomainIndex(i)} onKeyDown={event => navigate(event, i, false)}
          >
            {isEn ? name[1].split(' ')[0] : name[0]}
          </button>
        ))}
      </div>

      <div ref={chart} className="chart" id="portal-login-map" data-view={domain.id} role="tabpanel"
        aria-labelledby={'login-' + domain.id} tabIndex={isDipper ? undefined : 0}>
        <Astrolabe />
        <svg key={domain.id} className="sky-drawing" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={domain.title[lang]}>
          <SkyGradients />
          {domain.id === 'ziwei'
            ? <Trace points={[6, 5, 4, 3, 2, 1, 0, 3].map(i => positions[i])} active />
            : domain.id === 'sixiang'
              ? <LunarMansions size={size} lang={lang} />
              : <Enclosure id={domain.id} size={size} lang={lang} />}
        </svg>
        {isDipper && (
          <div className="stars" role="group" aria-label={domain.title[lang]}>
            {dipper.map((star, i) => (
              <button
                key={star.star} type="button" className={'upper' in star ? 'star upper' : 'star'}
                style={{ left: positions[i][0], top: positions[i][1] }}
                tabIndex={selected === i ? 0 : -1} aria-pressed={selected === i}
                title={star.name[lang] + ' · ' + star.star} aria-label={star.name[lang] + ' · ' + star.role[lang]}
                onClick={() => setSelected(i)} onKeyDown={event => navigate(event, i, true)}
              >
                <LoginIcon name="spark" className="flare" />
                <LoginIcon name="orbit" className="focus-ring" />
                <span className="star-name">{star.name[lang]}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <figcaption className={isDipper ? 'caption' : 'caption fixed'}>
        {isDipper && (
          <button type="button" className="inline previous" aria-label={isEn ? 'Previous star' : '上一颗星'}
            onClick={() => setSelected((selected + 1) % dipper.length)}><LoginIcon name="chevron" /></button>
        )}
        <span className="star-detail" aria-live="polite" aria-atomic="true">
          <b>{isDipper ? dipper[selected].name[lang] : domain.title[lang]}</b>
          <span>{isDipper ? dipper[selected].role[lang] : domain.hint[lang]}</span>
        </span>
        {isDipper && (
          <button type="button" className="inline" aria-label={isEn ? 'Next star' : '下一颗星'}
            onClick={() => setSelected((selected + dipper.length - 1) % dipper.length)}><LoginIcon name="chevron" /></button>
        )}
      </figcaption>
    </figure>
  )
})

function Astrolabe() {
  return (
    <svg className="astrolabe" viewBox="0 0 800 600" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="portal-login-falloff">
          <stop offset=".12" stopColor="#fff" stopOpacity=".23"/><stop offset=".78" stopColor="#fff" stopOpacity=".8"/><stop offset="1" stopColor="white" stopOpacity="0"/>
        </radialGradient>
        <mask id="portal-login-arc-mask"><ellipse cx="400" cy="300" rx="400" ry="284" fill="url(#portal-login-falloff)"/></mask>
      </defs>
      <g mask="url(#portal-login-arc-mask)" stroke="#b1d6ff" strokeWidth=".8">
        <g transform="translate(404 285) rotate(-21)">
          <ellipse rx="365" ry="217" opacity=".34"/>
          <ellipse rx="341" ry="203" strokeDasharray="2 8" opacity=".38"/>
          <ellipse rx="453" ry="113" opacity=".28"/>
          <path d="M-460 0H460" opacity=".18" strokeDasharray="4 5"/>
          <path d="M-365-7V7M365-7V7M0-228v22M0 206v22" opacity=".55"/>
        </g><g transform="translate(414 296)">
          <circle r="285" opacity=".22"/><circle r="277" strokeDasharray="1 5.04" strokeWidth="4.3" opacity=".30"/>
          <circle r="272" strokeDasharray="1 27.49" strokeWidth="12" opacity=".32"/>
          <circle r="208" strokeDasharray="2 7" opacity=".24"/>
          <ellipse rx="398" ry="177" transform="rotate(24)" opacity=".21"/>
        </g><g fill="#cbe4ff" stroke="none">
          <circle cx="135" cy="238" r="2.2"/><circle cx="670" cy="173" r="2"/><circle cx="205" cy="478" r="1.7"/>
          <path d="M67 409l4 6-4 6-4-6zM648 427l4 6-4 6-4-6zM276 48l3 5-3 5-3-5z"/>
        </g>
      </g>
    </svg>
  )
}

function SkyGradients() {
  return (
    <defs>
      <linearGradient id="portal-login-silver-line">
        <stop stopColor="#a1cbff"/><stop offset=".5" stopColor="#e7f4ff"/><stop offset="1" stopColor="#a1cfff"/>
      </linearGradient>
      <linearGradient id="portal-login-gold-line">
        <stop stopColor="#ffda94" stopOpacity=".25"/><stop offset=".5" stopColor="#ffdc9e"/><stop offset="1" stopColor="#ffda94" stopOpacity=".25"/>
      </linearGradient>
      <radialGradient id="portal-login-silver-bloom">
        <stop stopColor="#fff"/><stop offset=".09" stopColor="#b5dcff"/><stop offset=".24" stopColor="#7cb9ff" stopOpacity=".43"/>
        <stop offset=".52" stopColor="#749fff" stopOpacity=".15"/><stop offset="1" stopColor="#568dff" stopOpacity="0"/>
      </radialGradient>
      <radialGradient id="portal-login-gold-bloom">
        <stop stopColor="#fff"/><stop offset=".07" stopColor="#ffe9b2"/><stop offset=".22" stopColor="#ffbc67" stopOpacity=".52"/>
        <stop offset=".52" stopColor="#ffb05d" stopOpacity=".16"/><stop offset="1" stopColor="#ff9421" stopOpacity="0"/>
      </radialGradient>
    </defs>
  )
}
