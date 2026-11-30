import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { PalaceStore } from '../src/core/store.ts'
import { createTools } from '../src/host/harness/tools.ts'

// DSH_HARNESS_TOOLS_ENTRY=/绝对路径/@deepseek-ai/dsh-tools/lib/index.js pnpm test
const override = process.env.DSH_HARNESS_TOOLS_ENTRY
const entry = override && existsSync(override)
  ? pathToFileURL(override)
  : new URL('../node_modules/@deepseek-ai/dsh-tools/lib/index.js', import.meta.url)

test('真实 Harness SDK 能定义全部宫殿工具', { skip: !existsSync(entry) && '需要本机 Harness SDK 入口' }, async t => {
  const { defineTool } = await import(entry.href)
  const dir = mkdtempSync(join(tmpdir(), 'dsh-real-sdk-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const defined = createTools(new PalaceStore(dir), new Map()).map(definition => defineTool(definition).name)
  const contract = readFileSync(new URL('../docs/CONTRACT.md', import.meta.url), 'utf8')
  const expected = [...contract.matchAll(/^\| `(palace_\w+)` \|/gm)].map(match => match[1])
  assert.deepEqual(defined.sort(), expected.sort())
})
