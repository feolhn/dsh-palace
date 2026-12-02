import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { Memory } from '../src/core/memory.ts'
import { addCard, addCell, deleteCell } from '../src/core/ops.ts'
import { PalaceStore } from '../src/core/store.ts'
import { createContextTool } from '../src/core/tools.ts'
import { apply } from '../src/host/harness/index.ts'
import { saveImage } from '../src/host/books.ts'
import { SCHEMA } from '../src/shared/palace.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const localPath = path => relative(root, path).split(sep).join('/')
const modules = ts.sys.readDirectory(root, ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'],
  ['**/node_modules/**', 'demo/dist/**'], ['src/**/*', 'demo/**/*']).map(path => {
  const source = readFileSync(path, 'utf8')
  const { importedFiles, referencedFiles, typeReferenceDirectives } = ts.preProcessFile(source, true, true)
  return {
    file: localPath(path),
    source,
    refs: [...importedFiles, ...referencedFiles, ...typeReferenceDirectives].map(({ fileName: specifier }) => ({
      specifier,
      target: specifier.startsWith('.') ? localPath(resolve(dirname(path), specifier)) : specifier,
    })),
  }
})
function fresh(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-boundary-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return new PalaceStore(dir)
}

test('Core 和共享模块只引用 Node、Core 或共享模块', () => {
  for (const { file, refs } of modules.filter(module => /^src\/(core|shared)\//.test(module.file))) {
    for (const { specifier, target } of refs) {
      assert.ok(specifier.startsWith('node:') || (specifier.startsWith('.') && /^src\/(core|shared)\//.test(target)), `${file} 引用了 ${specifier}`)
    }
  }
})

for (const [description, from, forbidden] of [
  ['前端不引用 Core 或宿主', 'src/client/', /^src\/(core|host)(\/|$)/],
  ['插件源码不引用演示站', 'src/', /^demo(\/|$)/],
  ['演示站不引用宿主', 'demo/', /^src\/host(\/|$)/],
]) {
  test(description, () => {
    for (const { file, refs } of modules.filter(module => module.file.startsWith(from))) {
      for (const { specifier, target } of refs) assert.doesNotMatch(target, forbidden, `${file} 引用了 ${specifier}`)
    }
  })
}

test('宿主 SDK 只由对应的适配模块引用', () => {
  const harness = new Set(['src/host/harness/index.ts', 'src/host/harness/tools.ts', 'src/client/index.tsx', 'src/client/chat/host.tsx'])
  for (const { file, refs } of modules) {
    for (const { specifier } of refs) {
      if (specifier.startsWith('@deepseek-ai/')) assert.ok(harness.has(file), `${file} 引用了 ${specifier}`)
      if (specifier.startsWith('@modelcontextprotocol/')) assert.ok(file.startsWith('src/host/mcp/'), `${file} 引用了 ${specifier}`)
    }
  }
})

test('聊天插槽只由独立入口安装', () => {
  const entries = new Set(['src/client/standalone.tsx', 'src/client/localhost.tsx', 'demo/src/main.tsx'])
  for (const { file, source } of modules) {
    if (entries.has(file)) continue
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
    function visit(node) {
      if (ts.isIdentifier(node) && (node.text === 'setChatSlot' || node.text === 'mountStandalone')) {
        const definition = file === 'src/client/chat/host.tsx' && ts.isFunctionDeclaration(node.parent) && node.parent.name === node
        assert.ok(definition, `${file} 引用了 ${node.text}`)
      }
      ts.forEachChild(node, visit)
    }
    visit(tree)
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

test('首次启动才播种，正常 HTTP 原文接口可读，AI 工具只访问自己的格子', async (t) => {
  const store = fresh(t)
  const tools = new Map()
  const routes = new Map()
  const harness = {
    inject: (_deps, run) => run(harness),
    effect: run => run(),
    tools: { register: tool => tools.set(tool.name, tool) },
    connection: { fetch: { register: route => routes.set(route.path, route) } },
    systemPrompt: { context() {} },
  }
  apply(harness, { dataDir: store.dir })
  const get = (path, query = '') => {
    const route = routes.get('/api/dsh-palace/' + path)
    return route.fetch(new Request('http://localhost' + route.path + query))
  }
  const canvas = (await (await get('palace')).json()).palace
  assert.equal(canvas.cells.filter(c => c.parentId === null).length, 7)
  const book = canvas.cells.find(c => c.kind === 'book')
  const { item } = await (await get('item', '?id=' + book.id)).json()
  assert.equal(item.source.type, 'epub')
  const response = await get('file', '?id=' + book.id)
  assert.equal(response.headers.get('content-type'), 'application/epub+zip')
  assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 4).toString('hex'), '504b0304')
  const call = (name, args) => tools.get(name).execute(args, { agent: { id: 'test' } })
  assert.match(await call('palace_overview', {}), /宫殿是空的/)
  assert.ok(!new Memory(store).context({}).includes(book.id))
  assert.match(await call('palace_add_card', { item_id: book.id, type: 'thought', note: '测试' }), /格子不存在/)
  assert.match(await call('palace_set_target_dates', { items: [{ item_id: book.id, target_date: '2027-01-01' }] }), /格子不存在/)
  assert.deepEqual(store.getItem(book.id).cards, [])
  await Promise.all(canvas.cells.filter(c => c.kind !== 'group').map(c => deleteCell(store, { id: c.id })))
  apply(harness, { dataDir: store.dir })
  assert.deepEqual((await (await get('palace')).json()).palace.cells, [])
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
