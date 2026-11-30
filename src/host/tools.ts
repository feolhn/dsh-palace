/** DeepSeek Harness 的工具注册和对话默认值。 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import { Memory } from '../core/memory.ts'
import type { PalaceStore } from '../core/store.ts'
import { createPalaceTools } from '../core/tools.ts'
import { addBook, saveImage } from './books.ts'
import { readPageTexts, SCANNED_THRESHOLD } from './pdf.ts'
import type { ActiveItems } from './routes.ts'

const stringOut = {
  schema: { type: 'string' as const },
  render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }],
}

export function createTools(store: PalaceStore, active: ActiveItems, memory = new Memory(store)) {
  // 顺手维护的提示：每个对话、每格、每种提示只说一次，免得用户只想记张卡片时 AI 去大扫除
  const nudged = new Set<string>()
  const nudge = (exec: { agent?: { id: string } }, id: string, kind: 'wiki' | 'link'): string => {
    const key = `${exec.agent?.id ?? ''}:${id}:${kind}`
    if (nudged.has(key)) return ''
    if (kind === 'wiki') {
      const debt = memory.debt(id)
      if (debt < 3) return ''
      nudged.add(key)
      return `\n（提示：这一格的 wiki 之后新增了 ${debt} 条卡片 / 灵感，聊完方便时用 palace_wiki_write 更新；不用打断用户。）`
    }
    nudged.add(key)
    return '\n（提示：如果这条和宫殿里别的格子有关——同一个念头、主题或疑问——可以向用户提出联系，得到认可后再用 palace_link 连电弧。）'
  }
  const activeOf = (exec: { agent?: { id: string } }) => (exec.agent ? active.get(exec.agent.id) : undefined)

  return createPalaceTools(store, memory, {
    addBook: (args, signal) => addBook(store, args, signal),
    readPageTexts,
    scannedThreshold: SCANNED_THRESHOLD,
    saveImage: ref => saveImage(store, ref),
  }).map(({ execute, ...definition }) => defineTool({
    ...definition,
    output: stringOut,
    async execute(args, exec) {
      const highlightId = activeOf(exec)
      if (definition.name === 'palace_add_card' || definition.name === 'palace_add_inspiration') {
        const id = typeof args.item_id === 'string' && args.item_id !== '' ? args.item_id : highlightId
        if (id === undefined) return '操作失败：不知道记到哪个格子：用户没有打开格子。请先用 palace_overview 查看后指定 item_id，或请用户在右侧 Memory Palace 打开对应的书。'
        args = { ...args, item_id: id }
      }
      return execute(args, {
        signal: exec.signal,
        highlightId,
        attribution: { sessionId: exec.agent?.id },
        nudge: (id, kind) => nudge(exec, id, kind),
      })
    },
  }))
}
