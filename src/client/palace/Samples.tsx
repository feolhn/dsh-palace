import { useState } from 'react'
import { SAMPLE_IDS, emptyItem, type Card, type Cell } from '../../shared/palace.ts'
import { openWelcome, pickBook } from '../api.ts'
import { EpubReader } from '../readers/EpubReader.tsx'
import { ShareEditor } from '../share/ShareEditor.tsx'
import { palaceOp } from './data.ts'
import { sampleLanguage, templateOf } from './sample-templates.ts'

const words = () => sampleLanguage() === 'en' ? {
  guide: 'Getting started', close: 'Close', read: 'Read the sample', source: 'Open source', website: 'Visit the demo',
  convert: 'Make it mine', dismiss: 'Dismiss sample', prompts: 'You can ask AI', picked: 'Prompt to copy', share: 'Try sharing',
  file: 'Choose my PDF or EPUB', name: 'Your title', create: 'Create empty cell',
} : {
  guide: '新手引导', close: '关闭', read: '读这本示例书', source: '打开原文', website: '去演示站',
  convert: '转化成我的', dismiss: '叉掉示例', prompts: '你可以这样问 AI', picked: '可复制的提问', share: '试做分享卡片',
  file: '选我的 PDF 或 EPUB', name: '给自己的格子起个名字', create: '创建空白格子',
}

export function SampleRoom({ cell, onRead, onConvert, onDismiss }: {
  cell: Cell; onRead: () => void; onConvert: () => void; onDismiss: () => void
}) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [sharing, setSharing] = useState<Card>()
  const w = words()
  const sample = templateOf(cell.sample)
  return <div className="mp-room-panel mp-sample-room" onPointerDown={e => e.stopPropagation()}>
    <header>
      <div className="mp-sample-actions">
        {sample && <button type="button" className="mp-text-btn" onClick={onConvert}>{w.convert}</button>}
        <button type="button" className="mp-text-btn" aria-label={w.dismiss} onClick={onDismiss}>×</button>
      </div>
      <h2>{cell.title}</h2>
      {sample && <p>{sample.subtitle}</p>}
    </header>
    {sample && <>
      <p>{sample.description}</p>
      <div className="mp-sample-actions">
        {sample.source && <button type="button" className="mp-text-btn" onClick={onRead}>{w.read}</button>}
        {sample.url && <a href={sample.url} target="_blank" rel="noreferrer">{w.source} ↗</a>}
        {cell.sample === 'about' && <button type="button" className="mp-text-btn" onClick={() => void openWelcome().catch((e: Error) => setError(e.message))}>{w.website} ↗</button>}
      </div>
      {error && <p className="mp-error">{error}</p>}
      {sample.outline && <ul className="mp-sample-outline">{sample.outline.map(({ title, url }) =>
        <li key={url ?? title}><label><input type="checkbox" /> {title}</label>{url && <a aria-label={title} href={url} target="_blank" rel="noreferrer"> ↗</a>}</li>)}</ul>}
      {sample.cards?.map(({ quote, note }, i) => <article key={i} className="mp-sample-card">
        {quote && <blockquote>{quote}</blockquote>}
        <p>{note}</p>
        {quote && <button type="button" className="mp-text-btn" onClick={() => setSharing({ id: String(i), type: 'excerpt', quote, note, createdAt: cell.createdAt })}>{w.share}</button>}
      </article>)}
      <small>{sample.credit}</small>
      <footer className="mp-sample-prompts">
        <span>{w.prompts}</span>
        {sample.prompt.map(prompt => <button key={prompt} type="button" className="mp-text-btn" onClick={() => {
          setDraft(prompt)
          void navigator.clipboard?.writeText(prompt).catch(() => undefined)
        }}>{prompt}</button>)}
        {draft && <input aria-label={w.picked} readOnly value={draft} onFocus={e => e.target.select()} />}
      </footer>
    </>}
    {sharing && <ShareEditor itemId={cell.id} card={sharing} title={cell.title} subtitle={cell.subtitle} temporary onClose={() => setSharing(undefined)} />}
  </div>
}

export function SampleReader({ cell, onNotes }: { cell: Cell; onNotes: () => void }) {
  const source = templateOf(cell.sample)?.source
  if (!source) return null
  return <EpubReader key={source.path} item={emptyItem(cell.id, source)} title={cell.title} subtitle={cell.subtitle}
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
      void run(async () => { await palaceOp('addCell', { sampleId: cell.id, kind, title }); onConverted() })
    }}>
      <div className="mp-dialog-head"><h2>{cell ? w.convert : w.guide}</h2><button type="button" className="mp-text-btn" onClick={onClose}>{w.close}</button></div>
      {cell ? <>
        <label>{w.name}<input autoFocus value={title} onChange={e => setTitle(e.target.value)} /></label>
        <div className="mp-dialog-actions mp-sample-actions">
          {kind === 'book' && <button type="button" className="mp-text-btn" disabled={busy} onClick={() => void run(async () => {
            const file = await pickBook()
            if (file) { await palaceOp('addBook', { file, sampleId: cell.id, title }); onConverted() }
          })}>{w.file}</button>}
          <button type="submit" className="mp-text-btn mp-primary" disabled={busy || !title.trim()}>{w.create}</button>
        </div>
      </> : <div className="mp-sample-recall">{SAMPLE_IDS.map(sample => <button key={sample} type="button" className="mp-text-btn" disabled={busy}
        onClick={() => void run(async () => { await palaceOp('addSample', { sample }); onClose() })}>＋ {templateOf(sample)?.title}</button>)}</div>}
      {error && <p className="mp-error">{error}</p>}
    </form>
  </div>
}
