import { randomUUID } from 'node:crypto'
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Cell, Item, Palace } from '../shared/palace.ts'
import { firstEmptySlot, removeSamples } from './ops.ts'
import { assertCellId, newId, nowIso, ShelfError, type PalaceStore, type Tx } from './store.ts'

export { sampleLanguage } from '../shared/palace.ts'

function sampleDir(lang: unknown): string {
  if (lang !== 'zh' && lang !== 'en') throw new ShelfError('未知的示例语言')
  const built = new URL('../vendor/samples/', import.meta.url)
  const root = existsSync(built) ? built : new URL('../../vendor/samples/', import.meta.url)
  return fileURLToPath(new URL(`${lang}/`, root))
}

function samplePalace(dir: string): Palace {
  return JSON.parse(readFileSync(join(dir, 'palace.json'), 'utf8')) as Palace
}

export function listSamples(lang: unknown): Pick<Cell, 'id' | 'title'>[] {
  return samplePalace(sampleDir(lang)).cells.filter(c => c.parentId === null).map(({ id, title }) => ({ id, title }))
}

export function seedSamples(store: PalaceStore, lang: unknown, selected?: unknown): Promise<void> {
  return store.mutate(tx => copySamples(store, tx, lang, selected))
}

export function recallAll(store: PalaceStore, lang: unknown): Promise<void> {
  return store.mutate(tx => {
    if (!tx.palace.cells.some(cell => cell.sample)) copySamples(store, tx, lang)
  })
}

type SampleUndo = { token: string; rev: number; cells: Cell[]; items: Item[]; images: Map<string, Buffer> }
const lastSwitch = new WeakMap<PalaceStore, SampleUndo>()

export async function reseedSamples(store: PalaceStore, lang: unknown): Promise<{ undoToken: string }> {
  const previous = await store.mutate(tx => {
    const cells = structuredClone(tx.palace.cells)
    const items = cells.filter(cell => cell.sample && cell.kind !== 'group').map(cell => structuredClone(tx.item(cell.id)))
    const images = new Map<string, Buffer>()
    for (const { cards } of items) for (const { image } of cards) {
      if (!image || !/^[\w-][\w.-]*$/.test(image) || images.has(image)) continue
      try { images.set(image, readFileSync(join(store.imagesDir, image))) }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
    }
    removeSamples(tx)
    copySamples(store, tx, lang)
    return { token: randomUUID(), rev: store.rev + 1, cells, items, images }
  })
  lastSwitch.set(store, previous)
  return { undoToken: previous.token }
}

export async function undoReseedSamples(store: PalaceStore, token: unknown): Promise<void> {
  const previous = lastSwitch.get(store)
  if (!previous) throw new ShelfError('没有可用的撤销记录，可能已经撤销或宿主已重启')
  if (previous.token !== token) throw new ShelfError('撤销记录已失效，只能撤销最近一次语言切换')
  if (previous.rev !== store.checkDisk()) throw new ShelfError('宫殿已变化，无法撤销这次语言切换')
  await store.mutate(tx => {
    if (previous.rev !== store.rev) throw new ShelfError('宫殿已变化，无法撤销这次语言切换')
    removeSamples(tx)
    tx.palace.cells = previous.cells
    for (const item of previous.items) tx.createItem(item)
    for (const [name, data] of previous.images) {
      const file = join(store.imagesDir, name)
      if (!existsSync(file)) writeFileSync(file, data, { flag: 'wx' })
    }
  })
  lastSwitch.delete(store)
}

function copySamples(store: PalaceStore, tx: Tx, lang: unknown, selected?: unknown): void {
  const dir = sampleDir(lang)
  const palace = samplePalace(dir)
  const roots = palace.cells.filter(c => c.parentId === null)
  const root = selected === undefined ? undefined : roots.find(c => c.id === selected)
  if (selected !== undefined && !root) throw new ShelfError('示例不存在')
  const cells = root ? palace.cells.filter(c => c.id === root.id || c.parentId === root.id) : palace.cells
  const ids = new Map(cells.map(c => [c.id, newId('c')]))
  const destination = resolve(store.dir, 'assets', 'samples', basename(dir))
  const placed = tx.palace.cells.filter(c => c.parentId === null)
  const slot = firstEmptySlot(tx.palace, null)
  const shift = placed.length === 0 ? 0 : Math.max(...placed.map(c => c.row)) - Math.min(...roots.map(c => c.row)) + 1
  const createdAt = nowIso()
  for (const c of cells) {
    assertCellId(c.id)
    const id = ids.get(c.id)!
    const position = c.parentId !== null ? { col: c.col, row: c.row } : root ? slot : { col: c.col, row: c.row + shift }
    tx.palace.cells.push({ ...c, ...position, id, parentId: c.parentId === null ? null : ids.get(c.parentId)!, createdAt, sample: true })
    if (c.kind === 'group') continue
    const item = JSON.parse(readFileSync(join(dir, 'items', `${c.id}.json`), 'utf8')) as Item
    if (item.source && item.source.type !== 'video') {
      const file = basename(item.source.path)
      mkdirSync(destination, { recursive: true })
      const target = join(destination, file)
      try { copyFileSync(join(dir, 'assets', file), target, constants.COPYFILE_EXCL) } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      }
      item.source.path = target
    }
    for (const card of item.cards) {
      if (!card.image) continue
      const file = basename(card.image)
      const name = newId('img') + extname(file)
      copyFileSync(join(dir, '..', 'images', file), join(store.imagesDir, name), constants.COPYFILE_EXCL)
      card.image = name
    }
    tx.createItem({ ...item, id })
  }
}
