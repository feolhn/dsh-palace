import { randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
const quote = (value: string) => JSON.stringify(value).replace(/\u007f/g, '\\u007f')
const unsupported = () => new Error('检测到复杂的 MCP 配置，请按 README 手动设置 dsh-palace / Complex MCP config detected; please set up dsh-palace manually as described in the README')
const key = /(?:[\w-]+|"[^"\\]*"|'[^']*')/.source
const header = new RegExp(`^\\s*(\\[\\[?)\\s*(${key}(?:\\s*\\.\\s*${key})*)\\s*(\\]\\]?)\\s*(?:#.*)?$`)
const assignment = (name: string) => new RegExp(`^\\s*(?:${name}|"${name}"|'${name}')\\s*[.=]`)
function atomicWrite(file: string, text: string): void {
  const temp = `${file}.${randomUUID()}.tmp`
  try {
    writeFileSync(temp, text, { mode: 0o600, flag: 'wx' })
    renameSync(temp, file)
  } finally { rmSync(temp, { force: true }) }
}
export function installMcp(file: string, entry: string, dataDir?: string): void {
  const state = lstatSync(file, { throwIfNoEntry: false })
  if (state && !state.isFile()) throw unsupported()
  const before = state ? readFileSync(file, 'utf8') : ''
  if (before.includes('"""') || before.includes("'''")) throw unsupported()
  const nl = before.includes('\r\n') ? '\r\n' : '\n'
  let path: string[] = []
  const rest = (before.match(/[^\n]*\n|[^\n]+$/g) ?? []).filter(line => {
    const h = header.exec(line.trimEnd())
    if (h) path = [...h[2].matchAll(new RegExp(key, 'g'))].map(([part]) => part.replace(/^["']|["']$/g, ''))
    const ours = path[0] === 'mcp_servers' && path[1] === 'dsh-palace'
    if (h ? h[1].length !== h[3].length || (path[0] === 'mcp_servers' && h[1] === '[[') : /^\s*\[/.test(line) ||
      (path.length === 0 && assignment('mcp_servers').test(line)) ||
      (path.length === 1 && path[0] === 'mcp_servers' && assignment('dsh-palace').test(line))) throw unsupported()
    return !ours
  }).join('')
  const lines = ['[mcp_servers.dsh-palace]', `command = ${quote(process.execPath)}`, `args = [${quote(entry)}]`]
  if (dataDir !== undefined) lines.push('', '[mcp_servers.dsh-palace.env]', `DSH_PALACE_DATA_DIR = ${quote(dataDir)}`)
  const after = rest + (rest && !rest.endsWith('\n') ? nl : '') + lines.join(nl) + nl
  if (after === before) return
  if (!state) mkdirSync(dirname(file), { recursive: true })
  else atomicWrite(`${file}.bak`, before)
  if (lstatSync(file, { throwIfNoEntry: false })?.mtimeMs !== state?.mtimeMs) throw new Error('Codex 配置刚被别处改过，请重试 / The Codex config was just changed elsewhere; please try again')
  atomicWrite(file, after)
}
