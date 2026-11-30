/** DeepSeek Harness 的工具注册和对话默认值。 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import { Memory } from '../../core/memory.ts'
import type { PalaceStore } from '../../core/store.ts'
import { createObsidianTools, createPalaceTools, createWeReadTools } from '../../core/tools.ts'
import { addBook, saveImage } from '../books.ts'
import { obsidian } from '../obsidian.ts'
import { weread } from '../weread.ts'
import { readPageTexts, SCANNED_THRESHOLD } from '../pdf.ts'
import type { ActiveItems } from '../routes.ts'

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
    return '\n（提示：如果这条和宫殿里别的格子有关——同一个念头、主题或疑问——可以用 palace_link 连一条电弧。）'
  }
  const activeOf = (exec: { agent?: { id: string } }) => (exec.agent ? active.get(exec.agent.id) : undefined)

  const shared = createPalaceTools(store, memory, {
    addBook: (args, signal) => addBook(store, args, signal),
    readPageTexts,
    scannedThreshold: SCANNED_THRESHOLD,
    scannedPageHelp: '否则请用户在右侧笔记本里重新勾选这些页（会把页面图片发到对话）。',
    videoHelp: '视频链接按平台处理：B 站（带 BV 号或 b23.tv 短链）直接传 url，会自动读出分 P / 合集和每一集的链接，title 可不填；'
      + 'YouTube：传 url 和视频或播放列表的标题；其他平台（Netflix、爱奇艺、芒果 TV、腾讯视频、课程网站……）：从链接和用户的话认出作品，title 用作品的正式名，传 url。'
      + '这两类建好后先停下：告诉用户已经放进来了，问要不要上网查分集和每一集的链接（要花一两分钟）；用户在原话里已经要了目录就直接查。'
      + '查的时候分季就一季一章，用 palace_set_outline 写入（每集尽量带 url）；连载中的只写已经查实的集数，查不到链接就只写标题。'
      + '同样的规矩适用于任何要花时间的补全（上网查目录、读很多页……）：先建格子，再问用户；几秒内就能完成的（B 站接口、PDF 书签、EPUB 目录）照旧自动做。'
      + '没有原文、也不需要按集打勾的（比如只是想聊一部剧），用 kind=note。',
    imageHelp: 'image 填对话里图片的本地只读路径（图片说明中的 read-only path），没有路径就填附件 id（sha256:...）。',
    imageDescription: '截图的本地路径或附件 id',
    currentItem: true,
    wikiReadHelp: '当前格子和 me 已经在对话背景里，读别的格子时才需要调用。',
    saveImage: ref => saveImage(store, ref),
  })
  return [...shared, ...createObsidianTools(store, memory, obsidian), ...createWeReadTools(store, memory, weread)].map(({ execute, ...definition }) => defineTool({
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
