import { randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const section = 'mcp_servers.dsh-palace'
const quote = (value: string) => JSON.stringify(value).replace(/\u007f/g, '\\u007f')
const unsupported = () => new Error('检测到复杂的 MCP 配置，请按 README 手动设置 dsh-palace')

/** 保留其他配置的原始文本，遇到无法安全识别的 TOML 写法就停止。 */
function updateConfig(config: string, entry: string, dataDir?: string): string {
  if (/^\s*\[.*\\.*\]/m.test(config) || config.includes('"""') || config.includes("'''")) throw unsupported()
  const newline = config.includes('\r\n') ? '\r\n' : '\n'
  const lines: string[] = config.match(/[^\n]*\n|[^\n]+$/g) ?? []
  const key = (name: string) => `(?:${name}|"${name}"|'${name}')`
  const rootKey = key('mcp_servers')
  const serverKey = key('dsh-palace')
  const at = (pattern: string) => lines.map((line, i) =>
    new RegExp(`^\\s*\\[\\s*${pattern}\\s*\\]\\s*(?:#.*)?$`).test(line.trimEnd()) ? i : -1,
  ).filter(i => i >= 0)
  const top = at(rootKey)
  const endOf = (start: number) => {
    const end = lines.findIndex((line, i) => i > start && /^\s*\[/.test(line))
    return end === -1 ? lines.length : end
  }
  if (lines.some(line => new RegExp(`^\\s*${rootKey}\\s*(?:=|\\.)`).test(line))
    || top.some(i => lines.slice(i + 1, endOf(i)).some(line => new RegExp(`^\\s*${serverKey}\\s*(?:=|\\.)`).test(line)))) throw unsupported()

  const server = `${rootKey}\\s*\\.\\s*${serverKey}`
  const append = (header: string, fields: string[]) => {
    if (lines.length > 0 && !lines.at(-1)?.endsWith('\n')) lines.push(newline)
    if (lines.length > 0) lines.push(newline)
    lines.push(`[${header}]${newline}`, ...fields.map(line => line + newline))
  }
  const update = (pattern: string, header: string, fields: [string, string, RegExp][]) => {
    const matches = at(pattern)
    if (matches.length > 1) throw unsupported()
    if (matches.length === 0) return append(header, fields.map(([name, value]) => `${name} = ${value}`))
    const start = matches[0]
    if (header === section && lines.slice(start + 1, endOf(start)).some(line => new RegExp(`^\\s*${key('url')}\\s*=`).test(line))) throw unsupported()
    for (const [name, value, syntax] of fields) {
      const field = new RegExp(`^\\s*${key(name)}\\s*=\\s*(.*)$`)
      const end = endOf(start)
      const index = lines.findIndex((line, i) => i > start && i < end && field.test(line.trimEnd()))
      const rendered = `${name} = ${value}${newline}`
      if (index === -1) {
        if (!lines[start].endsWith('\n')) lines[start] += newline
        lines.splice(start + 1, 0, rendered)
      } else {
        const previous = field.exec(lines[index].trimEnd())?.[1] ?? ''
        if (!syntax.test(previous)) throw unsupported()
        lines[index] = rendered
      }
    }
  }
  const literal = /(?:"(?:[^"\\]|\\.)*"|'[^']*')/.source
  const basicString = new RegExp(`^${literal}\\s*(?:#.*)?$`)
  const argsArray = new RegExp(`^\\[\\s*(?:${literal}\\s*(?:,\\s*${literal}\\s*)*,?\\s*)?\\]\\s*(?:#.*)?$`)
  update(server, section, [
    ['command', quote(process.execPath), basicString],
    ['args', `[${quote(entry)}]`, argsArray],
  ])
  if (dataDir !== undefined) {
    const start = at(server)[0]
    if (lines.slice(start + 1, endOf(start)).some(line => new RegExp(`^\\s*${key('env')}\\s*(?:=|\\.)`).test(line))) throw unsupported()
    update(`${server}\\s*\\.\\s*${key('env')}`, `${section}.env`, [['DSH_PALACE_DATA_DIR', quote(dataDir), basicString]])
  }
  return lines.join('')
}

function atomicWrite(file: string, text: string): void {
  const temp = `${file}.${randomUUID()}.tmp`
  try {
    writeFileSync(temp, text, { mode: 0o600, flag: 'wx' })
    renameSync(temp, file)
  } finally {
    rmSync(temp, { force: true })
  }
}

export function installMcp(file: string, entry: string, dataDir?: string): void {
  const read = () => {
    const state = lstatSync(file, { throwIfNoEntry: false })
    if (state === undefined) return undefined
    if (!state.isFile()) throw unsupported()
    return readFileSync(file, 'utf8')
  }
  const before = read()
  const after = updateConfig(before ?? '', entry, dataDir)
  if (before === after) return
  mkdirSync(dirname(file), { recursive: true })
  if (read() !== before) throw new Error('Codex 配置刚被别处改过，请重试')
  if (before !== undefined) atomicWrite(`${file}.bak`, before)
  if (read() !== before) throw new Error('Codex 配置刚被别处改过，请重试')
  atomicWrite(file, after)
}
