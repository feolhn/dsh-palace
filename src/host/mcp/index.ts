import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { PalaceStore } from '../../core/store.ts'
import { createServer } from './server.ts'
import { installMcp } from './install.ts'
import { startWeb } from './web.ts'

async function run() {
  const customDir = process.env.DSH_PALACE_DATA_DIR
  const dir = customDir ?? join(homedir(), 'Documents', 'dsh-palace-data')
  if (!isAbsolute(dir)) throw new Error('DSH_PALACE_DATA_DIR 必须是数据目录的绝对路径 / DSH_PALACE_DATA_DIR must be an absolute path to the data directory')
  const installing = process.argv.includes('--install'), entry = fileURLToPath(import.meta.url)
  if (installing && entry.split(sep).includes('_npx')) {
    throw new Error('npx 缓存里的路径可能失效。请运行 / Paths in the npx cache may break. Please run: npm install -g dsh-palace && dsh-palace-mcp --install')
  }
  const create = !existsSync(join(dir, 'palace.json')) && (customDir === undefined || existsSync(dir))
  const store = new PalaceStore(dir, { create })
  if (installing) {
    const config = join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'config.toml')
    installMcp(config, entry, customDir)
    console.error('Memory Palace 已写入 Codex 配置，请重启桌面端。/ Memory Palace was added to the Codex config. Please restart the desktop app.')
    return
  }
  const web = await startWeb(store)
  const server = createServer(store, web.url)
  server.onclose = web.close
  process.stdin.once('end', () => void server.close())
  await server.connect(new StdioServerTransport()).catch(error => { web.close(); throw error })
}

run().catch((error: Error) => {
  console.error(`无法启动 Memory Palace MCP：${error.message}。请确认 Harness 数据目录和 DSH_PALACE_DATA_DIR 设置。/ Could not start the Memory Palace MCP. Check the Harness data directory and DSH_PALACE_DATA_DIR.`)
  process.exitCode = 1
})
