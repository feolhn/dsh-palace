// MCP 只负责注册、校验和回传，工具逻辑共用 Core。
import { isAbsolute } from 'node:path'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError, type Tool } from '@modelcontextprotocol/sdk/types.js'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv'
import { Memory } from '../../core/memory.ts'
import { createContextTool, createOpenTool, createPalaceTools } from '../../core/tools.ts'
import type { PalaceStore } from '../../core/store.ts'
import { addBook, saveImage } from '../books.ts'
import { readPageTexts, SCANNED_THRESHOLD } from '../pdf.ts'

const writes = new Set(['palace_add', 'palace_add_card'])
const reads = new Set(['palace_overview', 'palace_read', 'palace_wiki_read'])

export function createServer(store: PalaceStore, webUrl: string): Server {
  const memory = new Memory(store)
  const shared = createPalaceTools(store, memory, {
    addBook: (args, signal) => addBook(store, args, signal, { readVideo: false }),
    readPageTexts,
    scannedThreshold: SCANNED_THRESHOLD,
    saveImage: ref => typeof ref === 'string' && isAbsolute(ref) ? saveImage(store, ref) : undefined,
  }).filter(({ name }) => reads.has(name) || writes.has(name))
  const validator = new AjvJsonSchemaValidator()
  const tools = new Map([...shared, createContextTool(memory), createOpenTool(webUrl)].map(({ name, description, parameters, execute }) => {
    const required: string[] = []
    const properties = Object.fromEntries(Object.entries(parameters).map(([key, schema]) => {
      const { required: mandatory, ...property } = schema as { required?: boolean; type: string }
      if (mandatory || (name === 'palace_add_card' && key === 'item_id')) required.push(key)
      if (name === 'palace_add_card' && key === 'image') return [key, { ...property, description: '截图的本机绝对路径' }]
      return [key, property]
    }))
    const inputSchema: Tool['inputSchema'] = { type: 'object', properties, required, additionalProperties: false }
    description = description.replace('，以及用户当前打开的是哪个格子', '')
      .replace('image 填对话里图片的本地只读路径（图片说明中的 read-only path），没有路径就填附件 id（sha256:...）。', 'image 填本机图片的绝对路径。')
      .replace('item_id 不填时记到用户当前打开的格子；', 'item_id 填目标格子 id；')
    if (name === 'palace_add') description = description.split('视频链接按平台处理：')[0]
      + '视频填 url 和正式作品名 title，先保存链接。'
    const tool = { name, description, inputSchema, annotations: { readOnlyHint: !writes.has(name), destructiveHint: false } }
    return [name, { tool, execute, validate: validator.getValidator<Record<string, unknown>>(inputSchema) }] as const
  }))

  const server = new Server({ name: 'dsh-palace', version: '1.0.0' }, { capabilities: { tools: {} }, jsonSchemaValidator: validator })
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
