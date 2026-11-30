// 构建：Host → lib/index.js（ESM），前端 → client/client.js（Harness 的 lazy-CJS 模块格式）
import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rawPlugin } from './raw-plugin.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))

// Harness 前端共享模块表（packages/client/web/src/platform.ts）：这些必须 external，用宿主的同一份
const PLATFORM_MODULES = [
  'react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', '@deepseek-ai/cordis',
  'zod', '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store', '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives', '@deepseek-ai/dsh-client-ui-dockkit',
]

const watch = process.argv.includes('--watch')

// ---- Host ----
const hostOptions = {
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['@deepseek-ai/*', 'pdfjs-dist', 'pdfjs-dist/*'],
  logLevel: 'warning',
}
await build({ ...hostOptions, entryPoints: [resolve(root, 'src/host/harness/index.ts')], outfile: resolve(root, 'lib/index.js') })
await build({
  ...hostOptions,
  entryPoints: [resolve(root, 'src/host/mcp/index.ts')],
  outfile: resolve(root, 'lib/mcp.js'),
  minify: true,
  banner: { js: '#!/usr/bin/env node\nimport { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
})

// ---- 浏览器宫殿 ----
await build({
  entryPoints: [resolve(root, 'src/client/localhost.tsx')],
  outfile: resolve(root, 'lib/palace-web.js'),
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  jsx: 'automatic',
  minify: true,
  plugins: [rawPlugin],
  define: { 'process.env.NODE_ENV': '"production"' },
  logOverride: { 'empty-import-meta': 'silent' },
})

// ---- Client ----
const client = await build({
  entryPoints: [resolve(root, 'src/client/index.tsx')],
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'cjs',
  target: 'es2022',
  jsx: 'automatic',
  external: PLATFORM_MODULES,
  plugins: [rawPlugin],
  define: { 'process.env.NODE_ENV': '"production"' },
  minify: !watch,
  legalComments: 'none',
  logLevel: 'warning',
  logOverride: { 'empty-import-meta': 'silent' },
})
const code = client.outputFiles[0].text
// 与 dsh-client-modules 的 lazy-CJS 约定一致：注册工厂，首次使用时才执行
const wrapped = `window.__ModuleLoader__.load({ id: ${JSON.stringify(pkg.name)}, factory: (require) => {
var module = { exports: {} };
var exports = module.exports;
${code}
return module.exports;
} });
`
await writeFile(resolve(root, 'client/client.js'), wrapped).catch(async (error) => {
  if (error.code !== 'ENOENT') throw error
  const { mkdir } = await import('node:fs/promises')
  await mkdir(resolve(root, 'client'), { recursive: true })
  await writeFile(resolve(root, 'client/client.js'), wrapped)
})
console.log(`built lib/index.js + lib/mcp.js + lib/palace-web.js + client/client.js (${(wrapped.length / 1024).toFixed(0)} KB)`)
