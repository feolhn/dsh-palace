/**
 * 「＋」：放进宫殿（#123）。
 * - 写几句话（书名、链接、一个念头……）→ 打开宫殿对话替用户发出去，由 AI 判断建什么格子、查目录。
 * - 选本地 PDF / EPUB → 不走 AI，直接建格子（书签、目录由代码读）。
 * - 新建分组 → 起个名字，直接建。
 * 分组展开时，放进这个分组。
 */
import { useEffect, useRef, useState } from 'react'
import { pickBook, post } from '../api.ts'
import { sessionsService, useChatSlots } from '../chat/host.tsx'
import { palaceOp } from './data.ts'
import { t } from '../i18n.ts'

export function AddDialog({ parentId, parentTitle, onAsk, onImport, onClose }: {
  parentId?: string
  parentTitle?: string
  /** 把写的内容交给 AI（打开宫殿对话并发送） */
  onAsk: (text: string) => void
  onImport?: (source: 'obsidian' | 'weread') => void
  onClose: () => void
}) {
  const [mode, setMode] = useState<'ask' | 'group' | 'weread'>('ask')
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const chat = useChatSlots() !== undefined && sessionsService() !== undefined

  // 取消 / 关闭时中止还在读取的请求，Host 收到后不会再建格子
  const abort = useRef<AbortController>()
  useEffect(() => () => abort.current?.abort(), [])

  const run = async (op: () => Promise<unknown>, close = true) => {
    setBusy(true)
    setError(undefined)
    abort.current = new AbortController()
    try {
      await op()
      if (close) onClose()
    } catch (e) {
      if (abort.current?.signal.aborted) return
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const pick = async () => {
    const path = await pickBook().catch(() => undefined)
    if (path === undefined) { setError(t('palace.noPicker')); return }
    if (path) await run(() => palaceOp('addBook', { file: path, parentId }, abort.current?.signal))
  }

  const setWereadKey = async (key?: string | null) => {
    setSaved((await post<{ saved: boolean }>('weread-key', { key })).saved)
    setText('')
  }
  const submit = () => {
    if (mode === 'weread') {
      if (busy || (!text && !saved)) return
      void run(async () => {
        if (text) await setWereadKey(text.trim())
        onImport?.('weread')
      })
      return
    }
    const tx = text.trim()
    if (tx === '' || busy) return
    if (mode === 'group') { void run(() => palaceOp('addCell', { kind: 'group', title: tx })); return }
    if (!chat) { setError(t('palace.noAi')); return }
    onAsk(parentTitle !== undefined ? t('palace.askInGroup', { group: parentTitle, text: tx }) : t('palace.ask', { text: tx }))
    onClose()
  }

  return (
    <div className="mp-dialog-backdrop" onPointerDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}>
      <form className="mp-dialog" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className="mp-dialog-head">
          <h2>{mode === 'weread' ? t('palace.addWeread') : mode === 'group' ? t('palace.addGroup') : t('palace.addTitle')}</h2>
          <button type="button" className="mp-text-btn" onClick={onClose}>{t('palace.cancel')}</button>
        </div>
        {mode === 'ask'
          ? (
            <>
              <textarea className="mp-add-text" value={text} autoFocus rows={3} placeholder={t('palace.addPh')}
                onChange={e => setText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit() } }} />
              <div className="mp-add-alt">
                <button type="button" className="mp-text-btn" disabled={busy} onClick={() => void pick()}>{busy ? t('palace.reading') : t('palace.pickLocal')}</button>
                {parentId === undefined && <button type="button" className="mp-text-btn" onClick={() => { setMode('group'); setText('') }}>{t('palace.addGroup')}</button>}
                {onImport && <button type="button" className="mp-text-btn" disabled={busy} onClick={() => { onImport('obsidian'); onClose() }}>{t('palace.importObsidian')}</button>}
                {onImport && <button type="button" className="mp-text-btn" disabled={busy} onClick={() => {
                  setMode('weread'); setText(''); void run(() => setWereadKey(), false)
                }}>{t('palace.addWeread')}</button>}
              </div>
            </>
          )
          : mode === 'weread' ? <>
            <ol className="mp-weread-steps">
              <li>
                <a className="mp-weread-get" href="https://weread.qq.com/r/weread-skills" target="_blank" rel="noreferrer">{t('palace.wereadOpen')} <span aria-hidden="true">↗</span></a>
                <small>{t('palace.wereadHint')}</small>
              </li>
              <li>
                <span>{t('palace.wereadPaste')}{saved ? t('palace.wereadSavedNote') : ''}</span>
                <input type="password" aria-label={t('palace.wereadKeyLabel')} autoComplete="off" value={text} autoFocus
                  placeholder={saved ? t('palace.saved') : 'wrk-…'} onChange={e => setText(e.target.value)} />
              </li>
              <li><span>{t('palace.wereadNext')}</span></li>
            </ol>
            <p className="mp-weread-note">{t('palace.wereadLocal')}
              {saved && <button type="button" className="mp-text-btn" disabled={busy} onClick={() => void run(() => setWereadKey(null), false)}>{t('palace.wereadDelete')}</button>}
            </p>
          </> : <input value={text} autoFocus placeholder={t('palace.groupNamePh')} onChange={e => setText(e.target.value)} />}

        {error && <p className="mp-error">{error}</p>}
        <div className="mp-dialog-actions">
          <button type="submit" className="mp-text-btn mp-primary" disabled={busy || (text.trim() === '' && !(mode === 'weread' && saved))}>{mode === 'weread' ? (text ? t('palace.saveContinue') : t('palace.continue')) : mode === 'group' ? t('palace.created') : t('palace.toAi')}</button>
        </div>
      </form>
    </div>
  )
}
