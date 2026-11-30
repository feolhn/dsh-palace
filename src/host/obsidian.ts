import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { open, readdir, realpath, stat } from 'node:fs/promises'
import { isAbsolute, join, posix } from 'node:path'
import type { ImportBatch } from '../core/import.ts'
import { ShelfError } from '../core/store.ts'
import { expandHome } from './books.ts'

type Note = ImportBatch['groups'][number]['cards'][number] & { tags: string[] }
type Link = ImportBatch['links'][number]

function withTitle(note: string, filename: string, raw: string): string {
  const opening = note.replace(/^(?:\uFEFF)?(?:[ \t]*\r?\n)*/, '')
  if (/^ {0,3}#{1,6}(?:[ \t]|\r?\n|$)/.test(opening)
    || /^ {0,3}\S[^\r\n]*\r?\n {0,3}(?:=+|-+)[ \t]*(?:\r?\n|$)/.test(opening)) return note
  const title = posix.basename(filename).replace(/\.md$/i, '').replace(/[\r\n]+/g, ' ')
  const newline = raw.match(/\r?\n/)?.[0] ?? '\n'
  return `# ${title}${newline}${newline}${note}`
}

async function readVault(path: unknown, signal?: AbortSignal) {
  if (typeof path !== 'string' || !isAbsolute(expandHome(path))) throw new ShelfError('请提供 Obsidian 笔记库的绝对路径')
  const notes: Note[] = []
  const references: Link[] = []
  let root: string
  try {
    root = await realpath(expandHome(path))
    if (!(await stat(root)).isDirectory()) throw new ShelfError('请选择 Obsidian 笔记库文件夹')
    async function walk(folder: string): Promise<void> {
      signal?.throwIfAborted()
      const entries = await readdir(join(root, folder), { withFileTypes: true })
      for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        signal?.throwIfAborted()
        if (entry.name.startsWith('.')) continue
        const key = posix.join(folder, entry.name)
        if (entry.isDirectory()) { await walk(key); continue }
        if (!entry.isFile() || !/\.md$/i.test(entry.name)) continue
        const file = await open(join(root, key), constants.O_RDONLY | constants.O_NOFOLLOW)
        let raw: string
        try { raw = await file.readFile({ encoding: 'utf8', signal }) } finally { await file.close() }
        const header = /^(?:\uFEFF)?---[ \t]*\r?\n[\s\S]*?^---[ \t]*(?:\r?\n|$)/m.exec(raw)
        const frontmatter = header?.index === 0 ? header[0] : undefined
        const note = raw.slice(frontmatter?.length ?? 0)
        const metadataTags = /^tags:[ \t]*(.*)((?:\r?\n[ \t]*-[ \t]+[^\r\n]*)*)/m.exec(frontmatter ?? '')
        const tagValues = metadataTags ? metadataTags[1] + metadataTags[2].replace(/^[ \t]*-[ \t]+/gm, ' ') : ''
        const tags = new Set(tagValues.match(/[\p{L}\p{N}_/-]+/gu) ?? [])
        const markup = note.replace(/<!--[^]*?(?:-->|$)|%%[^]*?(?:%%|$)/g, comment => comment.replace(/[^\r\n]/g, ' '))
        let fence: string | undefined
        for (const line of markup.split(/\r?\n/)) {
          const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
          if (marker && !fence) { fence = marker; continue }
          if (fence) {
            if (marker?.startsWith(fence) && line.trim() === marker) fence = undefined
            continue
          }
          const text = line.replace(/(`+)[^`]*\1/g, code => ' '.repeat(code.length))
          for (const match of text.matchAll(/(?:^|[\s(（，。！？、；：])#([\p{L}\p{N}_/-]+)/gu)) tags.add(match[1])
          for (const match of text.matchAll(/(!|\\)?\[\[([^\]\n]+)\]\]/g)) {
            if (match[1]) continue
            const target = match[2].split(/[|#]/, 1)[0].trim()
            if (!target) continue
            const start = match.index
            const end = start + match[0].length
            const before = line.slice(0, start).split(/[。！？!?]/).at(-1) ?? ''
            const after = line.slice(end).split(/[。！？!?]/, 1)[0]
            const sentence = [...(before + match[0] + after).trim()]
            const why = sentence.length <= 40 ? sentence.join('') : [...before.trimEnd()].slice(-8).concat([...match[0] + after]).slice(0, 40).join('').trim()
            references.push({ from: key, to: target, why })
          }
        }
        notes.push({ key, note: withTitle(note, key, raw), frontmatter, tags: [...tags].sort() })
      }
    }
    await walk('')
  } catch (error) {
    if (signal?.aborted || error instanceof ShelfError) throw error
    throw new ShelfError('无法读取这个 Obsidian 笔记库，请确认路径和读取权限')
  }
  const paths = new Set(notes.map(note => note.key))
  const byName = new Map<string, string[]>()
  for (const { key } of notes) {
    const name = posix.basename(key).replace(/\.md$/i, '')
    const matches = byName.get(name)
    if (matches) matches.push(key)
    else byName.set(name, [key])
  }
  const links = references.flatMap(link => {
    const target = /\.md$/i.test(link.to) ? link.to : link.to + '.md'
    const relative = posix.normalize(posix.join(posix.dirname(link.from), target))
    const matches = byName.get(link.to.replace(/\.md$/i, ''))
    const to = target.startsWith('.') ? (paths.has(relative) ? relative : undefined)
      : target.includes('/') ? (paths.has(target) ? target : paths.has(relative) ? relative : undefined)
        : paths.has(relative) ? relative : matches?.length === 1 ? matches[0] : undefined
    return to && to !== link.from ? [{ ...link, to }] : []
  })
  return { root, notes, links, unresolved: references.length - links.length }
}

interface Group {
  title?: unknown
  item_id?: unknown
  paths?: unknown
  tags?: unknown
}

export const obsidian = {
  async scan(path: unknown, offset: unknown, signal?: AbortSignal) {
    if (offset !== undefined && (typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0)) throw new ShelfError('offset 应为非负整数')
    const { notes, links, unresolved } = await readVault(path, signal)
    const start = Number(offset ?? 0)
    const folders = new Map<string, { path: string; count: number; tags: Set<string>; links: number }>()
    const targets = new Map<string, string[]>()
    for (const link of links) {
      const ids = targets.get(link.from)
      if (ids) ids.push(link.to)
      else targets.set(link.from, [link.to])
    }
    const listing = notes.map(({ key, tags }) => {
      const path = posix.dirname(key)
      const folder = folders.get(path) ?? { path, count: 0, tags: new Set<string>(), links: 0 }
      folders.set(path, folder)
      const linked = targets.get(key) ?? []
      folder.count += 1
      for (const tag of tags) folder.tags.add(tag)
      folder.links += linked.length
      return { path: key, tags, links: linked }
    })
    return { count: notes.length, links: links.length, unresolved, folders: [...folders.values()].map(folder => ({ ...folder, tags: [...folder.tags].sort() })),
      notes: listing.slice(start, start + 100), nextOffset: start + 100 < listing.length ? start + 100 : undefined }
  },
  async prepare(path: unknown, plan: unknown, signal?: AbortSignal): Promise<ImportBatch> {
    const { root, notes, links } = await readVault(path, signal)
    if (notes.length === 0) throw new ShelfError('这个文件夹没有 Markdown 笔记')
    const source = 'obsidian:' + createHash('sha256').update(root).digest('hex')
    const groups: ImportBatch['groups'] = []
    if (plan === undefined) {
      const folders = new Map<string, ImportBatch['groups'][number]>()
      for (const note of notes) {
        const folder = posix.dirname(note.key)
        const group = folders.get(folder) ?? { key: 'folder:' + folder, title: posix.basename(folder === '.' ? root : folder) || 'Obsidian', cards: [] }
        folders.set(folder, group)
        group.cards.push(note)
      }
      groups.push(...folders.values())
    } else {
      if (!Array.isArray(plan) || plan.length === 0) throw new ShelfError('分格方案至少需要一个目标')
      const byPath = new Map(notes.map(note => [note.key, note]))
      for (const group of plan as Group[]) {
        if (!group || typeof group !== 'object') throw new ShelfError('分格方案无效')
        const { title, item_id: itemId, paths, tags } = group
        if ((paths === undefined) === (tags === undefined)) throw new ShelfError('每个目标请在 paths 和 tags 中选一项')
        const selection = paths ?? tags
        if (!Array.isArray(selection) || selection.length === 0 || selection.some(value => typeof value !== 'string' || !value.trim())) {
          throw new ShelfError('paths 或 tags 必须是非空的文字列表')
        }
        const cards = paths === undefined ? notes.filter(note => note.tags.some(tag => selection.includes(tag))) : selection.map(key => {
          const note = byPath.get(key)
          if (!note) throw new ShelfError(`方案中的笔记不存在：${key}`)
          return note
        })
        if (cards.length === 0) throw new ShelfError('所选标签没有匹配的笔记')
        if (typeof itemId === 'string' && itemId) groups.push({ key: itemId, itemId, title: '', cards })
        else if (itemId === undefined && typeof title === 'string' && title.trim()) groups.push({ key: 'title:' + title.trim(), title: title.trim(), cards })
        else throw new ShelfError('每个目标请填已有格子 item_id 或新格子 title')
      }
    }
    return { source, groups, links }
  },
}
