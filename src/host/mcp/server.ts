// MCP 只负责注册、校验和回传，工具逻辑共用 Core。
import { isAbsolute } from 'node:path'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError, type Tool } from '@modelcontextprotocol/sdk/types.js'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv'
import { Memory } from '../../core/memory.ts'
import { createContextTool, createObsidianTools, createOpenTool, createPalaceTools, createWeReadTools } from '../../core/tools.ts'
import type { PalaceStore } from '../../core/store.ts'
import { addBook, saveImage } from '../books.ts'
import { obsidian } from '../obsidian.ts'
import { weread } from '../weread.ts'
import { readPageTexts, SCANNED_THRESHOLD } from '../pdf.ts'

const destructive = new Set(['palace_remove', 'palace_unlink'])
const reads = new Set(['palace_overview', 'palace_read', 'palace_wiki_read', 'palace_context', 'palace_open', 'palace_scan_obsidian', 'palace_scan_weread'])

// Core 使用字段上的 required 布尔值，MCP 使用对象上的 required 名单；嵌套目录也要转换。
function jsonSchema(value: unknown): Record<string, any> {
  const { required, properties, items, ...schema } = value as Record<string, any>
  if (Array.isArray(required)) schema.required = required
  if (properties) {
    schema.properties = Object.fromEntries(Object.entries(properties).map(([key, field]) => [key, jsonSchema(field)]))
    schema.required = Object.entries(properties).filter(([, field]) => (field as { required?: boolean }).required === true).map(([key]) => key)
  }
  if (items) schema.items = jsonSchema(items)
  return schema
}

const instructions = 'Memory Palace 是用户本机的知识与记忆库。仅在用户谈到宫殿或其中内容时使用。'
  + '开始宫殿话题时先调用 palace_context，已知格子 id 就传 item_id；切换格子时重新读取。不要假定背景已自动注入。'
  + '操作前用 palace_overview 核实格子 id，写卡片和灵感必须显式传 item_id。'
  + '只记用户表达过的事实和想法，不把 AI 的推测记成用户观点；更新记忆前先读旧页，保留仍然有效的信息。'
  + '用户要求保存对话时用 palace_add_inspiration，必要时更新格子记忆；纯功能操作不强行更新记忆。'
  + '删除前说明目标及卡片、灵感数量并取得用户明确同意。网页由 palace_open 返回，聊天仍在 Codex 中进行。'

export function createServer(store: PalaceStore, webUrl: string): Server {
  const memory = new Memory(store)
  const shared = createPalaceTools(store, memory, {
    addBook: (args, signal) => addBook(store, args, signal, { readVideo: false }),
    readPageTexts,
    scannedThreshold: SCANNED_THRESHOLD,
    scannedPageHelp: '否则请读取本机 PDF 对应页的图片，或请用户把这些页的截图附到 Codex 对话。',
    videoHelp: '视频填 url 和正式作品名 title，先保存链接。',
    imageHelp: 'image 填本机图片的绝对路径。',
    imageDescription: '截图的本机绝对路径',
    currentItem: false,
    wikiReadHelp: '需要背景时先调用 palace_context；更新记忆前先读取旧页。',
    saveImage: ref => typeof ref === 'string' && isAbsolute(ref) ? saveImage(store, ref) : undefined,
  })
  const validator = new AjvJsonSchemaValidator()
  const context = createContextTool(memory, '开始宫殿话题或切换格子时先调用；记忆不会自动注入 Codex 对话。')
  const tools = new Map([...shared, ...createObsidianTools(store, memory, obsidian), ...createWeReadTools(store, memory, weread), context, createOpenTool(webUrl)].map(({ name, description, parameters, execute }) => {
    const inputSchema = jsonSchema({ type: 'object', properties: parameters, additionalProperties: false }) as Tool['inputSchema']
    const tool = { name, description, inputSchema, annotations: { readOnlyHint: reads.has(name), destructiveHint: destructive.has(name) } }
    return [name, { tool, execute, validate: validator.getValidator<Record<string, unknown>>(inputSchema) }] as const
  }))

  const server = new Server({ name: 'dsh-palace', version: '1.0.0' }, { capabilities: { tools: {} }, jsonSchemaValidator: validator, instructions })
  server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: [...tools.values()].map(({ tool }) => tool) }))
  server.setRequestHandler(CallToolRequestSchema, async ({ params }, { signal }) => {
    const entry = tools.get(params.name)
    if (!entry) throw new McpError(ErrorCode.InvalidParams, '未知工具')
    const args = entry.validate(params.arguments ?? {})
    if (!args.valid) throw new McpError(ErrorCode.InvalidParams, args.errorMessage)
    let text = await entry.execute(args.data, { signal })
    if (/^操作失败：(?:palace\.json|items\/[^\n]+\.json) 刚被其他程序修改过，请重试$/.test(text)) {
      text = '操作失败：数据刚被别处改过，请重试'
    }
    return { content: [{ type: 'text', text }], isError: text.startsWith('操作失败：') }
  })
  return server
}
