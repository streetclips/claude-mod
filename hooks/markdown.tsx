// A small markdown renderer with our own colours, for replies.
// Tables fall back to the engine's Markdown element.

import { PALETTE } from './palette'

export const MD: Record<'code' | 'bold' | 'heading' | 'link' | 'bullet' | 'quote' | 'rule', string> = {
  code: PALETTE.green,
  bold: PALETTE.orange,
  heading: PALETTE.purple,
  link: PALETTE.cyan,
  bullet: PALETTE.pink,
  quote: PALETTE.comment,
  rule: PALETTE.comment,
}

type El = any
type Table = { Box: any; Text: any; Link: any; Code: any; Markdown: any }

// `code`, **bold**, *italic* / _italic_, [text](url)
const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\[[^\]\n]+\]\([^)\s]+\))|(\*[^*\s][^*\n]*\*)|(\b_[^_\n]+_\b)/g

function hidesPath(label: string, target: string) {
  if (!target || target.startsWith('#')) return false
  const shown = label.replace(/`/g, '')
  return shown !== target && shown !== target.replace(/#L(\d+)(?:(-)L?(\d+))?$/, ':$1$2$3')
}

export function inline(s: string, t: Table, keyBase: string): El[] {
  const { Text, Link } = t
  const out: El[] = []
  let last = 0
  let k = 0
  for (const m of s.matchAll(INLINE)) {
    const at = m.index ?? 0
    if (at > last) out.push(s.slice(last, at))
    const tok = m[0]
    const key = `${keyBase}-${k++}`
    if (m[1]) out.push(<Text key={key} color={MD.code}>{tok.slice(1, -1)}</Text>)
    else if (m[2]) out.push(<Text key={key} bold color={MD.bold}>{tok.slice(2, -2)}</Text>)
    else if (m[3]) {
      const [, label = '', target = ''] = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/) ?? []
      const text = <Text key={key} color={MD.link} underline>{label}</Text>
      if (/^(https?|file):/.test(target)) out.push(<Link key={key} href={target}>{text}</Link>)
      else {
        out.push(text)
        if (hidesPath(label, target)) out.push(` (${target})`)
      }
    } else out.push(<Text key={key} italic>{tok.slice(1, -1)}</Text>)
    last = at + tok.length
  }
  if (last < s.length) out.push(s.slice(last))
  return out
}

const LIST_ITEM = /^\s*([-*+]|\d+[.)])\s+/
const BLOCK_START = /^\s*(`{3,}|~{3,}|\||<details[^>]*>|#{1,6}\s|>)/i
const DETAILS_OPEN = /^\s*<details[^>]*>/i
const DETAILS_TAG = /<details[^>]*>|<\/details\s*>/gi
const indentOf = (l: string) => (l.match(/^\s*/)?.[0] ?? '').length

// A details tag only delimits a block at the edge of a line: "<details> text" or "text </details>"
// gets the tag on its own line so the block parser sees it. A tag mid-sentence — or inside
// `inline code` — is HTML written as text and is left where it is.
function splitTags(src: string): string[] {
  const out: string[] = []
  let fence: string | null = null
  for (const line of src.split('\n')) {
    const f = line.match(/^\s*(`{3,}|~{3,})(.*)$/)
    if (f) {
      const mark = f[1] ?? ''
      if (!fence) fence = mark
      else if (mark[0] === fence[0] && mark.length >= fence.length && !(f[2] ?? '').trim()) fence = null
      out.push(line)
      continue
    }
    if (fence) { out.push(line); continue }
    const spans: [number, number][] = []
    for (const m of line.matchAll(/(`+)[^`][\s\S]*?\1/g)) {
      const start = m.index ?? 0
      spans.push([start, start + m[0].length])
    }
    const inCode = (at: number) => spans.some(([from, to]) => at >= from && at < to)
    let at = 0
    for (const m of line.matchAll(DETAILS_TAG)) {
      const start = m.index ?? 0
      const end = start + m[0].length
      if (inCode(start)) continue
      if (line.slice(0, start).trim() && line.slice(end).trim()) continue
      if (start > at) out.push(line.slice(at, start))
      out.push(m[0])
      at = end
    }
    if (at === 0) out.push(line)
    else if (at < line.length) out.push(line.slice(at))
  }
  return out
}

// <b>/<strong>, <i>/<em> and <code> become their markdown; any other tag is dropped
export const htmlToMarkdown = (s: string) => s
  .replace(/<\/?(b|strong)>/gi, '**')
  .replace(/<\/?(i|em)>/gi, '*')
  .replace(/<\/?code>/gi, '`')
  .replace(/<\/?[a-z][^>]*>/gi, '')

export function renderMarkdown(src: string, t: Table): El {
  const { Box, Text, Code, Markdown } = t
  const lines = splitTags(src.replace(/\s+$/, ''))
  const blocks: El[] = []
  let i = 0
  const push = (el: El) => blocks.push(
    <Box key={`b${blocks.length}`} marginTop={blocks.length ? 1 : 0} flexDirection="column">{el}</Box>,
  )

  while (i < lines.length) {
    const line = lines[i] ?? ''

    if (!line.trim()) { i++; continue }

    // ```lang fenced code
    const fence = line.match(/^\s*(`{3,}|~{3,})\s*([^`\s]*)/)
    if (fence) {
      const marker = fence[1] ?? '```'
      const close = new RegExp(`^\\s*${marker[0] === '`' ? '`' : '~'}{${marker.length},}\\s*$`)
      const body: string[] = []
      i++
      while (i < lines.length && !close.test(lines[i] ?? '')) body.push(lines[i++] ?? '')
      i++
      push(<Code source={body.map(l => l.trim() ? l : ' ').join('\n')} language={fence[2] || undefined} />)
      continue
    }

    // <details><summary>…</summary> … </details>: the summary in bold, the body indented under it
    if (DETAILS_OPEN.test(line)) {
      const body: string[] = []
      let summary = ''
      let rest = line.replace(/^\s*<details[^>]*>/i, '')
      let depth = 1
      i++
      while (true) {
        const s = rest.match(/^\s*<summary[^>]*>([\s\S]*?)<\/summary\s*>([\s\S]*)$/i)
        if (!summary && s) { summary = (s[1] ?? '').trim(); rest = s[2] ?? '' }
        depth += (rest.match(/<details[^>]*>/gi) ?? []).length - (rest.match(/<\/details\s*>/gi) ?? []).length
        if (depth <= 0) { body.push(rest.replace(/<\/details\s*>\s*$/i, '')); break }
        body.push(rest)
        if (i >= lines.length) break
        rest = lines[i++] ?? ''
      }
      push(
        <Box flexDirection="column">
          <Text bold>{inline(htmlToMarkdown(summary) || 'Details', t, `s${i}`)}</Text>
          <Box paddingLeft={2} marginTop={1}>{renderMarkdown(body.join('\n'), t)}</Box>
        </Box>,
      )
      continue
    }

    // tables: hand to the engine
    if (/^\s*\|/.test(line)) {
      const rows: string[] = []
      while (i < lines.length && /^\s*\|/.test(lines[i] ?? '')) rows.push(lines[i++] ?? '')
      push(<Markdown text={rows.join('\n')} />)
      continue
    }

    // # headings
    const head = line.match(/^(#{1,6})\s+(.*)$/)
    if (head) {
      push(<Text bold color={MD.heading}>{inline(head[2] ?? '', t, `h${i}`)}</Text>)
      i++
      continue
    }

    // --- rule
    if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(line)) {
      push(<Text color={MD.rule}>{'─'.repeat(40)}</Text>)
      i++
      continue
    }

    // > quote
    if (/^\s*>/.test(line)) {
      const q: string[] = []
      while (i < lines.length && /^\s*>/.test(lines[i] ?? '')) q.push((lines[i++] ?? '').replace(/^\s*>\s?/, ''))
      push(
        <Box flexDirection="row">
          <Text color={MD.quote}>│ </Text>
          <Text color={MD.quote}>{inline(q.join(' '), t, `q${i}`)}</Text>
        </Box>,
      )
      continue
    }

    // - / * / 1. lists (with nesting by indent)
    if (LIST_ITEM.test(line)) {
      const items: El[] = []
      while (i < lines.length) {
        const l = lines[i] ?? ''
        const m = l.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/)
        if (m) {
          const depth = Math.floor((m[1] ?? '').length / 2)
          const marker = /\d/.test(m[2] ?? '') ? (m[2] ?? '') : '•'
          const indent = (m[1] ?? '').length
          let text = m[3] ?? ''
          const child: string[] = []
          let fence: string | null = null
          i++
          // lines indented under the item: plain text continues it, a block (code, table, …) nests under it
          while (i < lines.length) {
            const c = lines[i] ?? ''
            const f = c.match(/^\s*(`{3,}|~{3,})(.*)$/)
            if (!fence) {
              if (!c.trim()) {
                const next = lines.slice(i + 1).find(x => x.trim())
                if (!child.length || !next || indentOf(next) <= indent || LIST_ITEM.test(next)) break
                child.push(c)
                i++
                continue
              }
              if (indentOf(c) <= indent || LIST_ITEM.test(c)) break
            }
            if (f) {
              const mark = f[1] ?? ''
              if (!fence) fence = mark
              else if (mark[0] === fence[0] && mark.length >= fence.length && !(f[2] ?? '').trim()) fence = null
            }
            if (!child.length && !f && !BLOCK_START.test(c)) text += ' ' + c.trim()
            else child.push(c)
            i++
          }
          const cut = Math.min(...child.filter(x => x.trim()).map(indentOf))
          items.push(
            <Box key={`li${i}`} flexDirection="row" paddingLeft={depth * 2}>
              <Box width={marker.length + 1} flexShrink={0}><Text color={MD.bullet}>{marker}</Text></Box>
              <Box flexGrow={1} flexShrink={1} flexDirection="column">
                <Text>{inline(text, t, `li${i}`)}</Text>
                {child.length ? <Box marginTop={1}>{renderMarkdown(child.map(x => x.slice(cut)).join('\n'), t)}</Box> : null}
              </Box>
            </Box>,
          )
        } else break
      }
      push(<Box flexDirection="column">{items}</Box>)
      continue
    }

    // paragraph: join until a blank line or another block starts
    const para: string[] = []
    while (i < lines.length) {
      const l = lines[i] ?? ''
      if (!l.trim() || /^\s*(```|~~~|<details[^>]*>|\||#{1,6}\s|>|([-*+]|\d+[.)])\s)/i.test(l)) break
      para.push(l.trim())
      i++
    }
    push(<Text>{inline(para.join(' '), t, `p${i}`)}</Text>)
  }

  return <Box flexDirection="column">{blocks}</Box>
}
