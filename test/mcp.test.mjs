import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { Memory } from '../src/core/memory.ts'
import { addCard, addCell } from '../src/core/ops.ts'
import { PalaceStore } from '../src/core/store.ts'
import { installMcp } from '../src/host/mcp/install.ts'
import { createServer } from '../src/host/mcp/server.ts'
import { createRoutes } from '../src/host/routes.ts'

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-mcp-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('MCP 暴露六个工具，和 Harness 交替写入后都能读到结果', async (t) => {
  const dir = temp(t)
  const harness = new PalaceStore(dir)
  const note = await addCell(harness, { kind: 'note', title: '甲' })
  const server = createServer(new PalaceStore(dir, { create: false }))
  const client = new Client({ name: 'test', version: '1.0.0' })
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  t.after(async () => { await client.close(); await server.close() })
  await server.connect(serverSide)
  await client.connect(clientSide)
  const { tools } = await client.listTools()
  assert.deepEqual(tools.map(tool => tool.name).sort(),
    ['palace_add', 'palace_add_card', 'palace_context', 'palace_overview', 'palace_read', 'palace_wiki_read'])
  for (const { name, description } of tools) {
    assert.doesNotMatch(description, /当前打开|sha256|附件 id/, name)
    if (name === 'palace_add') assert.doesNotMatch(description, /B 站/)
  }
  const call = (name, args) => client.callTool({ name, arguments: args })
  assert.equal((await call('palace_add', { kind: 'note', title: '乙' })).isError, false)
  const route = createRoutes(harness, new Map()).find(r => r.path.endsWith('/palace'))
  const { palace } = await (await route.fetch(new Request('http://localhost' + route.path))).json()
  assert.deepEqual(palace.cells.map(c => c.title), ['甲', '乙'])
  await addCard(harness, { id: note.id, type: 'thought', note: 'Harness 第一张' })
  assert.equal((await call('palace_add_card', { item_id: note.id, type: 'thought', note: 'MCP 第二张' })).isError, false)
  await addCard(harness, { id: note.id, type: 'thought', note: 'Harness 第三张' })
  assert.match((await call('palace_overview', { item_id: note.id })).content[0].text, /Harness 第一张[\s\S]*MCP 第二张[\s\S]*Harness 第三张/)
  const context = await call('palace_context', { item_id: note.id })
  assert.equal(context.content[0].text, new Memory(harness).context({ itemId: note.id }))
  await assert.rejects(call('palace_add_card', { type: 'thought', note: '无格子' }), /item_id/)
})

test('安装备份原配置，移除旧宫殿段并在末尾写入新段', (t) => {
  const config = join(temp(t), 'config.toml')
  const prefix = 'model = "test"\r\n\r\n'
  const other = '[mcp_servers.other]\r\ncommand = "other"\r\n'
  const suffix = '[features]\r\nexample = true'
  const before = prefix + '[mcp_servers."dsh-palace"]\r\nenabled = false\r\nargs = [\r\n  "old",\r\n]\r\n'
    + other + '[mcp_servers.dsh-palace.env]\r\nKEEP = "yes"\r\n' + suffix
  writeFileSync(config, before)
  installMcp(config, '/new mcp.js', '/data dir')
  const after = prefix + other + suffix + '\r\n' + [
    '[mcp_servers.dsh-palace]', `command = ${JSON.stringify(process.execPath)}`, 'args = ["/new mcp.js"]',
    '', '[mcp_servers.dsh-palace.env]', 'DSH_PALACE_DATA_DIR = "/data dir"', '',
  ].join('\r\n')
  assert.equal(readFileSync(config, 'utf8'), after)
  assert.equal(readFileSync(config + '.bak', 'utf8'), before)
  installMcp(config, '/new mcp.js', '/data dir')
  assert.equal(readFileSync(config, 'utf8'), after)
  assert.equal(readFileSync(config + '.bak', 'utf8'), before)

  const complex = prefix + 'mcp_servers = { dsh-palace = { command = "old" } }\r\n'
  writeFileSync(config, complex)
  assert.throws(() => installMcp(config, '/new mcp.js'), /手动设置/)
  assert.equal(readFileSync(config, 'utf8'), complex)
  assert.equal(readFileSync(config + '.bak', 'utf8'), before)
})

test('安装命令可以从空配置写出一份 stdio 条目', (t) => {
  const config = join(temp(t), 'config.toml')
  installMcp(config, '/mcp.js')
  assert.equal(readFileSync(config, 'utf8'), `[mcp_servers.dsh-palace]
command = ${JSON.stringify(process.execPath)}
args = ["/mcp.js"]
`)
})
