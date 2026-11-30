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
    if (path === undefined) { setError('这台电脑不能弹出选择框'); return }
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
    const t = text.trim()
    if (t === '' || busy) return
    if (mode === 'group') { void run(() => palaceOp('addCell', { kind: 'group', title: t })); return }
    if (!chat) { setError('未连接 AI'); return }
    onAsk(parentTitle !== undefined ? `放进宫殿（分组「${parentTitle}」）：${t}` : `放进宫殿：${t}`)
    onClose()
  }

  return (
    <div className="mp-dialog-backdrop" onPointerDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}>
      <form className="mp-dialog" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className="mp-dialog-head">
          <h2>{mode === 'weread' ? '从微信读书导入' : mode === 'group' ? '新建分组' : '放进宫殿'}</h2>
          <button type="button" className="mp-text-btn" onClick={onClose}>取消</button>
        </div>
        {mode === 'ask'
          ? (
            <>
              <textarea className="mp-add-text" value={text} autoFocus rows={3} placeholder={'一本书、一部剧、一个链接、一个念头……\nAI 会帮你放好，需要的话查好目录。'}
                onChange={e => setText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit() } }} />
              <div className="mp-add-alt">
                <button type="button" className="mp-text-btn" disabled={busy} onClick={() => void pick()}>{busy ? '读取中…' : '选本地 PDF / EPUB…'}</button>
                {parentId === undefined && <button type="button" className="mp-text-btn" onClick={() => { setMode('group'); setText('') }}>新建分组</button>}
                {onImport && <button type="button" className="mp-text-btn" disabled={busy} onClick={() => { onImport('obsidian'); onClose() }}>从 Obsidian 导入</button>}
                {onImport && <button type="button" className="mp-text-btn" disabled={busy} onClick={() => {
                  setMode('weread'); setText(''); void run(() => setWereadKey(), false)
                }}>从微信读书导入</button>}
              </div>
            </>
          )
          : mode === 'weread' ? <>
            <ol className="mp-weread-steps">
              <li>
                <a className="mp-weread-get" href="https://weread.qq.com/r/weread-skills" target="_blank" rel="noreferrer">打开微信读书官方页面，复制 API Key <span aria-hidden="true">↗</span></a>
                <small>登录微信读书后，页面上有一串以 wrk- 开头的 Key。</small>
              </li>
              <li>
                <span>粘贴到这里{saved ? '（已保存，粘贴新的可以更换）' : ''}</span>
                <input type="password" aria-label="微信读书 API Key" autoComplete="off" value={text} autoFocus
                  placeholder={saved ? '已保存' : 'wrk-…'} onChange={e => setText(e.target.value)} />
              </li>
              <li><span>继续后，在对话里和 AI 商量要导入哪些书。</span></li>
            </ol>
            <p className="mp-weread-note">Key 只保存在这台电脑上，不会发给 AI。
              {saved && <button type="button" className="mp-text-btn" disabled={busy} onClick={() => void run(() => setWereadKey(null), false)}>删除已保存的 Key</button>}
            </p>
          </> : <input value={text} autoFocus placeholder="分组名" onChange={e => setText(e.target.value)} />}

        {error && <p className="mp-error">{error}</p>}
        <div className="mp-dialog-actions">
          <button type="submit" className="mp-text-btn mp-primary" disabled={busy || (text.trim() === '' && !(mode === 'weread' && saved))}>{mode === 'weread' ? (text ? '保存并继续' : '继续') : mode === 'group' ? '建好' : '交给 AI'}</button>
        </div>
      </form>
    </div>
  )
}
