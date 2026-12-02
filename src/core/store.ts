/**
 * v0.2 存储：palace.json（宫殿布局）+ items/<id>.json（每个格子的内容）+ images/。
 * 规则见 docs/CONTRACT.md §1：
 * - 所有修改走 mutate()，同步执行（不会交错）；每个文件原子写入（先写临时文件再改名）
 * - 用户手改了文件：按修改时间和大小重新读；解析失败就继续用内存里的版本，并拒绝写入，不覆盖用户的文件
 * - 认不出的字段原样保留（读进来的对象直接修改，不重建）
 */
import { randomBytes } from 'node:crypto'
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { emptyItem, emptyPalace, SCHEMA, summaryOf, today, type CellSummary, type Item, type Palace, type PalaceCanvas } from '../shared/palace.ts'

/** 用户可读的业务错误（路由返回 400，工具把 message 返回给 AI）。 */
export class ShelfError extends Error {}

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(5).toString('hex')}`
}

export function nowIso(): string {
  return new Date().toISOString()
}

const CELL_ID = /^c_[0-9a-f]{10}$/
const KINDS = new Set(['book', 'note', 'group'])

/** 格子 id 也是文件名，必须严格校验，防止路径穿越。 */
export function assertCellId(id: unknown): asserts id is string {
  if (typeof id !== 'string' || !CELL_ID.test(id)) throw new ShelfError('格子 id 无效')
}

function schemaOf(data: { schema?: number } | null | undefined): number {
  return typeof data?.schema === 'number' && data.schema > SCHEMA ? data.schema : SCHEMA
}

function parsePalace(data: Partial<Palace>): Palace {
  if (data === null || typeof data !== 'object' || !Array.isArray(data.cells)) throw new Error('缺少 cells 数组')
  for (const c of data.cells) {
    if (typeof c?.id !== 'string' || !Number.isSafeInteger(c.col) || !Number.isSafeInteger(c.row)
      || (typeof c.sample !== 'string' && (!KINDS.has(c.kind) || typeof c.title !== 'string'))) {
      throw new Error(`格子格式有误：${JSON.stringify(c)?.slice(0, 80)}`)
    }
    if (c.parentId === undefined) c.parentId = null
    if (c.sample !== undefined) {
      if (typeof c.sample !== 'string' || typeof c.createdAt !== 'string') throw new Error('示例指针格式有误')
      // 分组指针保留 kind；其他示例用 note 占位，展示类型和标题由客户端模板决定。
      c.kind = c.sample === 'group' && c.kind === 'group' ? 'group' : 'note'
      c.title = ''
    }
  }
  return { ...data, schema: schemaOf(data), cells: data.cells }
}

function parseItem(data: Partial<Item>, id: string): Item {
  if (data === null || typeof data !== 'object') throw new Error('不是 JSON 对象')
  // 缺省可以补成空数组；但写了却不是数组，说明文件被改坏了，不能当成空内容写回去
  for (const key of ['chapters', 'cards', 'inspirations'] as const) {
    if (data[key] !== undefined && !Array.isArray(data[key])) throw new Error(`${key} 应为数组`)
  }
  for (const c of data.chapters ?? []) {
    if (typeof c?.id !== 'string' || !Array.isArray(c.sections)) throw new Error('章格式有误')
    for (const sec of c.sections) if (typeof sec?.id !== 'string' || typeof sec.done !== 'boolean') throw new Error('节格式有误')
  }
  for (const k of data.cards ?? []) if (typeof k?.id !== 'string' || typeof k.type !== 'string') throw new Error('卡片格式有误')
  for (const i of data.inspirations ?? []) if (typeof i?.id !== 'string') throw new Error('灵感格式有误')
  if (data.source !== undefined && data.source !== null && typeof data.source !== 'object') throw new Error('source 格式有误')
  return {
    ...emptyItem(id), ...data, schema: schemaOf(data), id,
    chapters: data.chapters ?? [], cards: data.cards ?? [], inspirations: data.inspirations ?? [],
  }
}

function canvasOf({ cells, ...palace }: Palace): PalaceCanvas {
  return { ...palace, cells: cells.map(cell => {
    if (cell.sample === undefined) return cell
    const { id, parentId, col, row, sample, createdAt } = cell
    return { id, parentId, col, row, sample, createdAt, ...(cell.kind === 'group' ? { kind: 'group' as const } : {}) }
  }) }
}

/** 文件「版本」：修改时间 + 大小。只看修改时间的话，同一时刻的两次改动会被漏掉。 */
function stamp(file: string): string {
  const st = statSync(file)
  return `${st.mtimeMs}:${st.size}`
}

function writeAtomic(file: string, data: unknown): string {
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8')
  renameSync(tmp, file)
  return stamp(file)
}

interface Cached<T> {
  value: T
  stamp: string
  /** 磁盘上的文件解析失败：值是上一次的好版本，不能写入。 */
  broken: boolean
  /** 即使内容不兼容、高版本的 schema 也要保留，以便拒绝写入。 */
  schema?: number
}

/** 一次修改里能用的东西。都是副本，fn 抛错就什么都不写。 */
export interface Tx {
  palace: Palace
  /** 读一个格子的内容（副本，直接改）。 */
  item(id: string): Item
  createItem(item: Item): void
  /** 提交时删除 items/<id>.json。 */
  deleteItem(id: string): void
  /** 提交成功后删除的卡片原图。 */
  deleteImage(name: string): void
}

export class PalaceStore {
  readonly dir: string
  readonly itemsDir: string
  readonly imagesDir: string
  private readonly palaceFile: string
  private palace: Cached<Palace> = { value: emptyPalace(), stamp: '', broken: false }
  private readonly items = new Map<string, Cached<Item>>()
  /** 每次写入 +1，前端轮询它判断是否需要刷新。 */
  rev = 1

  constructor(dir: string, { create = true } = {}) {
    this.dir = dir
    this.itemsDir = join(dir, 'items')
    this.imagesDir = join(dir, 'images')
    this.palaceFile = join(dir, 'palace.json')
    if (create) {
      mkdirSync(this.itemsDir, { recursive: true })
      mkdirSync(this.imagesDir, { recursive: true })
    }
    const state = this.refreshPalace()
    if (!create && (state.stamp === '' || state.broken)) throw new ShelfError(`无法读取 ${this.palaceFile}`)
  }

  // ---------- 读 ----------

  private refreshPalace(): Cached<Palace> {
    if (!existsSync(this.palaceFile)) {
      // 用户删掉了文件（包括改坏后按提示删掉）：按空宫殿处理
      if (this.palace.stamp !== '') { this.palace = { value: emptyPalace(), stamp: '', broken: false }; this.rev += 1 }
      return this.palace
    }
    const mtime = stamp(this.palaceFile)
    if (mtime === this.palace.stamp) return this.palace
    let schema = this.palace.schema
    try {
      const data = JSON.parse(readFileSync(this.palaceFile, 'utf8')) as Partial<Palace>
      schema = schemaOf(data)
      this.palace = { value: parsePalace(data), stamp: mtime, broken: false, schema }
    } catch (error) {
      console.warn('[dsh-palace] palace.json 解析失败，继续使用内存中的数据', error)
      this.palace = { ...this.palace, stamp: mtime, broken: true, schema }
    }
    this.rev += 1
    return this.palace
  }

  private refreshItem(id: string): Cached<Item> {
    assertCellId(id)
    const file = join(this.itemsDir, `${id}.json`)
    const cached = this.items.get(id)
    if (!existsSync(file)) {
      // 文件不在：按空内容读（CONTRACT §1），丢掉旧缓存和 broken 状态
      if (cached !== undefined) { this.items.delete(id); this.rev += 1 }
      return { value: emptyItem(id), stamp: '', broken: false }
    }
    const mtime = stamp(file)
    if (cached !== undefined && cached.stamp === mtime) return cached
    let next: Cached<Item>
    let schema = cached?.schema
    try {
      const data = JSON.parse(readFileSync(file, 'utf8')) as Partial<Item>
      schema = schemaOf(data)
      next = { value: parseItem(data, id), stamp: mtime, broken: false, schema }
    } catch (error) {
      console.warn(`[dsh-palace] items/${id}.json 解析失败`, error)
      next = { value: cached?.value ?? emptyItem(id), stamp: mtime, broken: true, schema }
    }
    if (cached !== undefined) this.rev += 1
    this.items.set(id, next)
    return next
  }

  /** Core 逻辑和 AI 的格子列表，示例由此统一过滤。 */
  getPalace(): Palace {
    const palace = this.refreshPalace().value
    return { ...palace, cells: palace.cells.filter(cell => cell.sample === undefined) }
  }

  /** 画布需要包含示例指针，由客户端补上展示内容。 */
  getCanvas(): PalaceCanvas {
    return canvasOf(this.refreshPalace().value)
  }

  assertRealCell(id: unknown): void {
    if (this.refreshPalace().value.cells.some(cell => cell.id === id && cell.sample !== undefined)) {
      throw new ShelfError('这是示例，先转化成你自己的格子')
    }
  }

  getItem(id: string): Item {
    this.assertRealCell(id)
    return this.refreshItem(id).value
  }

  /** 检查 palace.json 和所有格子的 item 文件有没有被手动改过（改了 rev 会变）。前端轮询 rev 时调用。 */
  checkDisk(): number {
    for (const cell of this.getPalace().cells) if (cell.kind !== 'group') this.refreshItem(cell.id)
    return this.rev
  }

  /** 每个书 / 笔记格子的进度摘要。 */
  summaries(): Record<string, CellSummary> {
    const out: Record<string, CellSummary> = {}
    for (const cell of this.getPalace().cells) {
      if (cell.kind === 'group') continue
      out[cell.id] = summaryOf(this.getItem(cell.id))
    }
    return out
  }

  // ---------- 写 ----------

  snapshotBeforeWrite(): void {
    const name = '.snapshots'
    const root = join(this.dir, name), target = join(root, today())
    try {
      const state = lstatSync(root, { throwIfNoEntry: false })
      if (state && !state.isDirectory()) throw new Error('快照路径不是普通目录')
      if (existsSync(target)) return
      mkdirSync(root, { recursive: true })
      const temp = mkdtempSync(join(root, '.partial-'))
      try {
        for (const file of readdirSync(this.dir)) {
          if (file !== name) cpSync(join(this.dir, file), join(temp, file), { recursive: true, verbatimSymlinks: true })
        }
        if (!existsSync(target)) renameSync(temp, target)
      } finally { rmSync(temp, { recursive: true, force: true }) }
      const days = readdirSync(root, { withFileTypes: true })
        .filter(entry => entry.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(entry.name)).map(entry => entry.name)
      for (const old of days.sort().slice(0, -3)) rmSync(join(root, old), { recursive: true, force: true })
    } catch (error) { console.warn('[dsh-palace] 每日快照失败，继续写入', error) }
  }

  /** 格子、记忆和图片共用同一条只读边界。 */
  assertWritable(): void {
    const palace = this.refreshPalace()
    this.assertSupportedSchema(palace, 'palace.json')
    for (const cell of palace.value.cells) {
      if (cell.sample !== undefined || cell.kind === 'group' || !CELL_ID.test(cell.id)) continue
      this.assertSupportedSchema(this.refreshItem(cell.id), `items/${cell.id}.json`)
    }
  }

  private assertSupportedSchema(state: Cached<Palace | Item>, file: string): void {
    if ((state.schema ?? SCHEMA) > SCHEMA) throw new ShelfError(`${file} 的数据版本较新，请升级插件`)
  }

  /**
   * 执行一次修改。fn 抛错则不落盘。
   *
   * fn 必须是同步的：同一进程里的其他修改不会交错。需要等待的事（读 PDF、联网）在调用 mutate 之前做完。
   * 外部程序（编辑器、另一个进程）的写入挡不住，所以写回前再核对一次文件版本，变了就拒绝，不覆盖。
   *
   * 写入顺序见 CONTRACT §1：先写 item，再写 palace，最后删文件。删除失败只警告，不影响已经提交的结果。
   */
  mutate<T>(fn: (tx: Tx) => T): Promise<T> {
    try {
      return Promise.resolve(this.commit(fn))
    } catch (error) {
      return Promise.reject(error)
    }
  }

  private commit<T>(fn: (tx: Tx) => T): T {
    this.assertWritable()
    const palaceState = this.palace
    if (palaceState.broken) throw new ShelfError('palace.json 格式有误：请先修好或删掉这个文件，再继续操作')
    const palace = structuredClone(palaceState.value)
    const touched = new Map<string, { item: Item | null; before: string; stamp: string }>()
    const images: string[] = []
    const tx: Tx = {
      palace,
      item: (id) => {
        this.assertRealCell(id)
        const hit = touched.get(id)
        if (hit !== undefined) {
          if (hit.item === null) throw new ShelfError('格子已删除')
          return hit.item
        }
        const state = this.refreshItem(id)
        this.assertSupportedSchema(state, `items/${id}.json`)
        if (state.broken) throw new ShelfError(`items/${id}.json 格式有误：请先修好或删掉这个文件`)
        const item = structuredClone(state.value)
        touched.set(id, { item, before: JSON.stringify(state.value), stamp: state.stamp })
        return item
      },
      createItem: (item) => {
        this.assertSupportedSchema(this.refreshItem(item.id), `items/${item.id}.json`)
        touched.set(item.id, { item, before: '', stamp: '' })
      },
      deleteItem: (id) => {
        this.assertSupportedSchema(this.refreshItem(id), `items/${id}.json`)
        touched.set(id, { item: null, before: '', stamp: '' })
      },
      deleteImage: (name) => { images.push(name) },
    }
    const result = fn(tx)
    if (result instanceof Promise) throw new Error('mutate 的回调必须是同步的')

    const palaceChanged = JSON.stringify(palace) !== JSON.stringify(palaceState.value)
    const writes = [...touched].filter(([, { item, before }]) => item === null || JSON.stringify(item) !== before)
    if (palaceChanged || writes.length > 0 || images.length > 0) this.snapshotBeforeWrite()

    // 写之前核对：读取之后文件被外部改过，就拒绝提交，不覆盖别人的改动
    const changed = (file: string, was: string) => (existsSync(file) ? stamp(file) : '') !== was
    if (changed(this.palaceFile, palaceState.stamp)) throw new ShelfError('palace.json 刚被其他程序修改过，请重试')
    for (const [id, t] of touched) {
      if (t.before !== '' && changed(join(this.itemsDir, `${id}.json`), t.stamp)) throw new ShelfError(`items/${id}.json 刚被其他程序修改过，请重试`)
    }

    for (const [id, { item }] of writes) {
      if (item === null) continue
      if (!existsSync(this.itemsDir)) mkdirSync(this.itemsDir, { recursive: true })
      const st = writeAtomic(join(this.itemsDir, `${id}.json`), item)
      this.items.set(id, { value: item, stamp: st, broken: false })
    }
    if (palaceChanged) {
      const st = writeAtomic(this.palaceFile, canvasOf(palace))
      this.palace = { value: palace, stamp: st, broken: false }
    }
    this.rev += 1

    // 以下是提交后的清理：失败只多占空间，不能让已经成功的修改报错
    const cleanup = (what: string, run: () => void) => {
      try { run() } catch (error) { console.warn(`[dsh-palace] 清理 ${what} 失败，已忽略`, error) }
    }
    for (const [id, { item }] of touched) {
      if (item !== null) continue
      this.items.delete(id)
      cleanup(`items/${id}.json`, () => rmSync(join(this.itemsDir, `${id}.json`), { force: true }))
    }
    for (const name of images) {
      if (/^[\w.-]+$/.test(name)) cleanup(`images/${name}`, () => rmSync(join(this.imagesDir, name), { force: true }))
    }
    return result
  }
}
