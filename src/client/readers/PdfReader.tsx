import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { TextLayer, type PDFDocumentProxy, type PageViewport } from 'pdfjs-dist'
import type { Item } from '../../shared/palace.ts'
import { PdfMarks, excerptRects, hitMark, type Mode, type MarkOptions } from './PdfMarks.tsx'
import { SelectionBar } from './SelectionBar.tsx'
import { t } from '../i18n.ts'
import { openSource } from '../api.ts'
import { palaceOp } from '../palace/data.ts'
import { renderPage, usePdf } from '../pdf.ts'

interface Props { item: Item; initialLoc?: string; onNotes: () => void; onChat: (quote?: string) => void; onError: (message: string) => void }

function ReaderActions({ item, onNotes, onError }: Props) {
  return <>
    <button className="rd-text" onClick={onNotes}>{t('reader.notes')}</button>
    <button className="rd-text" onClick={() => void openSource(item.id).catch((e: Error) => onError(e.message))}>{t('notebook.openPdf')}</button>
  </>
}

export function PdfReader(props: Props) {
  const { doc, error } = usePdf(props.item.id)
  if (doc && !error) return <Pages {...props} doc={doc} />
  return <div className="rd-root rd-embedded" onPointerDown={e => e.stopPropagation()}>
    <div className="rd-head rd-pdf-head"><ReaderActions {...props} /></div>
    <p className={error ? 'nb-danger' : 'rd-muted'}>{error ?? t('reader.opening')}</p>
  </div>
}

// 每页保留轻量占位。只有视口附近的页挂载画布，离开后保留实测宽高比。
const viewports = new WeakMap<HTMLElement, PageViewport>()

function Page({ doc, n, width, options }: { options: MarkOptions; doc: PDFDocumentProxy; n: number; width: number }) {
  const [viewport, setViewport] = useState<PageViewport>()
  const box = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState<string>()
  useEffect(() => {
    const el = box.current!
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      root: el.parentElement, rootMargin: '600px 0px',
    })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    const el = canvas.current
    if (!el || !width) return
    const ac = new AbortController()
    void renderPage(doc, n, el, width, ac.signal).then(() => {
      if (!ac.signal.aborted) box.current!.style.aspectRatio = el.width + ' / ' + el.height
    }).catch((err: Error) => { if (!ac.signal.aborted) setError(err.message) })
    const container = text.current!
    let layer: TextLayer | undefined
    void doc.getPage(n).then(page => {
      if (ac.signal.aborted) return
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width })
      viewports.set(container, viewport)
      setViewport(viewport)
      container.style.setProperty('--total-scale-factor', String(viewport.scale * page.userUnit))
      layer = new TextLayer({ container, viewport, textContentSource: page.streamTextContent() })
      return layer.render()
    }).catch(() => { if (!ac.signal.aborted) container.replaceChildren() })
    return () => {
      ac.abort()
      setViewport(undefined)
      layer?.cancel()
      container.replaceChildren()
      el.width = el.height = 0
    }
  }, [doc, n, visible, width])
  const marks = visible ? options.marks?.filter(m => m.page === n) : undefined
  return <div className="rd-pdf-page" ref={box} style={{ width }} onClick={e => {
    if (options.mode === 'browse' && viewport && document.getSelection()?.isCollapsed)
      options.pick(hitMark(e.currentTarget, e, viewport, marks ?? []))
  }}>
    {visible && <><canvas ref={canvas} /><div className="rd-pdf-text" data-page={n} ref={text} /></>}
    {visible && viewport && <PdfMarks key={options.mode} {...options} marks={marks} page={n} viewport={viewport} />}
    {error && <span className="rd-error">{error}</span>}
  </div>
}

function Pages(props: Props & { doc: PDFDocumentProxy }) {
  const { item, doc, initialLoc, onChat } = props
  const [mode, setMode] = useState<Mode>('browse')
  const [picked, pick] = useState<string>()
  const options = { mode, id: item.id, marks: item.marks, cards: item.cards, pick, onError: props.onError }
  const view = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(() => Math.min(doc.numPages, Math.max(1, parseInt(initialLoc ?? item.position?.loc ?? '') || 1)))
  const [zoom, setZoom] = useState(100)
  const [width, setWidth] = useState(0)
  const anchor = useRef({ index: page - 1, fraction: 0 })
  const sections = item.chapters.flatMap(c => c.sections).filter(s => Number(s.loc) > 0 && Number(s.loc) <= doc.numPages)
  const go = (n: number) => {
    const el = view.current!
    const target = el.children[n - 1] as HTMLElement
    if (target) el.scrollTop = target.offsetTop
  }
  useLayoutEffect(() => {
    const el = view.current!
    const resize = () => setWidth(Math.max(1, Math.floor((el.clientWidth - 16) * zoom / 100)))
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    resize()
    return () => observer.disconnect()
  }, [zoom])
  useLayoutEffect(() => {
    const el = view.current!
    const { index, fraction } = anchor.current
    const target = el.children[index] as HTMLElement
    if (width) el.scrollTop = target.offsetTop + fraction * target.offsetHeight
  }, [width])
  const scroll = () => {
    const el = view.current!
    if (picked) pick(undefined)
    if (!el.children.length) return
    let i = anchor.current.index
    const at = (index: number) => el.children[index] as HTMLElement
    while (i > 0 && at(i).offsetTop > el.scrollTop + 1) i--
    while (i + 1 < doc.numPages && at(i + 1).offsetTop <= el.scrollTop + 1) i++
    anchor.current = { index: i, fraction: (el.scrollTop - at(i).offsetTop) / at(i).offsetHeight }
    setPage(i + 1)
  }
  const pending = useRef<() => void>()
  useEffect(() => {
    if (String(page) === item.position?.loc) { pending.current = undefined; return }
    const save = () => {
      pending.current = undefined
      void palaceOp('setPosition', { id: item.id, loc: String(page), percent: page / doc.numPages }).catch(() => {})
    }
    pending.current = save
    const timer = setTimeout(save, 1000)
    return () => clearTimeout(timer)
  }, [item.id, item.position?.loc, doc, page])
  useEffect(() => () => pending.current?.(), [])

  return <div className="rd-root rd-embedded" onPointerDown={e => e.stopPropagation()}>
    <div className="rd-head rd-pdf-head">
      <ReaderActions {...props} />
      {sections.length > 0 && <select className="rd-toc" aria-label={t('reader.toc')} value="" onChange={e => go(Number(e.target.value))}>
        <option disabled value="">{t('reader.toc')}</option>
        {sections.map(s => <option key={s.id} value={s.loc}>{s.title}</option>)}
      </select>}
      <div className="nb-seg" role="radiogroup" aria-label={t('reader.mode')}>
        {(['browse', 'highlight', 'underline', 'box'] as const).map(m =>
          <button key={m} role="radio" aria-checked={mode === m} onClick={() => {
            document.getSelection()?.removeAllRanges()
            pick(undefined)
            setMode(m)
          }}>{t(`reader.${m}`)}</button>)}
      </div>
      <span className="rd-spacer" />
      <button className="rd-text" disabled={page === 1} aria-label={t('reader.prevPage')} onClick={() => go(page - 1)}>‹</button>
      <span>{page} / {doc.numPages}</span>
      <button className="rd-text" disabled={page === doc.numPages} aria-label={t('reader.nextPage')} onClick={() => go(page + 1)}>›</button>
      <button className="rd-text" disabled={zoom <= 50} aria-label={t('reader.zoomOut')} onClick={() => setZoom(zoom - 25)}>−</button>
      <button className="rd-text" onClick={() => setZoom(100)}>{zoom}%</button>
      <button className="rd-text" disabled={zoom >= 300} aria-label={t('reader.zoomIn')} onClick={() => setZoom(zoom + 25)}>＋</button>
      <button className="rd-text" onClick={() => onChat()}>{t('reader.chatWithBook')}</button>
    </div>
    <div className="rd-pdf-scroll" ref={view} onScroll={scroll}>
      {width > 0 && Array.from({ length: doc.numPages }, (_, i) => <Page options={options} key={i} doc={doc} width={width} n={i + 1} />)}
    </div>
    {picked && <div className="rd-select">
      <button className="rd-text" onClick={() => {
        void palaceOp('deletePdfMark', { id: item.id, markId: picked }).catch((e: Error) => props.onError(e.message))
        pick(undefined)
      }}>{t('reader.deleteMark')}</button>
      <button className="rd-text" onClick={() => pick(undefined)}>{t('reader.cancel')}</button>
    </div>}
    <PdfSelection item={item} view={view} onChat={onChat} />
  </div>
}

function PdfSelection({ item, view, onChat }: Pick<Props, 'item' | 'onChat'> & { view: React.RefObject<HTMLDivElement> }) {
  const [selection, setSelection] = useState<{ quote: string; loc: string; layer: HTMLElement; range: Range }>()
  const [status, setStatus] = useState('')
  useEffect(() => {
    const update = () => {
      const sel = document.getSelection()
      const range = sel?.rangeCount ? sel.getRangeAt(0) : undefined
      const root = view.current
      if (!range || range.collapsed || !root?.contains(range.commonAncestorContainer)) return setSelection(undefined)
      const start = range.startContainer
      const layer = (start instanceof Element ? start : start.parentElement)?.closest<HTMLElement>('.rd-pdf-text')
      const loc = layer?.dataset.page
      const quote = sel?.toString().trim()
      setSelection(layer && loc && quote ? { loc, quote, layer, range: range.cloneRange() } : undefined)
    }
    document.addEventListener('selectionchange', update)
    return () => document.removeEventListener('selectionchange', update)
  }, [view])
  useEffect(() => {
    if (!status) return
    const timer = setTimeout(() => setStatus(''), 2500)
    return () => clearTimeout(timer)
  }, [status])
  const clear = () => { document.getSelection()?.removeAllRanges(); setSelection(undefined) }
  const save = async () => {
    if (!selection) return
    const section = item.chapters.flatMap(c => c.sections).findLast(s => Number(s.loc) > 0 && Number(s.loc) <= Number(selection.loc))
    try {
      const { loc, quote, layer, range } = selection
      const rects = excerptRects(layer, range, viewports.get(layer))
      await palaceOp('addCard', { id: item.id, type: 'excerpt', loc, quote, rects, sectionId: section?.id })
      clear()
      setStatus(t('reader.excerptSaved'))
    } catch (e) {
      setStatus(t('reader.saveFailed', { msg: (e as Error).message }))
    }
  }
  return <>
    {selection && <SelectionBar quote={selection.quote} onAsk={onChat} onClear={clear} onSave={save} />}
    {status && <div className="rd-select" role="status">{status}</div>}
  </>
}
