import { once } from 'node:events'
import { createReadStream } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { PalaceStore } from '../../core/store.ts'
import { createRoutes } from '../routes.ts'

const HOST = '127.0.0.1'
const page = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Memory Palace</title><div id="app"></div><script src="/palace-web.js" defer></script></html>'

export async function startWeb(store: PalaceStore, port = 4196) {
  const routes = new Map(createRoutes(store, new Map()).map(route => [route.path, route]))
  const server = createServer(async (req, res) => {
    const host = req.headers.host, port = req.socket.localPort, origin = `http://${host}`
    // 校验主机名；浏览器同源的 Origin 才能调用有副作用的接口。
    if ((host !== `${HOST}:${port}` && host !== `localhost:${port}`) ||
        (req.method !== 'GET' && req.headers.origin !== origin)) { res.writeHead(403).end(); return }
    res.setHeader('x-content-type-options', 'nosniff')
    res.setHeader('x-frame-options', 'DENY')
    res.setHeader('cross-origin-resource-policy', 'same-origin')
    try {
      const url = new URL(req.url ?? '/', origin)
      const { pathname } = url
      if (url.origin !== origin) { res.writeHead(403).end(); return }
      if (req.method === 'GET' && pathname === '/') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page)
        return
      }
      if (req.method === 'GET' && pathname === '/palace-web.js') {
        res.setHeader('content-type', 'text/javascript; charset=utf-8')
        await pipeline(createReadStream(new URL('./palace-web.js', import.meta.url)), res)
        return
      }
      const route = routes.get(pathname)
      if (route === undefined) { res.writeHead(404).end(); return }
      const from = req.headers.origin, site = req.headers['sec-fetch-site']
      if ((from !== undefined && from !== origin) || site === 'cross-site' || site === 'same-site') { res.writeHead(403).end(); return }
      if ((req.method !== 'GET' && req.method !== 'POST') || !route.methods.includes(req.method)) {
        res.writeHead(405, { allow: route.methods.join(', ') }).end()
        return
      }
      const abort = new AbortController()
      res.once('close', () => abort.abort())
      const body = req.method === 'POST' ? Readable.toWeb(req) as unknown as ReadableStream : undefined
      const init = { method: req.method, headers: req.headers as HeadersInit, body, duplex: 'half', signal: abort.signal }
      const response = await route.fetch(new Request(url, init))
      res.writeHead(response.status, Object.fromEntries(response.headers))
      if (response.body === null) res.end()
      else await pipeline(Readable.from(response.body as unknown as AsyncIterable<Uint8Array>), res)
    } catch (error) {
      if (res.destroyed) return
      console.error('[dsh-palace:localhost]', error)
      if (res.headersSent) res.destroy()
      else res.writeHead(500).end('宫殿网页请求失败')
    }
  })

  const listen = (p: number) => { server.listen(p, HOST); return once(server, 'listening') }
  try { await listen(port) } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error
    await listen(0)
  }
  server.unref()
  const { address, port: boundPort } = server.address() as AddressInfo
  return {
    url: `http://${address}:${boundPort}/`,
    close: () => { server.close(); server.closeAllConnections() },
  }
}
