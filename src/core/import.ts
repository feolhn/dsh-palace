import { createHash } from 'node:crypto'
import { emptyItem, type Card, type Cell, type Chapter, type OutlineInput } from '../shared/palace.ts'
import { type ImportedLink, Memory } from './memory.ts'
import { buildChapters, firstEmptySlot } from './ops.ts'
import { nowIso, ShelfError, type PalaceStore } from './store.ts'

/** 各来源先转换成同一份导入数据，再由 Core 预览和写入。 */
export interface ImportBatch {
  source: string
  groups: {
    key: string; title: string; itemId?: string; kind?: 'book' | 'note'; href?: string; chapters?: OutlineInput[]
    progress?: { percent: number; finishedAt?: string; chapterUid?: string }
    cards: { key: string; note?: string; frontmatter?: string; type?: 'thought' | 'excerpt'; quote?: string; sectionKey?: string }[]
  }[]
  links: { from: string; to: string; why: string }[]
}

const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export const stableId = (prefix: string, ...key: string[]) => `${prefix}_${digest(key).slice(0, 10)}`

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
  const outlines = new Map<string, Chapter[]>()
  const progress: { bookId: string; title: string; percent: number; finished: boolean; markRead: number }[] = []
  const progressWrites = new Map<string, { percent: number; finishedAt?: string; loc: string; mark: number[] }>()
  const selected = new Map<string, { cell: Cell; card: Card; previous?: Card; sectionKey?: string }>()
  const at = nowIso()
  for (const group of batch.groups) {
    const id = group.itemId ?? stableId('c', batch.source, group.key)
    let target = cells.get(id) ?? newCells.get(id)
    if (group.itemId !== undefined && (target === undefined || target.kind === 'group')) throw new ShelfError('导入目标必须是已有的书或笔记格子')
    if (target === undefined && (group.kind === 'book' || group.cards.some(card => !placed.has(card.key)))) {
      target = { id, kind: group.kind ?? 'note', title: group.title, href: group.href, parentId: null, col: 0, row: 0, createdAt: at }
      newCells.set(id, target)
    }
    if (target && group.chapters?.length && (newCells.has(id) || store.getItem(id).chapters.length === 0)) outlines.set(id, buildChapters(group.chapters))
    if (target?.kind === 'book' && group.progress) {
      const { percent, finishedAt, chapterUid } = group.progress
      const item = newCells.has(id) ? undefined : store.getItem(id)
      const sections = (outlines.get(id) ?? item?.chapters ?? []).flatMap(chapter => chapter.sections)
      const current = chapterUid === undefined ? -1 : sections.findIndex(section => section.loc === chapterUid)
      const mark = sections.slice(0, Math.max(0, current)).flatMap((section, index) => section.done ? [] : [index])
      const loc = current < 0 ? '' : 'weread:' + chapterUid
      progress.push({ bookId: group.key, title: target.title, percent: Math.round(percent * 100), finished: (finishedAt ?? item?.finishedAt) !== undefined, markRead: mark.length })
      if (mark.length || item?.position?.loc !== loc || item.position.percent !== percent || (finishedAt !== undefined && item.finishedAt !== finishedAt)) {
        progressWrites.set(id, { percent, finishedAt, loc, mark })
      }
    }
    for (const input of group.cards) {
      if (selected.has(input.key)) throw new ShelfError(`方案里重复出现：${input.key}`)
      const previous = placed.get(input.key)
      if (previous && group.itemId !== undefined && previous.cell.id !== group.itemId) throw new ShelfError(`已导入的笔记留在原格子：${input.key}`)
      const content = digest(input.type === undefined ? [input.note, input.frontmatter] : [input.type, input.note, input.quote, input.sectionKey])
      const card: Card = {
        ...(previous?.card ?? { id: stableId('k', batch.source, input.key), type: 'thought', createdAt: at }),
        ...(input.type !== undefined ? { type: input.type, quote: input.quote } : {}),
        note: previous?.card.importSource?.digest === content ? previous.card.note : input.note,
        importSource: { source: batch.source, key: input.key, digest: content, frontmatter: input.frontmatter },
      }
      selected.set(input.key, { cell: previous?.cell ?? target!, card, previous: previous?.card, sectionKey: input.sectionKey })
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
    links.push({ sourceKey, from: from.cell.id, to: to.cell.id, why: link.why, evidence: [from.card.id, to.card.id], fromPath: link.from, toPath: link.to })
  }

  const changed = [...selected.values()].filter(({ previous, card }) =>
    previous?.importSource?.digest !== card.importSource?.digest)
  const { pending, arcs, strands } = memory.previewImportedLinks(
    links.map(({ sourceKey, from, to, why, evidence }) => ({ sourceKey, from, to, why, evidence })),
  )
  const summary = {
    cells: newCells.size, cards: changed.filter(x => !x.previous).length,
    updatedCards: changed.filter(x => x.previous).length, arcs, strands,
    ...(progress.length ? { progress } : {}),
  }
  const token = digest([batch, [...selected].map(([key, x]) => [key, x.cell.id, x.previous?.id]), links, pending, [...outlines.keys()], [...progressWrites], summary])
  if (confirmation === undefined) return { preview: true, ...summary, token }
  if (confirmation !== token) throw new ShelfError('笔记、方案或宫殿已变化，请重新预览并确认')
  if (changed.length || newCells.size || outlines.size || progressWrites.size) {
    await store.mutate(tx => {
      for (const cell of newCells.values()) {
        Object.assign(cell, firstEmptySlot(tx.palace, null))
        tx.palace.cells.push(cell)
        tx.createItem(emptyItem(cell.id, null))
      }
      for (const [id, chapters] of outlines) tx.item(id).chapters = chapters
      for (const [id, { percent, finishedAt, loc, mark }] of progressWrites) {
        const item = tx.item(id)
        item.position = { loc, percent }
        if (finishedAt !== undefined) item.finishedAt = finishedAt
        const sections = item.chapters.flatMap(chapter => chapter.sections)
        for (const index of mark) {
          const section = sections[index]
          if (section && !section.done) Object.assign(section, { done: true, doneAt: at })
        }
      }
      for (const { cell, card, previous, sectionKey } of changed) {
        const item = tx.item(cell.id)
        if (sectionKey !== undefined) card.sectionId = item.chapters.flatMap(chapter => chapter.sections).find(section => section.loc === sectionKey)?.id
        const { cards } = item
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
