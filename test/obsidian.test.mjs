import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Memory } from '../src/core/memory.ts'
import { addCell, updateCard } from '../src/core/ops.ts'
import { PalaceStore } from '../src/core/store.ts'
import { createTools } from '../src/host/harness/tools.ts'

test('Obsidian 扫描与导入会预览、保留原文和双链，并支持重试与改题词', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-obsidian-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'vault')
  for (const folder of ['读书', '记录', '.obsidian']) mkdirSync(join(path, folder), { recursive: true })
  const header = '---\r\ntags:\r\n  - 读书\r\n---\r\n'
  const text = '# 我的笔记\r\n\r\n这个想法连到 [[记录/乙#小节|乙]]。#想法\r\n又想到 [[乙]] 和 [[同格]]。\r\n`[[忽略]]` ![[附件.png]]\r\n'
  const source = join(path, '读书', '甲.md')
  writeFileSync(source, header + text)
  writeFileSync(join(path, '读书', '同格.md'), '留在书里的笔记')
  writeFileSync(join(path, '记录', '乙.md'), '乙的内容')
  writeFileSync(join(path, '.obsidian', '隐藏.md'), '配置')
  writeFileSync(join(dir, '外部.md'), '外部文件')
  symlinkSync(join(dir, '外部.md'), join(path, '跳转.md'))
  const data = join(dir, 'palace')
  const store = new PalaceStore(data)
  const book = await addCell(store, { kind: 'book', title: '甲书', source: { type: 'video', url: 'https://example.com/course' } })
  const memory = new Memory(store)
  const tools = createTools(store, new Map(), memory)
  const call = (name, args) => tools.find(tool => tool.name === name).execute(args, {})
  assert.match(await call('palace_scan_obsidian', { path, offset: -1 }), /非负整数/)
  const scan = JSON.parse(await call('palace_scan_obsidian', { path }))
  assert.equal(scan.count, 3)
  assert.equal(scan.links, 3)
  assert.deepEqual(scan.notes.find(note => note.path === '读书/甲.md').tags, ['想法', '读书'].sort())
  const plan = [{ item_id: book.id, paths: ['读书/甲.md', '读书/同格.md'] }, { title: '想法', paths: ['记录/乙.md'] }]
  const batch = { path, plan }
  const invoke = args => call('palace_import_obsidian', args)
  const preview = JSON.parse(await invoke(batch))
  assert.deepEqual({ ...preview, token: undefined }, { preview: true, cells: 1, cards: 3, updatedCards: 0, arcs: 1, strands: 2, token: undefined })
  assert.equal(store.getPalace().cells.length, 1)
  assert.deepEqual(store.getItem(book.id).cards, [])
  assert.equal(existsSync(join(data, 'links.jsonl')), false)

  writeFileSync(source, header + text + '刚刚改过')
  assert.match(await invoke({ ...batch, confirmation: preview.token }), /重新预览/)
  assert.deepEqual(store.getItem(book.id).cards, [])
  writeFileSync(source, header + text)
  const result = JSON.parse(await invoke({ ...batch, confirmation: preview.token }))
  assert.equal(result.preview, false)
  assert.equal(result.links.length, 1)
  assert.equal(result.links[0].fromPath, '读书/甲.md')
  assert.equal(result.links[0].toPath, '记录/乙.md')
  const [arc] = memory.arcs()
  assert.equal(arc.strands, 2)
  assert.equal(memory.arcs().length, 1)
  const [first] = store.getItem(book.id).cards
  assert.equal(first.note, text)
  assert.equal(first.importSource.frontmatter, header)
  assert.equal(first.importSource.key, '读书/甲.md')
  assert.ok(!('linkKeys' in first.importSource))
  assert.equal(readFileSync(source, 'utf8'), header + text)
  assert.equal(await call('palace_link', { from: arc.from, to: arc.to, why: '乙的内容', update_why: true }), '已更新电弧题词。')
  assert.equal(memory.arcs()[0].why, '乙的内容')
  assert.equal(memory.arcs()[0].strands, 2)

  await updateCard(store, { id: book.id, cardId: first.id, note: '在宫殿里的编辑' })
  const same = JSON.parse(await invoke(batch))
  assert.equal(same.cards + same.updatedCards + same.strands, 0)
  await invoke({ ...batch, confirmation: same.token })
  assert.equal(store.getItem(book.id).cards[0].note, '在宫殿里的编辑')

  writeFileSync(source, '新内容，保留 [[乙]]。')
  const update = JSON.parse(await invoke(batch))
  assert.equal(update.updatedCards, 1)
  await invoke({ ...batch, confirmation: update.token })
  assert.equal(store.getItem(book.id).cards[0].id, first.id)
  assert.equal(store.getItem(book.id).cards[0].note, '# 甲\n\n新内容，保留 [[乙]]。')
  assert.equal(memory.arcs()[0].strands, 2)
  assert.equal(memory.arcs()[0].why, '乙的内容')
  memory.cut(arc)
  writeFileSync(source, '再写一次 [[乙]]，又提到 [[乙]]，最后再提 [[乙]]。')
  const cut = JSON.parse(await invoke(batch))
  assert.equal(cut.strands, 0)
  const afterCut = JSON.parse(await invoke({ ...batch, confirmation: cut.token }))
  assert.deepEqual(afterCut.links, [])
  assert.deepEqual(memory.arcs(), [])
})

test('Obsidian 默认按文件夹分格，再次按同一路径导入只补新增笔记', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-obsidian-default-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'vault')
  mkdirSync(join(path, '阅读'), { recursive: true })
  writeFileSync(join(path, '阅读', '甲.md'), '甲')
  const store = new PalaceStore(join(dir, 'palace'))
  const tools = createTools(store, new Map())
  const execute = tools.find(tool => tool.name === 'palace_import_obsidian').execute
  const preview = JSON.parse(await execute({ path }, {}))
  assert.equal(preview.cells, 1)
  await execute({ path, confirmation: preview.token }, {})
  writeFileSync(join(path, '阅读', '乙.md'), '\r\n已有标题\r\n====\r\n正文')
  const second = JSON.parse(await execute({ path }, {}))
  assert.equal(second.cells, 0)
  assert.equal(second.cards, 1)
  await execute({ path, confirmation: second.token }, {})
  const [cell] = store.getPalace().cells
  assert.equal(cell.title, '阅读')
  assert.deepEqual(store.getItem(cell.id).cards.map(card => card.note), ['# 甲\n\n甲', '\r\n已有标题\r\n====\r\n正文'])
})

test('扁平笔记库可按标签分格，拒绝重复命中和混用选择器', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-obsidian-tags-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'vault')
  mkdirSync(path)
  writeFileSync(join(path, '甲.md'), '#心理学 #随想\r\n正文')
  writeFileSync(join(path, '乙.md'), '---\ntags: [阅读]\n---\n另一篇')
  writeFileSync(join(path, '丙.md'), '#未归类')
  const store = new PalaceStore(join(dir, 'palace'))
  const tools = createTools(store, new Map())
  const execute = tools.find(tool => tool.name === 'palace_import_obsidian').execute
  const target = { title: '阅读与心理学', tags: ['心理学', '阅读', '随想'] }
  const batch = { path, plan: [target] }
  assert.match(await execute({ path, plan: [{ ...target, paths: ['甲.md'] }] }, {}), /二选一|选一项/)
  assert.match(await execute({ path, plan: [{ title: '空方案' }] }, {}), /选一项/)
  assert.match(await execute({ path, plan: [{ title: '无匹配', tags: ['考古'] }] }, {}), /没有匹配/)
  assert.match(await execute({ path, plan: [target, { title: '重叠标签', tags: ['随想'] }] }, {}), /方案里重复出现：甲.md/)
  assert.match(await execute({ path, plan: [target, { title: '重叠路径', paths: ['甲.md'] }] }, {}), /方案里重复出现：甲.md/)

  const preview = JSON.parse(await execute(batch, {}))
  assert.equal(preview.cards, 2)
  assert.equal(store.getPalace().cells.length, 0)
  const result = JSON.parse(await execute({ ...batch, confirmation: preview.token }, {}))
  assert.equal(result.cards, 2)
  const [cell] = store.getPalace().cells
  assert.deepEqual(store.getItem(cell.id).cards.map(card => card.importSource.key), ['甲.md', '乙.md'].sort((a, b) => a.localeCompare(b)))
  assert.equal(store.getItem(cell.id).cards.find(card => card.importSource.key === '甲.md').note, '# 甲\r\n\r\n#心理学 #随想\r\n正文')
})
