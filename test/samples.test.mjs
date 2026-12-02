import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { SAMPLE_IDS } from '../src/shared/palace.ts'

test('每个示例的中英文模板都有署名、提问和可打包的资源', () => {
  const root = new URL('../', import.meta.url)
  for (const id of SAMPLE_IDS) {
    const dir = new URL(`vendor/samples/${id}/`, root)
    assert.ok(readFileSync(new URL('LICENSE.txt', dir), 'utf8').trim(), id)
    for (const lang of ['zh', 'en']) {
      const file = new URL(`${lang}.json`, dir)
      const template = JSON.parse(readFileSync(file, 'utf8'))
      for (const field of ['title', 'subtitle', 'icon', 'credit', 'description']) {
        assert.ok(typeof template[field] === 'string' && template[field].trim(), `${id}/${lang} 缺少 ${field}`)
      }
      assert.ok(['book', 'note', 'group'].includes(template.kind))
      assert.equal(template.kind === 'group', id === 'group')
      assert.equal(template.prompt.length, 2)
      assert.ok(template.prompt.every(text => typeof text === 'string' && text.trim()))
      for (const { url } of [template, ...(template.outline ?? [])]) {
        if (url !== undefined) assert.ok(url.startsWith('https://') && new URL(url).hostname, url)
      }
      if (id === 'reading') {
        assert.equal(template.source.type, 'epub')
        assert.equal(template.source.path, `vendor/samples/${id}/${lang}.epub`)
        const epub = readFileSync(new URL(template.source.path, root))
        assert.equal(epub.subarray(0, 4).toString('hex'), '504b0304')
        assert.ok(epub.includes('application/epub+zip'))
      }
      if (id === 'exam') {
        assert.deepEqual(template.source, { type: 'pdf', path: 'vendor/samples/exam/write-here-right-now.pdf' })
        const pdf = readFileSync(new URL(template.source.path, root))
        assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
        assert.ok(pdf.byteLength < 5_000_000)
      }
      if (id === 'series') {
        assert.equal(template.outline.length, 24)
        if (lang === 'zh') assert.equal(new Set(template.outline.map(({ url }) => new URL(url).searchParams.get('ep_id'))).size, 24)
      }
      if (template.linkTo) assert.ok(SAMPLE_IDS.includes(template.linkTo) && template.why)
    }
  }
})
