import type { CSSProperties, ReactNode } from 'react'

export interface MarkdownContentProps {
  readonly content: string
  readonly emptyText?: string
  readonly className?: string
  readonly style?: CSSProperties
}

const SAFE_LINK_RE = /^(https?:\/\/|mailto:)/i

function isSafeHref(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  return SAFE_LINK_RE.test(trimmed)
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let remaining = text
  let idx = 0

  const tokenRe =
    /(`[^`\n]+`)|(\[([^\]]+)\]\(([^)\s]+)\))|(\*\*\*([^*]+)\*\*\*)|(\*\*([^*]+)\*\*)|(__([^_]+)__)|(~~([^~]+)~~)|(\*([^*\n]+)\*)/

  while (remaining.length > 0) {
    const match = tokenRe.exec(remaining)
    if (!match || match.index === undefined) {
      nodes.push(remaining)
      break
    }
    if (match.index > 0) {
      nodes.push(remaining.slice(0, match.index))
    }

    const key = `${keyPrefix}-${idx++}`
    if (match[1]) {
      const code = match[1].slice(1, -1)
      nodes.push(
        <code
          key={key}
          style={{
            padding: '1px 5px',
            borderRadius: 4,
            background: '#f5f5f5',
            border: '1px solid #e8e8e8',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            fontSize: '0.9em',
          }}
        >
          {code}
        </code>,
      )
    } else if (match[2]) {
      const label = match[3] ?? ''
      const href = match[4] ?? ''
      if (isSafeHref(href)) {
        nodes.push(
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#1677ff', textDecoration: 'underline' }}
          >
            {renderInline(label, `${key}-a`)}
          </a>,
        )
      } else {
        nodes.push(label)
      }
    } else if (match[5]) {
      nodes.push(
        <strong key={key}>
          <em>{renderInline(match[6] ?? '', `${key}-bi`)}</em>
        </strong>,
      )
    } else if (match[7]) {
      nodes.push(<strong key={key}>{renderInline(match[8] ?? '', `${key}-b`)}</strong>)
    } else if (match[9]) {
      nodes.push(<strong key={key}>{renderInline(match[10] ?? '', `${key}-ub`)}</strong>)
    } else if (match[11]) {
      nodes.push(<del key={key}>{renderInline(match[12] ?? '', `${key}-s`)}</del>)
    } else if (match[13]) {
      nodes.push(<em key={key}>{renderInline(match[14] ?? '', `${key}-i`)}</em>)
    } else {
      nodes.push(match[0])
    }

    remaining = remaining.slice(match.index + match[0].length)
  }

  return nodes
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  return trimmed.split('|').map((cell) => cell.trim())
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false
  const cells = splitTableRow(trimmed)
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c))
}

function isBlockStart(lines: readonly string[], index: number): boolean {
  const line = lines[index] ?? ''
  const trimmed = line.trim()
  if (!trimmed) return true
  if (/^```/.test(trimmed)) return true
  if (/^#{1,6}\s+/.test(trimmed)) return true
  if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) return true
  if (/^>\s?/.test(trimmed)) return true
  if (/^[-*+]\s+/.test(trimmed)) return true
  if (/^\d+\.\s+/.test(trimmed)) return true
  if (
    trimmed.includes('|') &&
    index + 1 < lines.length &&
    isTableSeparator(lines[index + 1] ?? '')
  ) {
    return true
  }
  return false
}

export function markdownToPlainText(markdown: string): string {
  if (!markdown) return ''
  return markdown
    .replace(/```[\s\S]*?```/g, (block) =>
      block.replace(/^```[^\n]*\n?/, '').replace(/```$/, '').trim(),
    )
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*+]\s+\[[ xX]\]\s+/gm, '')
    .replace(/^[-*+]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/(\*\*\*|\*\*|__|~~|\*|`)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function MarkdownContent({
  content,
  emptyText = '',
  className,
  style,
}: MarkdownContentProps) {
  const normalized = (content ?? '').replace(/\r\n?/g, '\n')
  if (!normalized.trim()) {
    return emptyText ? (
      <div className={className} style={{ color: '#8c8c8c', fontSize: 13, ...style }}>
        {emptyText}
      </div>
    ) : null
  }

  const lines = normalized.split('\n')
  const blocks: ReactNode[] = []
  let i = 0
  let blockKey = 0

  while (i < lines.length) {
    const line = lines[i] ?? ''
    const trimmed = line.trim()

    if (!trimmed) {
      i++
      continue
    }

    // Fenced code block
    const fenceMatch = /^```([^\s`]*)/.exec(trimmed)
    if (fenceMatch) {
      const lang = fenceMatch[1] ?? ''
      const codeLines: string[] = []
      i++
      while (i < lines.length && !/^```/.test((lines[i] ?? '').trim())) {
        codeLines.push(lines[i] ?? '')
        i++
      }
      if (i < lines.length) i++
      const k = `b-${blockKey++}`
      blocks.push(
        <div
          key={k}
          style={{
            margin: '10px 0',
            borderRadius: 6,
            background: '#fafafa',
            border: '1px solid #e8e8e8',
            overflow: 'hidden',
          }}
        >
          {lang && (
            <div
              style={{
                padding: '3px 10px',
                fontSize: 11,
                color: '#8c8c8c',
                background: '#f5f5f5',
                borderBottom: '1px solid #e8e8e8',
              }}
            >
              {lang}
            </div>
          )}
          <pre
            style={{
              margin: 0,
              padding: '10px 12px',
              overflowX: 'auto',
              fontSize: 13,
              lineHeight: 1.55,
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            }}
          >
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>,
      )
      continue
    }

    // Headings
    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed)
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 1
      const text = headingMatch[2] ?? ''
      const k = `b-${blockKey++}`
      const fontSizes: Record<number, number> = { 1: 20, 2: 17, 3: 15, 4: 14, 5: 13, 6: 13 }
      const headingStyle: CSSProperties = {
        margin: level <= 2 ? '14px 0 8px' : '10px 0 6px',
        fontSize: fontSizes[level] ?? 14,
        fontWeight: 600,
        lineHeight: 1.4,
        color: '#1f2329',
        ...(level <= 2 ? { paddingBottom: 4, borderBottom: '1px solid #f0f0f0' } : {}),
      }
      const inline = renderInline(text, k)
      if (level === 1) blocks.push(<h1 key={k} style={headingStyle}>{inline}</h1>)
      else if (level === 2) blocks.push(<h2 key={k} style={headingStyle}>{inline}</h2>)
      else if (level === 3) blocks.push(<h3 key={k} style={headingStyle}>{inline}</h3>)
      else if (level === 4) blocks.push(<h4 key={k} style={headingStyle}>{inline}</h4>)
      else if (level === 5) blocks.push(<h5 key={k} style={headingStyle}>{inline}</h5>)
      else blocks.push(<h6 key={k} style={headingStyle}>{inline}</h6>)
      i++
      continue
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(
        <hr
          key={`b-${blockKey++}`}
          style={{ border: 'none', borderTop: '1px solid #e8e8e8', margin: '12px 0' }}
        />,
      )
      i++
      continue
    }

    // GFM Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1] ?? '')) {
      const headers = splitTableRow(trimmed)
      i += 2
      const rows: string[][] = []
      while (i < lines.length) {
        const rowLine = (lines[i] ?? '').trim()
        if (!rowLine || !rowLine.includes('|')) break
        rows.push(splitTableRow(rowLine))
        i++
      }
      const k = `b-${blockKey++}`
      blocks.push(
        <div key={k} style={{ margin: '10px 0', overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: 13,
              border: '1px solid #e8e8e8',
            }}
          >
            <thead>
              <tr style={{ background: '#fafafa' }}>
                {headers.map((h, ci) => (
                  <th
                    key={`${k}-h-${ci}`}
                    style={{
                      padding: '6px 10px',
                      textAlign: 'left',
                      fontWeight: 600,
                      border: '1px solid #e8e8e8',
                    }}
                  >
                    {renderInline(h, `${k}-h-${ci}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={`${k}-r-${ri}`}>
                  {headers.map((_, ci) => (
                    <td
                      key={`${k}-r-${ri}-c-${ci}`}
                      style={{ padding: '6px 10px', border: '1px solid #e8e8e8' }}
                    >
                      {renderInline(r[ci] ?? '', `${k}-r-${ri}-c-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      )
      continue
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = []
      while (i < lines.length && /^>\s?/.test((lines[i] ?? '').trim())) {
        quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''))
        i++
      }
      const k = `b-${blockKey++}`
      blocks.push(
        <blockquote
          key={k}
          style={{
            margin: '8px 0',
            padding: '6px 12px',
            borderLeft: '3px solid #1677ff',
            background: '#f7faff',
            color: '#4e5969',
            borderRadius: '0 4px 4px 0',
          }}
        >
          {quoteLines.map((ql, qi) => (
            <div key={`${k}-q-${qi}`}>{renderInline(ql, `${k}-q-${qi}`)}</div>
          ))}
        </blockquote>,
      )
      continue
    }

    // Unordered list (with optional task checkbox)
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: Array<{ readonly text: string; readonly checked?: boolean }> = []
      while (i < lines.length && /^[-*+]\s+/.test((lines[i] ?? '').trim())) {
        const raw = (lines[i] ?? '').trim().replace(/^[-*+]\s+/, '')
        const taskMatch = /^\[([ xX])\]\s+(.*)$/.exec(raw)
        if (taskMatch) {
          items.push({ text: taskMatch[2] ?? '', checked: taskMatch[1]?.toLowerCase() === 'x' })
        } else {
          items.push({ text: raw })
        }
        i++
      }
      const k = `b-${blockKey++}`
      blocks.push(
        <ul key={k} style={{ margin: '8px 0', paddingLeft: 20 }}>
          {items.map((it, li) => (
            <li key={`${k}-li-${li}`} style={{ marginBottom: 4, lineHeight: 1.65 }}>
              {typeof it.checked === 'boolean' && (
                <input
                  type="checkbox"
                  checked={it.checked}
                  readOnly
                  style={{ marginRight: 6, verticalAlign: 'middle' }}
                />
              )}
              {renderInline(it.text, `${k}-li-${li}`)}
            </li>
          ))}
        </ul>,
      )
      continue
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^\d+\.\s+/, ''))
        i++
      }
      const k = `b-${blockKey++}`
      blocks.push(
        <ol key={k} style={{ margin: '8px 0', paddingLeft: 22 }}>
          {items.map((it, li) => (
            <li key={`${k}-ol-${li}`} style={{ marginBottom: 4, lineHeight: 1.65 }}>
              {renderInline(it, `${k}-ol-${li}`)}
            </li>
          ))}
        </ol>,
      )
      continue
    }

    // Paragraph (join consecutive non-block lines with <br />)
    const paraLines: string[] = [line]
    i++
    while (i < lines.length && !isBlockStart(lines, i)) {
      paraLines.push(lines[i] ?? '')
      i++
    }
    const k = `b-${blockKey++}`
    blocks.push(
      <p key={k} style={{ margin: '8px 0', lineHeight: 1.7, color: '#262626', wordBreak: 'break-word' }}>
        {paraLines.map((pl, pi) => (
          <span key={`${k}-p-${pi}`}>
            {pi > 0 && <br />}
            {renderInline(pl, `${k}-p-${pi}`)}
          </span>
        ))}
      </p>,
    )
  }

  return (
    <div className={className} style={{ fontSize: 14, color: '#262626', ...style }}>
      {blocks}
    </div>
  )
}
