import { useEffect, useState } from 'react'
import { sampleLanguage } from '../../shared/palace.ts'
import { apiUrl, openWelcome, readJson } from '../api.ts'
import { palaceOp } from './data.ts'

export function GettingStarted({ count, onClose }: { count: number; onClose: () => void }) {
  const [language, setLanguage] = useState('auto')
  const [entries, setEntries] = useState<{ id: string; title: string }[]>([])
  const [confirm, setConfirm] = useState(false)
  const [nextLanguage, setNextLanguage] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const resolveLanguage = (choice: string) => choice === 'auto' ? sampleLanguage(navigator.language) : choice
  const lang = resolveLanguage(language)

  useEffect(() => {
    let alive = true
    setEntries([])
    setError('')
    fetch(apiUrl('samples', { lang })).then(r => readJson<{ cells: typeof entries }>(r))
      .then(({ cells }) => { if (alive) setEntries(cells) })
      .catch((e: Error) => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [lang])

  const run = async (op: string, args: Record<string, unknown>) => {
    setBusy(true)
    setError('')
    try {
      await palaceOp(op, args)
      if (op === 'reseedSamples' && nextLanguage !== undefined) setLanguage(nextLanguage)
      setNextLanguage(undefined)
      setConfirm(false)
    }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  return (
    <div className="mp-dialog-backdrop" onPointerDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}>
      <div className="mp-dialog" role="dialog" aria-modal="true" aria-label="新手引导">
        <div className="mp-dialog-head">
          <h2>新手引导</h2>
          <button type="button" className="mp-text-btn" onClick={onClose}>关闭</button>
        </div>
        <label>示例语言 <select value={nextLanguage ?? language} disabled={busy || confirm} onChange={e => setNextLanguage(e.target.value === language ? undefined : e.target.value)}>
          <option value="auto">跟随系统</option><option value="zh">中文</option><option value="en">English</option>
        </select></label>
        <div className="mp-sample-recall">
          {entries.map(({ id, title }) => <button key={id} type="button" className="mp-text-btn" disabled={busy || confirm || nextLanguage !== undefined}
            onClick={() => void run('recallSample', { lang, id })}>＋ {title}</button>)}
        </div>
        <div className="mp-dialog-actions">
          <button type="button" className="mp-text-btn" onClick={() => void openWelcome().catch((e: Error) => setError(e.message))}>去演示站 ↗</button>
          {!confirm && nextLanguage === undefined && <button type="button" className="mp-text-btn" disabled={busy || count === 0} onClick={() => setConfirm(true)}>收起全部示例</button>}
        </div>
        {nextLanguage !== undefined && <>
          <p>把画布上的示例换成{resolveLanguage(nextLanguage) === 'en' ? '英文版' : '中文版'}？</p>
          <div className="mp-dialog-actions">
            <button type="button" className="mp-text-btn" disabled={busy} onClick={() => setNextLanguage(undefined)}>取消</button>
            <button type="button" className="mp-text-btn" disabled={busy} onClick={() => void run('reseedSamples', { lang: resolveLanguage(nextLanguage) })}>确认更换</button>
          </div>
        </>}
        {confirm && <>
          <p>收起 {count} 个示例？之后可以从「新手引导」加回来。</p>
          <div className="mp-dialog-actions">
            <button type="button" className="mp-text-btn" disabled={busy} onClick={() => setConfirm(false)}>取消</button>
            <button type="button" className="mp-text-btn mp-danger" disabled={busy || count === 0} onClick={() => void run('dismissSamples', {})}>确认收起</button>
          </div>
        </>}
        {error && <p className="mp-error">{error}</p>}
      </div>
    </div>
  )
}
