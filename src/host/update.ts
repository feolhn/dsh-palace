import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PalaceStore } from '../core/store.ts'
import { today } from '../shared/palace.ts'

const built = new URL('../package.json', import.meta.url)
const root = new URL('./', existsSync(built) ? built : new URL('../../package.json', import.meta.url))
const { version: currentVersion } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')) as { version: string }
const notes = JSON.parse(readFileSync(new URL('whats-new.json', root), 'utf8')) as Record<string, WhatsNew>
/** 每版中英各一份；前端按界面语言取。 */
export interface WhatsNew { zh: string[]; en: string[] }
const registry = 'https://registry.npmjs.org/dsh-palace/latest'

function parts(version: unknown): bigint[] | undefined {
  if (typeof version !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) return
  return version.split('.').map(BigInt)
}

function updateAvailable(latest: unknown): latest is string {
  const installed = parts(currentVersion), remote = parts(latest)
  if (!installed || !remote) return false
  const firstDifference = remote.findIndex((part, index) => part !== installed[index])
  return firstDifference !== -1 && remote[firstDifference] > installed[firstDifference]
}

function cachedVersion(file: string): unknown {
  try { return JSON.parse(readFileSync(file, 'utf8')).version }
  catch { return undefined }
}

export function updateStatus(store: PalaceStore, date = today()) {
  const latest = cachedVersion(join(store.dir, '.update-check', `${date}.json`))
  const newer = updateAvailable(latest)
  return { currentVersion, whatsNew: notes[currentVersion] ?? { zh: [], en: [] }, updateAvailable: newer, latestVersion: newer ? latest : null }
}

export async function checkForUpdate(store: PalaceStore, fetcher = fetch) {
  const date = today()
  const dir = join(store.dir, '.update-check')
  const file = join(dir, `${date}.json`)
  if (existsSync(file) || !parts(currentVersion)) return updateStatus(store, date)
  try {
    store.assertWritable()
    mkdirSync(dir, { recursive: true })
    // 先独占领取当天的检查，两个宿主并发或请求失败也只查一次。
    writeFileSync(file, '{}\n', { flag: 'wx' })
  } catch { return updateStatus(store, date) }
  try {
    const response = await fetcher(registry, { signal: AbortSignal.timeout(3_000), redirect: 'error' })
    if (response.ok) {
      const { version } = await response.json() as { version?: unknown }
      if (parts(version)) {
        store.assertWritable()
        writeFileSync(file, JSON.stringify({ version }) + '\n')
      }
    }
  } catch { /* 离线或接口失败保持静默。 */ }
  try {
    store.assertWritable()
    for (const entry of readdirSync(dir)) {
      if (/^\d{4}-\d{2}-\d{2}\.json$/.test(entry) && entry < `${date}.json`) rmSync(join(dir, entry), { force: true })
    }
  } catch { /* 清理失败不影响已缓存的结果。 */ }
  return updateStatus(store, date)
}
