import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseMarkdown } from '../src/client/markdown/parse.ts'

const text = text => ({ type: 'text', text })
const paragraph = (...children) => ({ type: 'paragraph', children })

test('解析标题、段落换行、强调、引用、单层列表与代码', () => {
  const source = [
    '###### 标题', '', '**粗体** 和 *斜体*', '换行带 `code`', '',
    '> 引用', '> 第二行', '', '- 甲', '  * 乙', '3. 丙', '4. 丁', '',
    '```js', '  <div>**原样**</div>', '', '```',
  ].join('\r\n')
  assert.deepEqual(parseMarkdown(source), [
    { type: 'heading', children: [text('标题')] },
    paragraph(
      { type: 'strong', children: [text('粗体')] },
      text(' 和 '),
      { type: 'emphasis', children: [text('斜体')] },
      { type: 'break' },
      text('换行带 '),
      { type: 'code', text: 'code' },
    ),
    { type: 'quote', children: [text('引用'), { type: 'break' }, text('第二行')] },
    { type: 'list', start: null, items: [[text('甲')], [text('乙')]] },
    { type: 'list', start: 3, items: [[text('丙')], [text('丁')]] },
    { type: 'code', text: '  <div>**原样**</div>\n' },
  ])
  for (let level = 1; level <= 6; level++) {
    assert.deepEqual(parseMarkdown('#'.repeat(level) + ' 标题'), [{ type: 'heading', children: [text('标题')] }])
  }
})

test('仅将 HTTP(S) 渲染为链接，其他目标、HTML 和图片留作原文', () => {
  for (const href of ['http://example.com', 'HTTPS://example.com/a(b)']) {
    assert.deepEqual(parseMarkdown(`[链接](  ${href})`), [paragraph({ type: 'link', href, label: '链接' })])
  }
  for (const source of [
    '[链接](javascript:alert(1))', '[链接](JavaScript:alert(1))',
    '[链接]( javascript:alert(1))', '[链接](data:text/html,<script>)',
    '[链接](//example.com)', '<img src=x onerror=alert(1)>',
    '<b>**原样**</b>', '![**图**](https://example.com/a.png)',
  ]) {
    assert.deepEqual(parseMarkdown(source), [paragraph(text(source))])
  }
})

test('不识别的表格和公式保留原文，包括换行和 Markdown 符号', () => {
  for (const source of ['甲 | 乙\n--- | ---\n**丙** | 丁', '$x*y*z$', '$$\n**x**\n$$']) {
    assert.deepEqual(parseMarkdown(source), [paragraph(text(source))])
  }
})
