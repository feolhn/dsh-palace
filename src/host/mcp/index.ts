// 本地实测入口：逐行收发 MCP JSON-RPC 消息，stdout 只写协议内容。
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { createInterface } from 'node:readline'
import { PalaceStore } from '../../core/store.ts'
import { createOverviewTool } from '../../core/tools.ts'

type Id = string | number | null
const versions = ['2025-11-25', '2025-06-18']
const send = (id: Id, body: object) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...body }) + '\n')
const fail = (id: Id, code: number, message: string) => send(id, { error: { code, message } })
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

async function run() {
  const dir = process.env.DSH_PALACE_DATA_DIR ?? join(homedir(), 'Documents', 'dsh-palace-data')
  if (!isAbsolute(dir)) throw new Error('DSH_PALACE_DATA_DIR 必须是数据目录的绝对路径')
  const { name, description, parameters, execute } = createOverviewTool(new PalaceStore(dir, { create: false }))
  const tools = [{ name, description, inputSchema: { type: 'object', properties: parameters }, annotations: { readOnlyHint: true } }]
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    let request: unknown
    try { request = JSON.parse(line) } catch { fail(null, -32700, 'JSON 解析失败'); continue }
    if (!object(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string') {
      fail(null, -32600, '无效请求')
      continue
    }
    const { id, method } = request
    if (id === undefined) continue // 通知无需响应
    if (typeof id !== 'string' && typeof id !== 'number') { fail(null, -32600, '无效请求 id'); continue }
    const params = request.params ?? {}
    if (!object(params)) { fail(id, -32602, '参数必须是对象'); continue }
    try {
      switch (method) {
        case 'initialize':
          send(id, { result: {
            protocolVersion: versions.find(version => version === params.protocolVersion) ?? versions[0],
            capabilities: { tools: {} }, serverInfo: { name: 'dsh-palace', version: '0.1.0' },
          } })
          break
        case 'ping': send(id, { result: {} }); break
        case 'tools/list': send(id, { result: { tools } }); break
        case 'tools/call': {
          const args = params.arguments ?? {}
          if (params.name !== name || !object(args) || (args.item_id !== undefined && typeof args.item_id !== 'string')) {
            fail(id, -32602, '工具名称或参数无效')
            break
          }
          const text = await execute(args, {})
          send(id, { result: { content: [{ type: 'text', text }], isError: text.startsWith('操作失败：') } })
          break
        }
        default: fail(id, -32601, '未知方法')
      }
    } catch (error) {
      console.error(error)
      fail(id, -32603, '读取宫殿失败，详情见服务器日志')
    }
  }
}

run().catch((error: Error) => {
  console.error(`无法启动 Memory Palace MCP：${error.message}。请确认 Harness 数据目录和 DSH_PALACE_DATA_DIR 设置。`)
  process.exitCode = 1
})
