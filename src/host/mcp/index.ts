import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { PalaceStore } from '../../core/store.ts'
import { createServer } from './server.ts'
import { installMcp } from './install.ts'
import { startWeb } from './web.ts'

async function run() {
  const dir = process.env.DSH_PALACE_DATA_DIR ?? join(homedir(), 'Documents', 'dsh-palace-data')
  if (!isAbsolute(dir)) throw new Error('DSH_PALACE_DATA_DIR 必须是数据目录的绝对路径')
  const store = new PalaceStore(dir, { create: false })
  if (process.argv.includes('--install')) {
    const config = join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'config.toml')
    installMcp(config, fileURLToPath(import.meta.url), process.env.DSH_PALACE_DATA_DIR)
    console.error('Memory Palace 已写入 Codex 配置，请重启桌面端。')
    return
  }
  const web = await startWeb(store)
  const server = createServer(store, web.url)
  server.onclose = web.close
  process.stdin.once('end', () => void server.close())
  await server.connect(new StdioServerTransport()).catch(error => { web.close(); throw error })
}

run().catch((error: Error) => {
  console.error(`无法启动 Memory Palace MCP：${error.message}。请确认 Harness 数据目录和 DSH_PALACE_DATA_DIR 设置。`)
  process.exitCode = 1
})
