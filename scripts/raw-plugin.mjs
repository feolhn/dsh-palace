import { readFile } from 'node:fs/promises'

/** 支持 `import x from 'file?raw'`：以文本形式内联。 */
export const rawPlugin = {
  name: 'raw',
  setup(b) {
    b.onResolve({ filter: /\?raw$/ }, async (args) => {
      const target = args.path.slice(0, -4)
      const result = await b.resolve(target, { resolveDir: args.resolveDir, kind: 'import-statement' })
      return { path: result.path, namespace: 'raw' }
    })
    b.onLoad({ filter: /.*/, namespace: 'raw' }, async args => ({ contents: await readFile(args.path, 'utf8'), loader: 'text' }))
  },
}
