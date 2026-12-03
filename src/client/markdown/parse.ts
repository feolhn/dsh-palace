export type Inline =
  | { type: 'text' | 'code'; text: string }
  | { type: 'strong' | 'emphasis'; children: Inline[] }
  | { type: 'break' }
  | { type: 'link'; href: string; label: string }

export type Block =
  | { type: 'paragraph' | 'heading' | 'quote'; children: Inline[] }
  | { type: 'code'; text: string }
  | { type: 'list'; start: number | null; items: Inline[][] }

function safeHref(url: string): string | undefined {
  const href = url.trim()
  if (!/^https?:/i.test(href) || /\s/.test(href)) return
  try { return new URL(href).host ? href : undefined } catch { return undefined }
}

// 图片、HTML 和公式保留为文字。链接目标允许有一层括号。
const tokens = new RegExp([
  /(?<code>`[^`\n]+`)/,
  /(?<image>!?)\[(?<label>[^\[\]\n]*)\]\((?<url>(?:[^()\n]|\([^()\n]*\))*)\)/,
  /(?<literal><!--[^\n]*?-->|<(?<tag>[a-z][\w:-]*)\b[^<>\n]*>[^<\n]*<\/\k<tag>\s*>|<\/?[a-z][^<>\n]*>|\$\$[^$\n]+\$\$|\$[^$\n]+\$|\\\([^\n]*?\\\))/,
  /(?<strong>\*\*[^\s*](?:[^*\n]*?[^\s*])?\*\*|(?<![\p{L}\p{N}])__[^\s_](?:[^_\n]*?[^\s_])?__(?![\p{L}\p{N}]))/u,
  /(?<emphasis>\*(?!\*)[^*\s](?:[^*\n]*?[^*\s])?\*(?!\*)|(?<![\p{L}\p{N}_])_[^_\s](?:[^_\n]*?[^_\s])?_(?![\p{L}\p{N}_]))/u,
  /\n/,
].map(pattern => pattern.source).join('|'), 'giu')

function inline(text: string): Inline[] {
  const nodes: Inline[] = []
  let end = 0
  for (const match of text.matchAll(tokens)) {
    const [raw] = match
    const { code, image, label, url, literal, strong, emphasis } = match.groups!
    if (match.index > end) nodes.push({ type: 'text', text: text.slice(end, match.index) })
    const href = url !== undefined && image === '' ? safeHref(url) : undefined
    if (code) nodes.push({ type: 'code', text: code.slice(1, -1) })
    else if (href !== undefined) nodes.push({ type: 'link', href, label })
    else if (strong) nodes.push({ type: 'strong', children: inline(strong.slice(2, -2)) })
    else if (emphasis) nodes.push({ type: 'emphasis', children: inline(emphasis.slice(1, -1)) })
    else if (literal || url !== undefined) nodes.push({ type: 'text', text: raw })
    else nodes.push({ type: 'break' })
    end = match.index + raw.length
  }
  if (end < text.length) nodes.push({ type: 'text', text: text.slice(end) })
  return nodes
}

const fence = /^\s*```[^`]*$/
const listItem = /^\s*(?:[-*]|(\d{1,9})\.)[ \t]+(.*)$/
const heading = /^\s*#{1,6}[ \t]+(.*)$/
const quote = /^\s*>[ \t]?(.*)$/
const tableSeparator = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/

export function parseMarkdown(text: string): Block[] {
  const lines = text.split(/\r\n?|\n/)
  const blocks: Block[] = []
  const paragraph: string[] = []
  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', children: inline(paragraph.splice(0).join('\n')) })
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim()) {
      flush()
      continue
    }

    if (fence.test(line)) {
      flush()
      const start = ++i
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) i++
      if (i < lines.length) blocks.push({ type: 'code', text: lines.slice(start, i).join('\n') })
      else blocks.push({ type: 'paragraph', children: [{ type: 'text', text: lines.slice(start - 1).join('\n') }] })
      continue
    }

    if (line.includes('|') && tableSeparator.test(lines[i + 1] ?? '')) {
      flush()
      const start = i++
      while (lines[i + 1]?.includes('|')) i++
      blocks.push({ type: 'paragraph', children: [{ type: 'text', text: lines.slice(start, i + 1).join('\n') }] })
      continue
    }

    const mathEnd = line.trim() === '$$' ? '$$' : line.trim() === '\\[' ? '\\]' : undefined
    if (mathEnd) {
      flush()
      const start = i
      while (i + 1 < lines.length) {
        if (lines[++i].trim() === mathEnd) break
      }
      blocks.push({ type: 'paragraph', children: [{ type: 'text', text: lines.slice(start, i + 1).join('\n') }] })
      continue
    }

    const title = heading.exec(line)
    const item = listItem.exec(line)
    const quoted = quote.exec(line)
    if (title) {
      flush()
      blocks.push({ type: 'heading', children: inline(title[1]) })
    } else if (item) {
      flush()
      const start = item[1] === undefined ? null : Number(item[1])
      const items = [inline(item[2])]
      for (let next = listItem.exec(lines[i + 1] ?? ''); next && (next[1] === undefined) === (start === null); next = listItem.exec(lines[i + 1] ?? '')) {
        items.push(inline(next[2]))
        i++
      }
      blocks.push({ type: 'list', start, items })
    } else if (quoted) {
      flush()
      const parts = [quoted[1]]
      for (let next = quote.exec(lines[i + 1] ?? ''); next; next = quote.exec(lines[i + 1] ?? '')) {
        parts.push(next[1])
        i++
      }
      blocks.push({ type: 'quote', children: inline(parts.join('\n')) })
    } else {
      paragraph.push(line)
    }
  }
  flush()
  return blocks
}
