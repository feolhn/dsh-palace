import { useState } from 'react'
import { SAMPLE_IDS, emptyItem, isSampleGroupChild, type Cell, type Item, type SourceRef } from '../../shared/palace.ts'
import { openWelcome, pickBook } from '../api.ts'
import { EpubReader } from '../readers/EpubReader.tsx'
import { palaceOp, refreshSampleLanguage } from './data.ts'
import { sampleLanguage, sampleLanguagePreference, setSampleLanguagePreference, templateOf, type SampleLanguagePreference } from './sample-templates.ts'

export const sampleWords = () => sampleLanguage() === 'en' ? {
  guide: 'Getting started', close: 'Close', website: 'Visit the demo', fullBook: 'Read online',
  convert: 'Make it mine', dismiss: 'Dismiss sample', prompts: 'You can ask AI', copied: 'Copied', copyFailed: 'Copy failed',
  file: 'Choose my PDF or EPUB', name: 'Your title', create: 'Create blank note', language: 'Sample language', auto: 'Automatic',
} : {
  guide: '新手引导', close: '关闭', website: '去演示站', fullBook: '在线阅读原文',
  convert: '转化成我的', dismiss: '叉掉示例', prompts: '你可以这样问 AI', copied: '已复制', copyFailed: '复制失败',
  file: '选我的 PDF 或 EPUB', name: '给自己的格子起个名字', create: '创建空白笔记', language: '示例语言', auto: '自动',
}

/** 把随包模板交给普通笔记本显示，示例没有磁盘上的 item。 */
export function sampleItem(cell: Cell): Item {
  const template = templateOf(cell.sample)
  const source = template?.source
  const reference: SourceRef | null = source?.type === 'pdf' ? { type: 'pdf', path: source.path, pageCount: 10 }
    : source?.type === 'epub' ? { type: 'epub', path: source.path }
      : template?.url ? { type: 'video', url: template.url } : null
  const item = emptyItem(cell.id, reference)
  item.chapters = (template?.outline ?? []).map(({ title, url }, i) => ({
    id: `ch_${i}`, title, sections: [{ id: `s_${i}`, title, done: false, loc: url }],
  }))
  item.cards = (template?.cards ?? []).map(({ quote, note }, i) => ({
    id: `k_${i}`, type: quote ? 'excerpt' as const : 'thought' as const, quote, note, createdAt: cell.createdAt,
  })).reverse()
  return item
}

export function SamplePrompts({ cell }: { cell: Cell }) {
  const [copyStatus, setCopyStatus] = useState<'copied' | 'copyFailed'>()
  const [error, setError] = useState('')
  const w = sampleWords()
  const sample = templateOf(cell.sample)
  if (!sample) return null
  return <div className="nb-section nb-foot">
    {sample.description && <p className="nb-note">{sample.description}</p>}
    {sample.source?.type === 'pdf' && sample.url && <a className="nb-link" href={sample.url} target="_blank" rel="noreferrer">{w.fullBook} ↗</a>}
    {cell.sample === 'about' && <button type="button" className="nb-btn" onClick={() => void openWelcome().catch((e: Error) => setError(e.message))}>{w.website} ↗</button>}
    {error && <p className="nb-error">{error}</p>}
    <span>{w.prompts}</span>
    {sample.prompt.map(prompt => <button key={prompt} type="button" className="nb-btn mp-sample-prompt" onClick={async () => {
      try {
        await navigator.clipboard.writeText(prompt)
        setCopyStatus('copied')
      } catch { setCopyStatus('copyFailed') }
    }}>{prompt}</button>)}
    {copyStatus && <small role="status" className="nb-muted">{w[copyStatus]}</small>}
  </div>
}

export function SampleReader({ cell, onNotes }: { cell: Cell; onNotes: () => void }) {
  const source = templateOf(cell.sample)?.source
  if (source?.type !== 'epub') return null
  return <EpubReader key={source.path} item={emptyItem(cell.id, { type: 'epub', path: source.path })} title={cell.title} subtitle={cell.subtitle}
    sampleAsset={source.path.slice('vendor/'.length)} onClose={onNotes} embedded={{ onNotes }} />
}

export function SampleDialog({ cell, onClose, onConverted }: { cell?: Cell; onClose: () => void; onConverted: () => void }) {
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const kind = templateOf(cell?.sample)?.kind
  const w = sampleWords()
  const run = async (op: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try { await op() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  return <div className="mp-dialog-backdrop" onPointerDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}>
    <form className="mp-dialog" onSubmit={e => {
      e.preventDefault()
      if (!cell || !kind || busy || !title.trim()) return
      void run(async () => { await palaceOp('addCell', { sampleId: cell.id, kind: 'note', title }); onConverted() })
    }}>
      <div className="mp-dialog-head"><h2>{cell ? w.convert : w.guide}</h2><button type="button" className="mp-text-btn" onClick={onClose}>{w.close}</button></div>
      {cell ? <>
        <label>{w.name}<input autoFocus value={title} onChange={e => setTitle(e.target.value)} /></label>
        <div className="mp-dialog-actions">
          {kind === 'book' && <button type="button" className="mp-text-btn" disabled={busy} onClick={() => void run(async () => {
            const file = await pickBook()
            if (file) { await palaceOp('addBook', { file, sampleId: cell.id, title }); onConverted() }
          })}>{w.file}</button>}
          <button type="submit" className="mp-text-btn mp-primary" disabled={busy || !title.trim()}>{w.create}</button>
        </div>
      </> : <>
        <label>{w.language}
          <select value={sampleLanguagePreference()} onChange={e => {
            setSampleLanguagePreference(e.target.value as SampleLanguagePreference)
            refreshSampleLanguage()
          }}>
            <option value="auto">{w.auto}</option>
            <option value="zh">中文</option>
            <option value="en">English</option>
          </select>
        </label>
        <div className="mp-sample-recall">{SAMPLE_IDS.filter(sample => !isSampleGroupChild(sample)).map(sample => <button key={sample} type="button" className="mp-text-btn" disabled={busy}
          onClick={() => void run(async () => { await palaceOp('addSample', { sample }); onClose() })}>＋ {templateOf(sample)?.title}</button>)}</div>
      </>}
      {error && <p className="mp-error">{error}</p>}
    </form>
  </div>
}
