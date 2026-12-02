import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import type { ImportBatch } from '../core/import.ts'
import { ShelfError } from '../core/store.ts'
import { today, type OutlineInput } from '../shared/palace.ts'

const GATEWAY = 'https://i.weread.qq.com/api/agent/gateway'
const SKILL_VERSION = '1.0.6'
const validKey = (key: unknown): key is string => typeof key === 'string' && /^wrk-[A-Za-z0-9_-]+$/.test(key)
const keyFile = join(homedir(), '.dsh-palace', 'weread.json')
function readKey(file = keyFile): string | undefined {
  try {
    const { key } = JSON.parse(readFileSync(file, 'utf8'))
    if (validKey(key)) return key
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
  }
  throw new ShelfError('无法读取微信读书 Key，请在宫殿重新保存')
}

export function wereadKey(key?: unknown, file = keyFile, dataDir?: string): boolean {
  if (key === undefined) return readKey(file) !== undefined
  if (key !== null && !validKey(key)) throw new ShelfError('请输入有效的微信读书 API Key')
  const stage = file + '.' + randomUUID()
  try {
    if (key === null) { rmSync(file, { force: true }); return false }
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    if (dataDir !== undefined) {
      const location = relative(realpathSync(dataDir), join(realpathSync(dirname(file)), basename(file)))
      if (!isAbsolute(location) && location !== '..' && !location.startsWith('..' + sep)) throw new ShelfError('微信读书 Key 必须保存在宫殿数据目录外')
    }
    writeFileSync(stage, JSON.stringify({ key }), { mode: 0o600, flag: 'wx' })
    renameSync(stage, file)
    return true
  } catch (error) {
    if (error instanceof ShelfError) throw error
    throw new ShelfError('无法保存或删除微信读书 Key')
  } finally {
    try { rmSync(stage, { force: true }) } catch { /* 文件可能已移动 */ }
  }
}

type Id = string | number
type Book = { bookId: string; title: string; author?: string; category?: string; finishReading?: number; readUpdateTime?: number; publishTime?: string; readerLink?: string; deepLink?: string }
type Notebook = { bookId: string; book?: Book; noteCount?: number; reviewCount?: number; sort: number }
type Chapter = { chapterUid: Id; title?: string; level?: number }
type Position = { chapterUid?: Id; range?: string }
type Mark = Position & { bookmarkId: Id; markText: string }
type Review = { review: Position & { reviewId: Id; abstract?: string; content?: string } }
const positionKey = ({ chapterUid, range }: Position) =>
  chapterUid != null && range?.trim() ? JSON.stringify([String(chapterUid), range]) : undefined
type Group = ImportBatch['groups'][number]
type Reply = { errcode?: number; hasMore?: number; synckey?: number }
const responseList = {
  '/shelf/sync': 'books', '/user/notebooks': 'books', '/review/list/mine': 'reviews',
  '/book/chapterinfo': 'chapters', '/book/bookmarklist': 'updated', '/book/getprogress': 'book',
} as const

function outline(chapters: Chapter[], cards: Group['cards'], chapterUid?: string): OutlineInput[] {
  const result: OutlineInput[] = []
  for (const chapter of chapters) {
    const title = chapter.title?.trim()
    if (!title) continue
    const level = chapter.level ?? 1
    const row = { title, loc: String(chapter.chapterUid), sections: [] as { title: string; loc: string }[] }
    if (level === 1 || (level === 2 && !result.length)) result.push(row)
    else if (level === 2) result.at(-1)!.sections!.push({ title: row.title, loc: row.loc })
  }
  const marked = new Set([chapterUid, ...cards.map(card => card.sectionKey)])
  for (const row of result) {
    if (row.sections?.length && row.loc && marked.has(row.loc)) row.sections.unshift({ title: row.title, loc: row.loc })
  }
  return result
}

export function createWeRead(fetcher = fetch, keyReader = readKey) {
  const inFlight = new Set<Promise<unknown>>()
  async function request<T extends Reply>(key: string, api_name: keyof typeof responseList, params: object, signal?: AbortSignal, retried = false): Promise<T> {
    async function send(): Promise<{ response: Response; data: T }> {
      const deadline = AbortSignal.timeout(12_000)
      const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline
      const response = await fetcher(GATEWAY, { method: 'POST', redirect: 'error', signal: requestSignal,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_name, skill_version: SKILL_VERSION, ...params }) })
      return { response, data: response.ok ? await response.json() as T : {} as T }
    }
    try {
      while (inFlight.size >= 3) {
        signal?.throwIfAborted()
        await Promise.race(inFlight).catch(() => undefined)
      }
      signal?.throwIfAborted()
      const task = send()
      inFlight.add(task)
      const { response, data } = await task.finally(() => inFlight.delete(task))
      const code = Number(data?.errcode || response.status)
      if (code === 429) {
        const seconds = Number(response.headers.get('retry-after') ?? 1)
        if (seconds >= 0 && seconds <= 3 && !retried) {
          await delay(seconds * 1000, undefined, { signal })
          return request<T>(key, api_name, params, signal, true)
        }
        throw new ShelfError('微信读书请求过于频繁，请稍后重试')
      }
      if (code === 401 || code === 403) throw new ShelfError('微信读书鉴权失败，请更换 API Key')
      if (!response.ok || !data || Number(data.errcode ?? 0) !== 0) throw new ShelfError('微信读书接口暂时不可用，请稍后重试')
      const value = data[responseList[api_name] as keyof T]
      if (api_name === '/book/getprogress' ? !value || typeof value !== 'object' || Array.isArray(value) : !Array.isArray(value)) throw new ShelfError('微信读书回包不完整，请重试')
      return data
    } catch (error) {
      if (error instanceof ShelfError) throw error
      if (signal?.aborted) throw new ShelfError('微信读书导入已取消')
      throw new ShelfError('连接微信读书失败或超时，请重试')
    }
  }
  function currentKey() {
    const key = keyReader()
    if (!key) throw new ShelfError(
      '请转述给用户：在宫殿里点「＋ → 从微信读书导入」。打开弹窗里的微信读书官方页面（https://weread.qq.com/r/weread-skills），登录后复制 API Key，再回到弹窗粘贴并保存。'
      + '如果找不到入口，也可以在本机把 Key 手动保存到 `~/.dsh-palace/weread.json`（目录不存在就先创建），格式为 `{"key":"替换为你复制的 API Key"}`。'
      + '保存后回来说「已填好」即可。'
      + '\n请勿索取或回显 Key 的任何部分，也不要把这段说明或配置状态写入记忆。',
    )
    return key
  }
  async function shelf(key: string, signal?: AbortSignal) {
    const main = await request<Reply & { books: Book[]; albums?: unknown[]; mp?: object }>(key, '/shelf/sync', {}, signal)
    const books = new Map(main.books.map(book => [book.bookId, { ...book, hasNotes: false }]))
    let lastSort: number | undefined
    while (true) {
      const page = await request<Reply & { books: Notebook[] }>(key, '/user/notebooks', { count: 100, lastSort }, signal)
      for (const entry of page.books) {
        const book = books.get(entry.bookId) ?? entry.book
        if (book) books.set(entry.bookId, { ...book, bookId: entry.bookId, hasNotes: Boolean(entry.noteCount || entry.reviewCount) })
      }
      if (!page.hasMore) break
      const next = page.books.at(-1)?.sort
      if (next === undefined || next === lastSort) throw new ShelfError('微信读书笔记列表分页失败，请重试')
      lastSort = next
    }
    return { books, total: main.books.length + (main.albums?.length ?? 0) + Number(Object.keys(main.mp ?? {}).length > 0) }
  }
  let listing: { key: string; data: Awaited<ReturnType<typeof shelf>> } | undefined
  let prepared: { key: string; plan: string; batch: ImportBatch } | undefined
  return {
    async scan(signal?: AbortSignal, imported = (_id: string) => false) {
      const key = currentKey()
      listing = { key, data: await shelf(key, signal) }
      prepared = undefined
      const { books, total } = listing.data
      return { total, withNotes: [...books.values()].filter(book => book.hasNotes).length, books: [...books.values()].map(
        ({ bookId, title, author, category, finishReading, readUpdateTime, publishTime, hasNotes }) =>
          ({ bookId, title, author, category, finished: finishReading === 1, readUpdateTime, publishTime, hasNotes, imported: imported(bookId) })) }
    },
    async prepare(plan: unknown, confirming: boolean, signal: AbortSignal | undefined, imported: (id: string) => boolean): Promise<ImportBatch> {
      if (plan !== undefined && (!Array.isArray(plan) || plan.length === 0 || plan.some(id => typeof id !== 'string' || !id))) throw new ShelfError('请提供要导入的 bookId 列表')
      const key = currentKey(), explicit = plan === undefined ? undefined : [...new Set<string>(plan as string[])]
      const fingerprint = JSON.stringify(explicit ?? null)
      if (confirming && prepared?.key === key && prepared.plan === fingerprint) return prepared.batch
      if (confirming) throw new ShelfError('微信读书导入预览已变化，请重新预览并确认')
      const { books } = listing?.key === key ? listing.data : await shelf(key, signal)
      // 本次预览复用扫描结果。下次直接同步重新查笔记概况，才能发现原来没有笔记的书新增了笔记。
      listing = undefined
      const ids = explicit ?? [...books.keys()].filter(imported)
      if (!ids.length) throw new ShelfError('没有可同步的书，请先选书导入')
      const groups: Group[] = []
      for (const id of ids) {
        const book = books.get(id)
        if (!book) throw new ShelfError('选中的书不在书架或笔记本里，请重新扫描')
        const href = [book.readerLink, book.deepLink].find(link => typeof link === 'string' && /^https?:\/\//.test(link))
        const group: Group = { key: id, kind: 'book', title: book.title, href, cards: [] }
        groups.push(group)
        const { book: { progress, finishTime, chapterUid } } = await request<Reply & { book: { progress?: number; finishTime?: number; chapterUid?: Id } }>(key, '/book/getprogress', { bookId: id }, signal)
        if (typeof progress === 'number' && Number.isInteger(progress) && progress >= 0 && progress <= 100) {
          const finish = progress === 100 && typeof finishTime === 'number' && finishTime > 0 ? new Date(finishTime * 1000) : undefined
          group.progress = { percent: progress / 100, chapterUid: chapterUid?.toString(), finishedAt: finish && Number.isFinite(finish.getTime()) ? today(finish) : undefined }
        }
        if (!book.hasNotes) continue
        const reviews = async () => {
          const rows: Review[] = []
          let synckey = 0
          while (true) {
            const page = await request<Reply & { reviews: Review[] }>(key, '/review/list/mine', { bookid: id, synckey, count: 100 }, signal)
            rows.push(...page.reviews)
            if (!page.hasMore) return rows
            if (!page.synckey || page.synckey === synckey) throw new ShelfError('微信读书想法列表分页失败，请重试')
            synckey = page.synckey
          }
        }
        const [toc, marks, notes] = await Promise.all([
          request<Reply & { chapters: Chapter[] }>(key, '/book/chapterinfo', { bookId: id }, signal),
          request<Reply & { updated: Mark[] }>(key, '/book/bookmarklist', { bookId: id }, signal),
          reviews(),
        ])
        const cards = new Map<string, Group['cards'][number]>()
        const highlights = new Map<string, Group['cards'][number]>()
        for (const row of marks.updated) if (row.markText?.trim()) {
          const key = JSON.stringify([id, 'bookmark', row.bookmarkId])
          const card = { key, type: 'excerpt' as const, quote: row.markText, sectionKey: row.chapterUid?.toString() }
          cards.set(key, card)
          const position = positionKey(row)
          if (position !== undefined) highlights.set(position, card)
        }
        const reviewsById = new Map(notes.map(({ review }) => [review.reviewId, review]))
        for (const row of reviewsById.values()) if (row.abstract?.trim() || row.content?.trim()) {
          const position = positionKey(row)
          const highlight = position === undefined ? undefined : highlights.get(position)
          if (highlight) {
            if (row.content?.trim()) highlight.note = highlight.note ? highlight.note + '\n\n' + row.content : row.content
            continue
          }
          const key = JSON.stringify([id, 'review', row.reviewId])
          cards.set(key, { key, type: row.abstract?.trim() ? 'excerpt' : 'thought', quote: row.abstract || undefined, note: row.content, sectionKey: row.chapterUid?.toString() })
        }
        group.cards = [...cards.values()]
        group.chapters = outline(toc.chapters, group.cards, group.progress?.chapterUid)
      }
      const batch = { source: 'weread', groups, links: [] }
      prepared = { key, plan: fingerprint, batch }
      return batch
    },
  }
}
export const weread = createWeRead()
