import { useState } from 'react'
import { SAMPLE_IDS, emptyItem, isSampleGroupChild, type Card, type Cell } from '../../shared/palace.ts'
import { openWelcome, pickBook, post } from '../api.ts'
import { EpubReader } from '../readers/EpubReader.tsx'
import { ShareEditor } from '../share/ShareEditor.tsx'
import { palaceOp, refreshSampleLanguage } from './data.ts'
import { iconOf } from './icons.ts'
import { Moon } from './Moon.tsx'
import { sampleLanguage, sampleLanguagePreference, setSampleLanguagePreference, templateOf, type SampleLanguagePreference } from './sample-templates.ts'

const words = () => sampleLanguage() === 'en' ? {
  guide: 'Getting started', close: 'Close', read: 'Read the sample', source: 'Open source', website: 'Visit the demo',
  convert: 'Make it mine', dismiss: 'Dismiss sample', prompts: 'You can ask AI', copied: 'Copied', copyFailed: 'Copy failed', share: 'Try sharing',
  file: 'Choose my PDF or EPUB', name: 'Your title', create: 'Create blank note', language: 'Sample language', auto: 'Automatic',
  back: 'Back to the palace',
  room: 'Reading room', notebook: 'Notebook', pdf: 'Open PDF sample',
} : {
  guide: '新手引导', close: '关闭', read: '读这本示例书', source: '打开原文', website: '去演示站',
  convert: '转化成我的', dismiss: '叉掉示例', prompts: '你可以这样问 AI', copied: '已复制', copyFailed: '复制失败', share: '试做分享卡片',
  file: '选我的 PDF 或 EPUB', name: '给自己的格子起个名字', create: '创建空白笔记', language: '示例语言', auto: '自动',
  back: '回到宫殿',
  room: '阅览室', notebook: '笔记本', pdf: '打开 PDF 示例',
}

export function SampleRoom({ cell, onRead, onConvert, onDismiss, onClose }: {
  cell: Cell; onRead: () => void; onConvert: () => void; onDismiss: () => void; onClose: () => void
}) {
  const [copyStatus, setCopyStatus] = useState<'copied' | 'copyFailed'>()
  const [error, setError] = useState('')
  const [sharing, setSharing] = useState<Card>()
  const w = words()
  const sample = templateOf(cell.sample)
  const pdf = sample?.source?.type === 'pdf' ? sample.source.path.slice('vendor/'.length) : undefined
  return <div className="mp-room-panel" onPointerDown={e => e.stopPropagation()}>
    <header className="mp-room-heading">
      <div className="mp-room-heading-text">
        <span className="mp-eyebrow">{cell.kind === 'book' ? w.room : w.notebook}</span>
        {sample && <div className="mp-room-sub">{sample.subtitle}</div>}
        <h2 className="mp-room-title mp-sample-title">{cell.title}</h2>
      </div>
      {sample?.source?.type === 'epub' && <div className="mp-room-moon mp-sample">
        <Moon icon={iconOf(cell)} label={w.read} onOpen={onRead} />
      </div>}
    </header>
    <div className="nb">
      {sample && <div className="nb-section">
        <p className="nb-note">{sample.description}</p>
        <div className="nb-row">
          {sample.source?.type === 'epub' && <button type="button" className="nb-btn" onClick={onRead}>{w.read}</button>}
          {pdf && <button type="button" className="nb-btn" onClick={() => void post('open', { target: 'sample-pdf', asset: pdf }).catch((e: Error) => setError(e.message))}>{w.pdf} ↗</button>}
          {sample.url && <a className="nb-link" href={sample.url} target="_blank" rel="noreferrer">{w.source} ↗</a>}
          {cell.sample === 'about' && <button type="button" className="nb-btn" onClick={() => void openWelcome().catch((e: Error) => setError(e.message))}>{w.website} ↗</button>}
        </div>
        {error && <p className="nb-error">{error}</p>}
        {sample.outline && <div className="nb-outline">{sample.outline.map(({ title, url }) =>
          <div className="nb-sec" key={url ?? title}>
            <label className="nb-row"><input type="checkbox" /> <span className="nb-sec-title">{title}</span></label>
            {url && <a className="nb-link" aria-label={title} href={url} target="_blank" rel="noreferrer">↗</a>}
          </div>)}</div>}
        {sample.cards && <div className="nb-cards">{sample.cards.map(({ quote, note }, i) => <article key={i} className="nb-card">
          {quote && <blockquote>{quote}</blockquote>}
          <p className="nb-note">{note}</p>
          {quote && <footer className="nb-row"><button type="button" className="nb-link" onClick={() => setSharing({ id: String(i), type: 'excerpt', quote, note, createdAt: cell.createdAt })}>{w.share}</button></footer>}
        </article>)}</div>}
        <div className="nb-section nb-foot">
          <span>{w.prompts}</span>
          {sample.prompt.map(prompt => <button key={prompt} type="button" className="nb-btn mp-sample-prompt" onClick={async () => {
            try {
              await navigator.clipboard.writeText(prompt)
              setCopyStatus('copied')
            } catch { setCopyStatus('copyFailed') }
          }}>{prompt}</button>)}
          {copyStatus && <small role="status" className="nb-muted">{w[copyStatus]}</small>}
        </div>
      </div>}
    </div>
    <footer className="mp-room-footer">
      <button type="button" className="mp-text-btn" onClick={onClose}>← {w.back}</button>
      <span className="mp-spacer" />
      {sample && !isSampleGroupChild(cell.sample) && <button type="button" className="mp-text-btn" onClick={onConvert}>{w.convert}</button>}
      <button type="button" className="mp-text-btn" aria-label={w.dismiss} onClick={onDismiss}>×</button>
    </footer>
    {sharing && <ShareEditor itemId={cell.id} card={sharing} title={cell.title} subtitle={cell.subtitle} temporary onClose={() => setSharing(undefined)} />}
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
  const w = words()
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
