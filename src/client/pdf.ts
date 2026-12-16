/**
 * 前端 PDF 渲染（pdf.js）：阅读、缩略图、把选中的页渲染成图片发给 AI。
 * Worker 用 Blob URL 启动（和官方文档预览一样的做法），CMap 等资源从 Host 读取。
 */
import { useEffect, useState } from 'react'
import { getDocument, PDFDataRangeTransport, PDFWorker, type PDFDocumentProxy } from 'pdfjs-dist'
import workerSource from 'pdfjs-dist/build/pdf.worker.min.mjs?raw'
import { apiUrl } from './api.ts'
import { t } from './i18n.ts'

let sharedWorker: PDFWorker | undefined

function pdfWorker(): PDFWorker {
  if (sharedWorker === undefined) {
    const url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }))
    sharedWorker = new PDFWorker({ port: new Worker(url, { type: 'module', name: 'dsh-palace-pdf' }) as never })
  }
  return sharedWorker
}

/** pdf.js 拼接方式是 `${base}${filename}`，所以 base 以 "?f=目录/" 结尾即可。 */
function assetBase(dir: string): string {
  return `${apiUrl('asset')}?f=${dir}/`
}

const chunkSize = 256 * 1024

// PDF.js 仅对 HTTP(S) 自动分片。桌面端 dsh-app:// 用同一路由显式请求字节范围。
async function pdfSource(url: string, signal: AbortSignal, fail: (err: Error) => void) {
  if (!url.startsWith('dsh-app:')) return { url }
  const read = async (begin: number, end: number) => {
    const res = await fetch(url, { headers: { Range: `bytes=${begin}-${end - 1}` }, signal })
    if (res.status !== 206) {
      await res.body?.cancel()
      throw new Error(res.ok ? t('reader.pdfRangeError') : t('reader.pdfReadFailed', { status: res.status }))
    }
    const size = Number(res.headers.get('content-range')?.split('/')[1])
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (!size || bytes.length !== Math.min(end, size) - begin) throw new Error(t('reader.pdfRangeError'))
    return { size, bytes }
  }
  const { size, bytes } = await read(0, chunkSize)
  const range = new PDFDataRangeTransport(size, bytes, true)
  range.requestDataRange = (begin, end) => {
    void read(begin, end).then(part => {
      if (!signal.aborted) range.onDataRange(begin, part.bytes)
    }).catch(fail)
  }
  return { range }
}

// 选页与阅读分别持有自己的加载任务，关闭其中一个不会销毁另一个的文档。
export function usePdf(id: string) {
  const [doc, setDoc] = useState<PDFDocumentProxy>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    const ac = new AbortController()
    let task: ReturnType<typeof getDocument> | undefined
    const close = () => {
      ac.abort()
      void task?.destroy().catch(() => {})
      task = undefined
    }
    const fail = (err: Error) => {
      if (ac.signal.aborted) return
      setError(err.message)
      close()
    }
    void pdfSource(apiUrl('file', { id }), ac.signal, fail).then(async source => {
      if (ac.signal.aborted) return
      task = getDocument({
        ...source, rangeChunkSize: chunkSize, disableStream: true, disableAutoFetch: true,
        worker: pdfWorker(),
        cMapUrl: assetBase('cmaps'), cMapPacked: true,
        standardFontDataUrl: assetBase('standard_fonts'), wasmUrl: assetBase('wasm'),
      })
      const loaded = await task.promise
      if (!ac.signal.aborted) setDoc(loaded)
    }).catch(fail)
    return close
  }, [id])
  return { doc, error }
}

/** 把一页渲染到 canvas，宽度为 width 像素（按设备像素比放大）。 */
export async function renderPage(doc: PDFDocumentProxy, pageNumber: number, canvas: HTMLCanvasElement, width: number, signal?: AbortSignal): Promise<void> {
  const page = await doc.getPage(pageNumber)
  signal?.throwIfAborted()
  const base = page.getViewport({ scale: 1 })
  const ratio = Math.min(window.devicePixelRatio || 1, 4096 / width, 4096 * base.width / (width * base.height))
  const viewport = page.getViewport({ scale: (width / base.width) * ratio })
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  canvas.style.width = `${width}px`
  canvas.style.height = `${Math.floor(viewport.height / ratio)}px`
  const task = page.render({ canvas, viewport })
  const abort = () => task.cancel()
  signal?.addEventListener('abort', abort, { once: true })
  try {
    await task.promise
  } finally {
    signal?.removeEventListener('abort', abort)
    page.cleanup()
  }
}

/** 把指定页渲染成 JPEG 文件（长边约 1600px），用于发给 AI 识别扫描版目录。 */
export async function pagesToFiles(doc: PDFDocumentProxy, pages: number[], title: string): Promise<File[]> {
  const files: File[] = []
  for (const n of pages) {
    const page = await doc.getPage(n)
    const base = page.getViewport({ scale: 1 })
    const scale = 1600 / Math.max(base.width, base.height)
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)
    await page.render({ canvas, viewport }).promise
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error(t('reader.pageToImageFailed')))), 'image/jpeg', 0.85)
    })
    files.push(new File([blob], t('reader.pdfPageFile', { title, n }), { type: 'image/jpeg' }))
  }
  return files
}
