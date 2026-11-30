import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { PalaceStore } from '../src/core/store.ts'
import { createTools } from '../src/host/harness/tools.ts'

// DSH_HARNESS_TOOLS_ENTRY=/绝对路径/@deepseek-ai/dsh-tools/lib/index.js pnpm test
const entry = process.env.DSH_HARNESS_TOOLS_ENTRY
test('真实 Harness SDK 能注册全部宫殿工具', { skip: !entry && '需要本机 Harness SDK 入口' }, async t => {
  const url = pathToFileURL(entry)
  const { defineTool, ToolsService } = await import(url)
  const { Context } = await import(pathToFileURL(createRequire(url).resolve('@deepseek-ai/cordis')))
  const ctx = new Context()
  ctx.provide('systemPrompt', { tools() {} })
  const registry = new ToolsService(ctx)
  const dir = mkdtempSync(join(tmpdir(), 'dsh-real-sdk-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const registered = createTools(new PalaceStore(dir), new Map()).map(definition => {
    const tool = defineTool(definition)
    t.after(registry.register(tool))
    return tool.name
  })
  const contract = readFileSync(new URL('../docs/CONTRACT.md', import.meta.url), 'utf8')
  const expected = [...contract.matchAll(/^\| `(palace_\w+)` \|/gm)].map(match => match[1])
  assert.deepEqual(registered.sort(), expected.sort())
})
