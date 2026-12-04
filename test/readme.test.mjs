// 中英 README 结构一致（#189）：node --test test/readme.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')
const shape = text => ({ sections: text.match(/^## /gm)?.length ?? 0, folds: text.match(/<details>/g)?.length ?? 0, images: text.match(/<img /g)?.length ?? 0 })

test('README.en.md 和 README.md 的章节、折叠和图片数量一致', () => {
  assert.deepEqual(shape(read('README.en.md')), shape(read('README.md')), '改了 README.md 就在同一个 PR 里同步 README.en.md')
})
