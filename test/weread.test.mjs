import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { Memory } from '../src/core/memory.ts'
import { setSectionDone, updateCard, updateItem } from '../src/core/ops.ts'
import { PalaceStore } from '../src/core/store.ts'
import { createWeReadTools } from '../src/core/tools.ts'
import { createTools } from '../src/host/harness/tools.ts'
import { summaryOf, today } from '../src/shared/palace.ts'
import { createWeRead, wereadKey } from '../src/host/weread.ts'

const fakeKey = 'wrk-fixture-only'
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-weread-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('微信读书凭据以 0600 保存，可替换和删除，并拒绝存入宫殿数据目录', t => {
  const dir = temp(t)
  const file = join(dir, 'local', 'weread.json')
  assert.equal(wereadKey(undefined, file), false)
  assert.throws(() => wereadKey(fakeKey, file, dir), /数据目录外/)
  assert.equal(wereadKey(fakeKey, file), true)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.equal(wereadKey(undefined, file), true)
  assert.equal(wereadKey(fakeKey + '-replacement', file), true)
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { key: fakeKey + '-replacement' })
  assert.equal(wereadKey(null, file), false)
  assert.equal(wereadKey(undefined, file), false)
})

test('扫描分页、预览确认、章节挂载和去重通过，确认时复用已预览数据', async t => {
  const calls = []
  let running = 0, peak = 0, extraMark = false, rateLimit = true
  let reviewText = '书评', percent = 63, finishTime, chapterUid = 11
  const fetcher = async (url, init) => {
    const req = JSON.parse(init.body)
    const { api_name } = req
    calls.push(req)
    assert.equal(url, 'https://i.weread.qq.com/api/agent/gateway')
    assert.equal(init.headers.Authorization, 'Bearer ' + fakeKey)
    assert.equal(init.redirect, 'error')
    assert.match(req.skill_version, /^1\.0\./)
    assert.ok(!('params' in req))
    running += 1
    peak = Math.max(peak, running)
    await delay(1, undefined, { signal: init.signal }).finally(() => { running -= 1 })
    switch (api_name) {
      case '/shelf/sync':
        return Response.json({ books: [
          { bookId: 'a', title: '甲', finishReading: 1, readerLink: 'https://weread.qq.com/web/reader/fixture' },
          { bookId: 'b', title: '乙' },
          { bookId: 'c', title: '没导入的书' },
        ], albums: [{}], mp: { entry: true } })
      case '/user/notebooks':
        return Response.json(req.lastSort === undefined
          ? { books: [{ bookId: 'a', noteCount: 1, reviewCount: 2, sort: 7 }], hasMore: 1 }
          : { books: [{ bookId: 'b', bookmarkCount: 2, sort: 3 }, { bookId: 'c', noteCount: 1, sort: 2 }], hasMore: 0 })
      case '/book/getprogress':
        assert.ok(['a', 'b'].includes(req.bookId), '只请求本次方案里的电子书')
        return Response.json({ book: { progress: req.bookId === 'a' ? percent : 1, ...(req.bookId === 'a' ? { finishTime, chapterUid } : {}) } })
      case '/book/chapterinfo':
        assert.equal(req.bookId, 'a')
        if (rateLimit) {
          rateLimit = false
          return new Response(null, { status: 429, headers: { 'retry-after': '0' } })
        }
        return Response.json({ chapters: [
          { chapterUid: 10, title: '一章', level: 1 },
          { chapterUid: 11, title: '一节', level: 2 },
          { chapterUid: 12, title: '三级标题', level: 3 },
          { chapterUid: 13, title: '没有层级的章' },
          { chapterUid: 14, title: '  ' },
          { chapterUid: 15, title: '另一章' },
        ] })
      case '/book/bookmarklist':
        assert.equal(req.bookId, 'a')
        return Response.json({ updated: [
          { bookmarkId: 'x', markText: '原划线', chapterUid: 13, range: '200-220' },
          ...(extraMark ? [{ bookmarkId: 'y', markText: '新划线', chapterUid: 11 }] : []),
        ] })
      case '/review/list/mine':
        assert.equal(req.bookid, 'a')
        return Response.json(req.synckey === 0 ? {
          reviews: [
            { review: { reviewId: 'x', abstract: '引文', content: '随想', chapterUid: 10, range: '200-220' } },
            { review: { reviewId: 'merged', abstract: '原划线', content: '划线随想', chapterUid: '13', range: '200-220' } },
          ], hasMore: 1, synckey: 9,
        } : { reviews: [{ review: { reviewId: 'z', content: reviewText } }], hasMore: 0 })
      default: throw new Error('没有设置假的回包')
    }
  }
  let key = fakeKey
  const store = new PalaceStore(temp(t))
  const tools = createWeReadTools(store, new Memory(store), createWeRead(fetcher, () => key))
  const scan = JSON.parse(await tools[0].execute({}, {}))
  assert.equal(scan.total, 5)
  assert.equal(scan.withNotes, 2)
  assert.deepEqual(scan.books.map(book => book.imported), [false, false, false])
  assert.equal(scan.books[0].finished, true)
  assert.deepEqual(calls.filter(call => call.api_name === '/user/notebooks').map(req => req.lastSort), [undefined, 7])

  const run = args => tools[1].execute(args, {})
  const plan = ['a', 'b']
  assert.match(await run({ plan, confirmation: 'invalid' }), /重新预览/)
  const preview = JSON.parse(await run({ plan }))
  assert.equal(preview.cells, 2)
  assert.equal(preview.cards, 3)
  assert.equal(store.getPalace().cells.length, 0)
  assert.equal(preview.progress[0].markRead, 1)
  assert.equal(calls.filter(req => req.api_name === '/shelf/sync').length, 1)
  assert.deepEqual(calls.filter(req => req.api_name === '/review/list/mine').map(req => req.synckey), [0, 9])
  assert.equal(peak, 3)
  assert.deepEqual(calls.filter(req => req.api_name === '/book/getprogress').map(req => req.bookId), ['a', 'b'])
  assert.deepEqual(preview.progress.map(({ bookId, percent }) => [bookId, percent]), [['a', 63], ['b', 1]])
  const count = calls.length
  key = fakeKey + '-replacement'
  assert.match(await run({ plan, confirmation: preview.token }), /重新预览/)
  key = fakeKey
  assert.match(await run({ plan, confirmation: 'invalid' }), /重新预览/)
  assert.equal(JSON.parse(await run({ plan, confirmation: preview.token })).cards, 3)
  assert.equal(calls.length, count)

  const [a, b] = store.getPalace().cells
  assert.equal(a.kind, 'book')
  assert.equal(a.href, 'https://weread.qq.com/web/reader/fixture')
  assert.deepEqual(store.getItem(b.id).chapters, [])
  const item = store.getItem(a.id)
  assert.equal(summaryOf(item).percent, 0.63)
  assert.equal(summaryOf(store.getItem(b.id)).percent, 0.01)
  const [mark, excerpt, thought] = item.cards
  assert.deepEqual(item.chapters.map(chapter => chapter.title), ['一章', '没有层级的章', '另一章'])
  const [chapter, flat] = item.chapters
  assert.deepEqual(chapter.sections.map(section => section.title), ['一章', '一节'])
  assert.equal(flat.sections[0].loc, '13')
  assert.equal(mark.sectionId, flat.sections[0].id)
  assert.deepEqual(item.chapters.flatMap(chapter => chapter.sections.map(section => section.done)), [true, false, false, false])
  assert.equal(excerpt.sectionId, chapter.sections[0].id)
  assert.deepEqual([mark.type, mark.quote, excerpt.type, excerpt.quote, excerpt.note, thought.type, thought.note],
    ['excerpt', '原划线', 'excerpt', '引文', '随想', 'thought', '书评'])
  assert.equal(mark.note, '划线随想')
  assert.equal(item.cards.filter(card => card.quote === '原划线').length, 1)
  await updateCard(store, { id: a.id, cardId: mark.id, note: '用户补充' })

  await t.test('第二次导入默认同步已导入的书，只补新增划线', async () => {
    extraMark = true
    percent = 73
    const scan = JSON.parse(await tools[0].execute({}, {}))
    assert.deepEqual(scan.books.map(book => book.imported), [true, true, false])
    const again = JSON.parse(await run({}))
    assert.equal(again.cells, 0)
    assert.equal(again.cards, 1)
    assert.equal(again.updatedCards, 0)
    assert.deepEqual(again.progress.map(({ bookId, percent }) => [bookId, percent]), [['a', 73], ['b', 1]])
    assert.equal(store.getItem(a.id).position.percent, 0.63)
    const count = calls.length
    await run({ confirmation: again.token })
    assert.equal(calls.length, count)
    assert.deepEqual(store.getPalace().cells.map(cell => cell.id), [a.id, b.id])
    const updated = store.getItem(a.id)
    assert.equal(updated.cards.length, 4)
    assert.deepEqual(updated.cards[0], { ...mark, note: '用户补充' })
    assert.equal(updated.cards.at(-1).sectionId, chapter.sections[1].id)
    assert.equal(summaryOf(updated).percent, 0.73)
    assert.equal(summaryOf(store.getItem(b.id)).percent, 0.01)
  })

  await t.test('改过的想法更新文字，已删除的划线留在宫殿', async () => {
    const savedMark = store.getItem(a.id).cards.at(-1)
    extraMark = false
    reviewText = '修改后的书评'
    const preview = JSON.parse(await run({}))
    assert.equal(preview.cards, 0)
    assert.equal(preview.updatedCards, 1)
    assert.equal(store.getItem(a.id).cards.find(card => card.id === thought.id).note, '书评')
    await run({ confirmation: preview.token })
    const updated = store.getItem(a.id).cards
    assert.deepEqual(updated.find(card => card.id === savedMark.id), savedMark)
    assert.equal(updated.find(card => card.id === thought.id).note, reviewText)
    assert.equal(updated[0].note, '用户补充')
  })

  await t.test('同步只补当前章之前的勾，并在概览显示微信读书进度', async () => {
    const future = store.getItem(a.id).chapters[2].sections[0]
    await setSectionDone(store, { id: a.id, sectionId: future.id, done: true })
    const before = store.getItem(a.id).chapters.flatMap(chapter => chapter.sections)
    chapterUid = 13
    percent = 82
    const preview = JSON.parse(await run({}))
    assert.equal(preview.progress[0].markRead, 1)
    assert.deepEqual(store.getItem(a.id).chapters.flatMap(chapter => chapter.sections), before)
    await run({ confirmation: preview.token })
    const after = store.getItem(a.id).chapters.flatMap(chapter => chapter.sections)
    assert.deepEqual(after.map(section => section.done), [true, true, false, true])
    assert.deepEqual(after[0], before[0])
    assert.deepEqual(after[3], before[3])

    const overview = createTools(store, new Map()).find(tool => tool.name === 'palace_overview')
    const line = (await overview.execute({}, {})).split('\n').find(line => line.includes('「甲」'))
    assert.match(line, /已读 82%，读到第 2 章（来自微信读书）/)
    assert.doesNotMatch(line, /进度 \d+\/\d+ 节|当前：/)

    chapterUid = 999
    percent = 84
    const unknown = JSON.parse(await run({}))
    assert.equal(unknown.progress[0].markRead, 0)
    await run({ confirmation: unknown.token })
    assert.equal(summaryOf(store.getItem(a.id)).percent, 0.84)
    assert.deepEqual(store.getItem(a.id).chapters.flatMap(chapter => chapter.sections), after)
    assert.match(await overview.execute({}, {}), /已读 84%（来自微信读书）/)
  })

  await t.test('百分比用于进度环，有读完时间才标记读完', async () => {
    await updateItem(store, { id: b.id, finishedAt: '2025-01-01' })
    percent = 100
    let preview = JSON.parse(await run({}))
    assert.deepEqual(preview.progress[0], { bookId: 'a', title: '甲', percent: 100, finished: false, markRead: 0 })
    await run({ confirmation: preview.token })
    assert.equal(summaryOf(store.getItem(a.id)).percent, 1)
    assert.equal(summaryOf(store.getItem(a.id)).finished, false)
    assert.equal(store.getItem(b.id).finishedAt, '2025-01-01')

    finishTime = 1760000000
    preview = JSON.parse(await run({}))
    assert.equal(preview.progress[0].finished, true)
    await run({ confirmation: preview.token })
    const item = store.getItem(a.id)
    assert.equal(item.finishedAt, today(new Date(finishTime * 1000)))
    assert.equal(summaryOf(item).finished, true)
    const reopened = new PalaceStore(store.dir, { create: false }).getItem(a.id)
    assert.equal(summaryOf(reopened).percent, 1)
    assert.equal(reopened.finishedAt, item.finishedAt)
  })
})

test('微信读书请求取消及上游错误只返回固定提示', async () => {
  const source = createWeRead(async () => Response.json({ errcode: 401, errmsg: fakeKey }), () => fakeKey)
  await assert.rejects(source.scan(), { message: '微信读书鉴权失败，请更换 API Key' })
  let called = false
  const canceled = createWeRead(async () => { called = true; throw Error(fakeKey) }, () => fakeKey)
  await assert.rejects(canceled.scan(AbortSignal.abort()), { message: '微信读书导入已取消' })
  assert.equal(called, false)
  await assert.rejects(canceled.scan(), { message: '连接微信读书失败或超时，请重试' })
})
