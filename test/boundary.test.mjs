import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { Memory } from '../src/core/memory.ts'
import { addCard, addCell, deleteCell } from '../src/core/ops.ts'
import { PalaceStore } from '../src/core/store.ts'
import { createContextTool } from '../src/core/tools.ts'
import { apply } from '../src/host/index.ts'
import { saveImage } from '../src/host/books.ts'
import { SCHEMA } from '../src/shared/palace.ts'

const src = fileURLToPath(new URL('../src/', import.meta.url))
function fresh(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-boundary-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return new PalaceStore(dir)
}

test('Core 和共享模块只引用 Node、Core 或共享模块', () => {
  for (const area of ['core', 'shared']) {
    const dir = join(src, area)
    for (const name of readdirSync(dir, { recursive: true }).filter(name => /\.[cm]?tsx?$/.test(name))) {
      const file = join(dir, name)
      const { importedFiles, referencedFiles, typeReferenceDirectives } = ts.preProcessFile(readFileSync(file, 'utf8'), true, true)
      for (const { fileName } of [...importedFiles, ...referencedFiles, ...typeReferenceDirectives]) {
        const target = relative(src, resolve(dirname(file), fileName))
        assert.ok(fileName.startsWith('node:') || (fileName.startsWith('.') && /^(core|shared)\//.test(target)), `${area}/${name} 引用了 ${fileName}`)
      }
    }
  }
})

test('Harness 注册的工具名单与契约一致，MCP 和 Harness 的背景正文一致', async (t) => {
  const store = fresh(t)
  const cell = await addCell(store, { kind: 'note', title: '甲' })
  new Memory(store).writePage(cell.id, { body: '这格的记忆' })
  const names = []
  const routes = []
  let prompt
  const harness = {
    inject: (_deps, run) => run(harness),
    effect: run => run(),
    tools: { register: tool => names.push(tool.name) },
    connection: { fetch: { register: route => routes.push(route) } },
    systemPrompt: { context: spec => { prompt = spec.text } },
  }
  apply(harness, { dataDir: store.dir })
  const contract = readFileSync(new URL('../docs/CONTRACT.md', import.meta.url), 'utf8')
  const documented = [...contract.matchAll(/^\| `(palace_\w+)` \|/gm)].map(m => m[1])
  assert.deepEqual(names.sort(), documented.sort())
  const active = routes.find(route => route.path.endsWith('/active'))
  const response = await active.fetch(new Request('http://localhost' + active.path, {
    method: 'POST', body: JSON.stringify({ sessionId: 'test', itemId: cell.id }),
  }))
  assert.equal(response.status, 200)
  const context = createContextTool(new Memory(store))
  const text = await context.execute({ item_id: cell.id })
  assert.match(text, /这格的记忆/)
  assert.equal(prompt({ agent: { id: 'test' } }), text)
})

test('发现高版本数据后仍能读，写格子、图片和记忆均不动文件', async (t) => {
  for (const high of ['palace', 'item']) {
    const store = fresh(t)
    const memory = new Memory(store)
    const a = await addCell(store, { kind: 'note', title: '甲' })
    const b = await addCell(store, { kind: 'note', title: '乙' })
    const image = join(store.imagesDir, 'fixture.png')
    writeFileSync(image, '原图')
    const cardA = await addCard(store, { id: a.id, type: 'thought', note: '甲', image: 'fixture.png' })
    const cardB = await addCard(store, { id: b.id, type: 'thought', note: '乙' })
    memory.writePage('me', { body: '旧的记忆' })
    const link = { from: a.id, to: b.id, why: '想法', evidence: [cardA.id, cardB.id] }
    memory.addLink(link)
    const file = high === 'palace' ? join(store.dir, 'palace.json') : join(store.itemsDir, `${a.id}.json`)
    const read = () => high === 'palace' ? store.getPalace() : store.getItem(a.id)
    writeFileSync(file, JSON.stringify({ ...read(), schema: SCHEMA + 1, extra: '新版字段' }))
    assert.equal(read().schema, SCHEMA + 1)
    assert.equal(read().extra, '新版字段')
    assert.equal(memory.readPage('me').body, '旧的记忆')
    const files = () => Object.fromEntries(readdirSync(store.dir, { recursive: true, withFileTypes: true })
      .filter(entry => entry.isFile()).map(entry => {
        const path = join(entry.parentPath, entry.name)
        return [relative(store.dir, path), readFileSync(path)]
      }))
    const before = files()
    await assert.rejects(addCell(store, { kind: 'note', title: '丙' }), /请升级插件/)
    await assert.rejects(deleteCell(store, { id: a.id }), /请升级插件/)
    await assert.rejects(addCard(store, { id: b.id, type: 'thought', note: '新卡片' }), /请升级插件/)
    assert.throws(() => memory.writePage('me', { body: '新记忆' }), /请升级插件/)
    assert.throws(() => memory.cut(link), /请升级插件/)
    assert.throws(() => saveImage(store, image), /请升级插件/)
    assert.deepEqual(files(), before)
  }
})
