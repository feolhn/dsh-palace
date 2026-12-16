import { useRef, useState, type PointerEvent } from 'react'
import type { PageViewport } from 'pdfjs-dist'
import type { PdfMark } from '../../shared/palace.ts'
import { palaceOp } from '../palace/data.ts'

export type Mode = 'browse' | PdfMark['kind']
type Rect = PdfMark['rect']
export interface MarkOptions {
  mode: Mode
  id: string
  marks?: PdfMark[]
  pick: (id?: string) => void
  onError: (message: string) => void
}

// 按实际显示尺寸换算，包含宫殿画布自身的缩放。
function point(el: HTMLElement, e: { clientX: number; clientY: number }, v: PageViewport): [number, number] {
  const b = el.getBoundingClientRect()
  const clamp = (x: number) => Math.min(1, Math.max(0, x))
  return [clamp((e.clientX - b.left) / b.width) * v.width, clamp((e.clientY - b.top) / b.height) * v.height]
}

export function hitMark(el: HTMLElement, e: React.MouseEvent, v: PageViewport, marks: PdfMark[]) {
  const [x, y] = v.convertToPdfPoint(...point(el, e, v))
  return marks.findLast(({ rect: [a, b, c, d] }) =>
    x >= Math.min(a, c) && x <= Math.max(a, c) && y >= Math.min(b, d) && y <= Math.max(b, d))?.id
}

export function PdfMarks({ viewport: v, page, mode, marks = [], id, onError, pick }: MarkOptions & { viewport: PageViewport; page: number }) {
  const start = useRef<number[]>()
  const [preview, setPreview] = useState<Rect>()
  const drag = (e: PointerEvent<HTMLDivElement>, finish: boolean) => {
    if (!start.current || !e.currentTarget.hasPointerCapture(e.pointerId) || mode === 'browse') return
    const [x, y] = start.current
    const [u, w] = point(e.currentTarget, e, v)
    const half = 6 * v.scale
    const rect: Rect = mode === 'line' ? [x, Math.max(0, y - half), u, Math.min(v.height, y + half)] : [x, y, u, w]
    if (!finish) return setPreview(rect)
    start.current = undefined
    setPreview(undefined)
    if (Math.abs(x - u) < 3 || (mode === 'box' && Math.abs(y - w) < 3)) return
    const [a, b, c, d] = rect
    const coords = [...v.convertToPdfPoint(a, b), ...v.convertToPdfPoint(c, d)]
    void palaceOp('addPdfMark', { id, page, kind: mode, rect: coords }).catch((err: Error) => onError(err.message))
  }
  const shape = (key: string, kind: Mode, [x, y, u, w]: number[]) =>
    <i key={key} className={'rd-mark-' + kind} style={{
      left: Math.min(x, u), top: Math.min(y, w), width: Math.abs(x - u), height: Math.abs(y - w),
    }} />
  return <div className="rd-marks" data-draw={mode !== 'browse'} style={{ width: v.width, height: v.height }}
    onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0) return
      e.preventDefault()
      pick()
      e.currentTarget.setPointerCapture(e.pointerId)
      start.current = point(e.currentTarget, e, v)
    }}
    onPointerMove={e => drag(e, false)} onPointerUp={e => drag(e, true)}
    onLostPointerCapture={() => { start.current = undefined; setPreview(undefined) }}>
    {marks.map(({ id, kind, rect: [a, b, c, d] }) =>
      shape(id, kind, [...v.convertToViewportPoint(a, b), ...v.convertToViewportPoint(c, d)]))}
    {preview && shape('preview', mode, preview)}
  </div>
}
