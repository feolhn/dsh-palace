import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { PalaceStore } from '../src/core/store.ts'
import { checkForUpdate, updateStatus } from '../src/host/update.ts'

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

function fresh(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-update-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return new PalaceStore(dir)
}

test('每一版都有中英两份更新说明，当前版本各两三行', () => {
  const entries = JSON.parse(readFileSync(new URL('../whats-new.json', import.meta.url), 'utf8'))
  const lines = list => Array.isArray(list) && list.length > 0 && list.every(line => typeof line === 'string' && line.trim())
  for (const [v, notes] of Object.entries(entries)) {
    assert.ok(lines(notes.zh) && lines(notes.en) && notes.zh.length === notes.en.length, `whats-new.json 的 ${v} 要有行数相同的 zh 和 en`)
  }
  const current = entries[version]
  assert.ok(current !== undefined && current.zh.length >= 2 && current.zh.length <= 3, `请在 whats-new.json 给 ${version} 写两三行中英更新说明`)
})

test('只比较正式版，两个宿主共享当天的一次检查和缓存', async t => {
  const store = fresh(t)
  const another = new PalaceStore(store.dir)
  const [major] = version.split('.')
  const newer = `${BigInt(major) + 1n}.0.0`
  let calls = 0
  const fetcher = async url => {
    calls += 1
    assert.equal(url, 'https://registry.npmjs.org/dsh-palace/latest')
    return Response.json({ version: newer })
  }
  assert.equal(updateStatus(store).latestVersion, null)
  assert.equal(existsSync(join(store.dir, '.update-check')), false)
  const [first] = await Promise.all([checkForUpdate(store, fetcher), checkForUpdate(another, fetcher)])
  assert.equal(calls, 1)
  assert.deepEqual(first, { currentVersion: version, whatsNew: updateStatus(store).whatsNew, latestVersion: newer, updateAvailable: true })
  assert.equal(updateStatus(another).latestVersion, newer)
})

test('离线、预发布和当前版本都没有更新提示，当天失败也不重复请求', async t => {
  for (const fetcher of [
    async () => { throw new TypeError('offline') },
    async () => Response.json({ version: '999.0.0-rc.1' }),
    async () => Response.json({ version }),
  ]) {
    const store = fresh(t)
    const result = await checkForUpdate(store, fetcher)
    assert.equal(result.updateAvailable, false)
    assert.equal(result.latestVersion, null)
    assert.ok(result.whatsNew.zh.length > 0 && result.whatsNew.en.length > 0)
    let retried = false
    assert.deepEqual(await checkForUpdate(store, async () => { retried = true; throw new Error() }), result)
    assert.equal(retried, false)
  }
})
