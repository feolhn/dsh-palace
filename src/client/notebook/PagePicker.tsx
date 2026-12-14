/**
 * 勾选目录页：缩略图网格，点选 / Shift 连选，确认后把页码（扫描版还附上页面图片）发到对话，让 AI 生成目录。
 * 只把选中的几页交给 AI，省 token 也更快。
 */
import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { Item } from '../../shared/palace.ts'
import { pageTexts } from '../api.ts'
import { canChat, sendText, sendWithImages } from '../chat.ts'
import { t } from '../i18n.ts'
import { loadPdf, pagesToFiles, releasePdf, renderPage } from '../pdf.ts'
import { Overlay, useAction } from './common.tsx'

/** 扫描页要作为图片发送，一次别太多。 */
const MAX_IMAGE_PAGES = 12
const rules = () => t('notebook.pickRules')

function usePdf(id: string) {
  const [doc, setDoc] = useState<PDFDocumentProxy>()
  const [loadError, setLoadError] = useState<string>()
  useEffect(() => {
    let alive = true
    loadPdf(id).then(d => alive && setDoc(d), (e: Error) => alive && setLoadError(e.message))
    return () => { alive = false; releasePdf(id) }
  }, [id])
  return { doc, loadError }
}

export function PdfPreview({ id, onClose }: { id: string; onClose: () => void }) {
  const { doc, loadError } = usePdf(id)
  const [page, setPage] = useState(1)
  return <Overlay onClose={onClose}>
    <div className="nb-preview" onClick={e => e.stopPropagation()}>
      <div className="nb-row">
        {doc && <>
          <button type="button" className="nb-btn" disabled={page === 1} onClick={() => setPage(page - 1)}>{t('reader.prevPage')}</button>
          <input key={page} type="number" min={1} max={doc.numPages} defaultValue={page} aria-label={t('notebook.pageNumber')}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
            onBlur={e => {
              const n = e.currentTarget.valueAsNumber
              if (Number.isInteger(n) && n >= 1 && n <= doc.numPages) setPage(n)
              else e.currentTarget.value = String(page)
            }} />
          / {doc.numPages}
          <button type="button" className="nb-btn" disabled={page === doc.numPages} onClick={() => setPage(page + 1)}>{t('reader.nextPage')}</button>
        </>}
        <button type="button" className="nb-btn" onClick={onClose}>{t('common.close')}</button>
      </div>
      {doc ? <BigPage key={page} doc={doc} page={page} /> : loadError ?? t('notebook.loading')}
    </div>
  </Overlay>
}

export function PagePicker({ item, title, sessionId, onDone }: {
  item: Item
  title: string
  sessionId?: string
  /** 发送成功或取消都回到笔记本。 */
  onDone: () => void
}) {
  const { doc, loadError } = usePdf(item.id)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [anchor, setAnchor] = useState<number>()
  const [zoom, setZoom] = useState<number>()
  const [status, setStatus] = useState<string>()
  const { busy, error, setError, run } = useAction()

  const toggle = (page: number, shift: boolean) => {
    const next = new Set(selected)
    if (shift && anchor !== undefined) {
      const [a, b] = anchor < page ? [anchor, page] : [page, anchor]
      for (let i = a; i <= b; i++) next.add(i)
    } else if (next.has(page)) next.delete(page)
    else next.add(page)
    setAnchor(page)
    setSelected(next)
  }

  const pages = [...selected].sort((a, b) => a - b)
  const sep = t('notebook.listSep')
  const chatOk = canChat(sessionId)

  const confirm = () => run(async () => {
    if (!chatOk || sessionId === undefined) throw new Error(t('notebook.pickNeedAi'))
    setStatus(t('notebook.pickChecking'))
    const { scanned } = await pageTexts(item.id, pages)
    const head = t('notebook.pickHead', { title, id: item.id, pages: pages.join(sep) })
    if (scanned.length === 0) {
      await sendText(sessionId, `${head}${t('notebook.pickReadText')}${rules()}`)
    } else {
      if (scanned.length > MAX_IMAGE_PAGES) throw new Error(t('notebook.pickTooManyScans', { max: MAX_IMAGE_PAGES }))
      setStatus(t('notebook.pickRendering', { n: scanned.length }))
      const files = await pagesToFiles(item.id, scanned, title)
      const textPages = pages.filter(p => !scanned.includes(p))
      const text = `${head}${t('notebook.pickScanned', { pages: scanned.join(sep) })}`
        + (textPages.length > 0 ? t('notebook.pickTextPart', { pages: textPages.join(sep) }) : '')
        + `${t('notebook.sentenceEnd')}${rules()}`
      if (!sendWithImages(sessionId, text, files)) {
        await sendText(sessionId, `${head}${t('notebook.pickNoImage')}${rules()}`)
      }
    }
    onDone()
  }).finally(() => setStatus(undefined))

  return (
    <div>
      <div className="nb-picker-bar">
        <div className="nb-row">
          <button type="button" className="nb-btn" onClick={onDone}>{t('notebook.back')}</button>
          <span className="nb-spacer" />
          <button type="button" className="nb-btn" disabled={busy || pages.length === 0} onClick={() => void confirm()}>
            {busy ? (status ?? t('notebook.sending')) : t('notebook.pickConfirm', { n: pages.length })}
          </button>
        </div>
        <div className="nb-small nb-muted" style={{ marginTop: 6 }}>
          {t('notebook.pickHint', { title })}
          {pages.length > 0 && <> {t('notebook.pickSelected', { pages: pages.join(sep) })} · <button type="button" className="nb-btn" onClick={() => { setSelected(new Set()); setError(undefined) }}>{t('notebook.clear')}</button></>}
        </div>
        {!chatOk && <div className="nb-error" style={{ marginTop: 6 }}>{t('notebook.pickNoChat')}</div>}
        {error && <div className="nb-error" style={{ marginTop: 6 }}>{error}</div>}
      </div>

      {loadError && <div className="nb-error" style={{ marginTop: 12 }}>{loadError}</div>}
      {!doc && !loadError && <div className="nb-empty">{t('notebook.pickOpening')}</div>}
      {doc && (
        <div className="nb-pages">
          {Array.from({ length: doc.numPages }, (_, i) => i + 1).map(n => (
            <Thumb key={n} doc={doc} page={n} on={selected.has(n)} onToggle={shift => toggle(n, shift)} onZoom={() => setZoom(n)} />
          ))}
        </div>
      )}
      {zoom !== undefined && doc && <Overlay onClose={() => setZoom(undefined)}><BigPage doc={doc} page={zoom} /></Overlay>}
    </div>
  )
}

function Thumb({ doc, page, on, onToggle, onZoom }: {
  doc: PDFDocumentProxy; page: number; on: boolean; onToggle: (shift: boolean) => void; onZoom: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)

  // 滚动到附近才渲染，几百页的书也不卡
  useEffect(() => {
    const el = ref.current
    if (el === null) return
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setVisible(true); io.disconnect() } }, { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!visible || canvas.current === null) return
    const ac = new AbortController()
    renderPage(doc, page, canvas.current, 120, ac.signal).catch(() => undefined)
    return () => ac.abort()
  }, [visible, doc, page])

  return (
    <div ref={ref} className={`nb-page ${on ? 'nb-page-on' : ''}`} role="button" tabIndex={0}
      onClick={e => onToggle(e.shiftKey)}
      onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onToggle(e.shiftKey) } }}>
      <div className="nb-page-frame"><canvas ref={canvas} /></div>
      {on && <span className="nb-page-check">✓</span>}
      <button type="button" className="nb-page-zoom" title={t('notebook.zoom')} onClick={(e) => { e.stopPropagation(); onZoom() }}>{t('notebook.zoom')}</button>
      <div className="nb-page-num">{page}</div>
    </div>
  )
}

function BigPage({ doc, page }: { doc: PDFDocumentProxy; page: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (canvas.current === null) return
    const ac = new AbortController()
    const width = Math.min(900, window.innerWidth - 48)
    renderPage(doc, page, canvas.current, width, ac.signal).catch(() => undefined)
    return () => ac.abort()
  }, [doc, page])
  return <canvas ref={canvas} />
}
