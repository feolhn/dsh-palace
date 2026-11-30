import { createHash } from 'node:crypto'
import { emptyItem, type Card, type Cell } from '../shared/palace.ts'
import { type ImportedLink, Memory } from './memory.ts'
import { firstEmptySlot } from './ops.ts'
import { nowIso, ShelfError, type PalaceStore } from './store.ts'

/** 各来源先转换成同一份导入数据，再由 Core 预览和写入。 */
export interface ImportBatch {
  source: string
  groups: { key: string; title: string; itemId?: string; cards: { key: string; note: string; frontmatter?: string }[] }[]
  links: { from: string; to: string; why: string }[]
}

const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const stableId = (prefix: string, ...key: string[]) => `${prefix}_${digest(key).slice(0, 10)}`

export async function importBatch(store: PalaceStore, memory: Memory, batch: ImportBatch, confirmation?: string) {
  const palace = store.getPalace()
  const cells = new Map(palace.cells.map(cell => [cell.id, cell]))
  const placed = new Map<string, { cell: Cell; card: Card }>()
  for (const cell of palace.cells) {
    if (cell.kind === 'group') continue
    for (const card of store.getItem(cell.id).cards) {
      if (card.importSource?.source === batch.source) placed.set(card.importSource.key, { cell, card })
    }
  }
  const newCells = new Map<string, Cell>()
  const selected = new Map<string, { cell: Cell; card: Card; previous?: Card }>()
  const at = nowIso()
  for (const group of batch.groups) {
    const id = group.itemId ?? stableId('c', batch.source, group.key)
    let target = cells.get(id) ?? newCells.get(id)
    if (group.itemId !== undefined && (target === undefined || target.kind === 'group')) throw new ShelfError('导入目标必须是已有的书或笔记格子')
    for (const input of group.cards) {
      if (selected.has(input.key)) throw new ShelfError(`方案里重复出现：${input.key}`)
      const previous = placed.get(input.key)
      if (previous && group.itemId !== undefined && previous.cell.id !== group.itemId) throw new ShelfError(`已导入的笔记留在原格子：${input.key}`)
      if (previous === undefined && target === undefined) {
        target = { id, kind: 'note', title: group.title, parentId: null, col: 0, row: 0, createdAt: at }
        newCells.set(id, target)
      }
      const content = digest([input.note, input.frontmatter])
      const card: Card = {
        ...(previous?.card ?? { id: stableId('k', batch.source, input.key), type: 'thought', createdAt: at }),
        note: previous?.card.importSource?.digest === content ? previous.card.note : input.note,
        importSource: { source: batch.source, key: input.key, digest: content, frontmatter: input.frontmatter, linkKeys: [] },
      }
      selected.set(input.key, { cell: previous?.cell ?? target!, card, previous: previous?.card })
    }
  }

  const links: (ImportedLink & { fromPath: string; toPath: string })[] = []
  const occurrences = new Map<string, number>()
  for (const link of batch.links) {
    const from = selected.get(link.from)
    const to = selected.get(link.to) ?? placed.get(link.to)
    if (!from || !to || from.cell.id === to.cell.id) continue
    const pair = JSON.stringify([link.from, link.to])
    const occurrence = (occurrences.get(pair) ?? 0) + 1
    occurrences.set(pair, occurrence)
    const sourceKey = digest([batch.source, pair, occurrence, from.cell.id, to.cell.id])
    from.card.importSource!.linkKeys.push(sourceKey)
    links.push({ sourceKey, from: from.cell.id, to: to.cell.id, why: link.why, evidence: [from.card.id, to.card.id], fromPath: link.from, toPath: link.to })
  }

  const changed = [...selected.values()].filter(({ previous, card }) =>
    previous === undefined || previous.importSource?.digest !== card.importSource?.digest
      || JSON.stringify(previous.importSource?.linkKeys) !== JSON.stringify(card.importSource?.linkKeys))
  const { pending, arcs, strands } = memory.previewImportedLinks(
    links.map(({ sourceKey, from, to, why, evidence }) => ({ sourceKey, from, to, why, evidence })),
  )
  const summary = {
    cells: newCells.size, cards: changed.filter(x => !x.previous).length,
    updatedCards: changed.filter(x => x.previous).length, arcs, strands,
  }
  const token = digest([batch, [...selected].map(([key, x]) => [key, x.cell.id, x.previous?.id]), links, pending, summary])
  if (confirmation === undefined) return { preview: true, ...summary, token }
  if (confirmation !== token) throw new ShelfError('笔记、方案或宫殿已变化，请重新预览并确认')
  if (changed.length || newCells.size) {
    await store.mutate(tx => {
      for (const cell of newCells.values()) {
        Object.assign(cell, firstEmptySlot(tx.palace, null))
        tx.palace.cells.push(cell)
        tx.createItem(emptyItem(cell.id, null))
      }
      for (const { cell, card, previous } of changed) {
        const cards = tx.item(cell.id).cards
        const index = previous === undefined ? -1 : cards.findIndex(value => value.id === previous.id)
        if (index === -1) cards.push(card)
        else cards[index] = card
      }
    })
  }
  memory.addImportedLinks(pending)
  const active = new Set(memory.validLinks().map(link => link.sourceKey))
  const pairs = new Map<string, { from: string; to: string; fromPath: string; toPath: string; evidence: string[] }>()
  for (const { sourceKey, from, to, fromPath, toPath, evidence } of links) {
    if (active.has(sourceKey)) pairs.set([from, to].sort().join(':'), { from, to, fromPath, toPath, evidence })
    if (pairs.size === 20) break
  }
  return { preview: false, ...summary, links: [...pairs.values()] }
}
