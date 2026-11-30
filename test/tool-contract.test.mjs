// 用重构前的 Harness 工具捕获定义、渲染和典型返回值。
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { PalaceStore } from '../src/core/store.ts'
import { createTools } from '../src/host/harness/tools.ts'

test('Harness 原有 12 个工具的契约快照', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-tool-contract-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const store = new PalaceStore(dir)
  const active = new Map()
  const tools = createTools(store, active)
  const results = new Map()
  const call = async (name, args) => {
    const tool = tools.find(t => t.name === `palace_${name}`)
    const result = await tool.execute(args, { agent: { id: 'test' } })
    const normalized = result.replace(/\b([ckils]|ch)_[a-f0-9]{10}\b/g, '$1_<id>')
      .replace(/\b(?!2099-)\d{4}-\d{2}(?:-\d{2})?\b/g, '<date>')
    results.set(tool.name, [...(results.get(tool.name) ?? []), normalized])
  }

  await call('overview', {})
  await call('add', { kind: 'note', title: '甲' })
  await call('add', { kind: 'book', title: '乙', url: 'https://example.com/series' })
  const [a, b] = store.getPalace().cells.map(c => c.id)
  await call('add_card', { type: 'thought', note: '缺少格子' })
  active.set('test', a)
  await call('overview', {})
  await call('read', { item_id: b, pages: [1] })
  await call('set_outline', { item_id: b, chapters: [{ title: '一' }] })
  await call('set_target_dates', { items: [{ item_id: b, target_date: '2099-01-01' }] })
  await call('add_card', { type: 'thought', note: '同一个念头' })
  await call('add_card', { item_id: b, type: 'thought', note: '同一个念头' })
  await call('add_inspiration', { title: '灵感', body: '正文' })
  await call('add_inspiration', { title: '续', body: '正文' })
  await call('overview', { item_id: a })
  await call('wiki_read', { target: a })
  await call('wiki_write', { target: a, summary: '概括', topics: ['想法'], body: '记忆正文' })
  await call('wiki_read', { target: a })
  const evidence = [a, b].map(id => store.getItem(id).cards[0].id)
  await call('link', { from: a, to: b, why: '同一个念头', evidence })
  await call('unlink', { from: a, to: b })
  await call('remove', { item_id: b })

  const fixture = new URL('./fixtures/harness-tools.jsonl', import.meta.url)
  const snapshot = tools.filter(tool => !/_(obsidian|weread)$/.test(tool.name)).map(({ name, description, parameters, output }) =>
    JSON.stringify({ name, description, parameters, output: output.schema, rendered: output.render({}, '示例'), results: results.get(name) }),
  ).join('\n') + '\n'
  assert.equal(snapshot, readFileSync(fixture, 'utf8'))
})
