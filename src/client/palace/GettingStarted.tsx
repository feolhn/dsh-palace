import { useEffect, useState } from 'react'
import { openWelcome } from '../api.ts'
import { palaceOp } from './data.ts'
import { languageName, languageOf, preferredLanguage, rememberLanguage, type LanguageChoice } from './samples.ts'
import { checkUpdate, type UpdateStatus } from './update.ts'

const RELEASES = 'https://github.com/feolhn/dsh-palace/releases'

export function GettingStarted({ count, onClose }: { count: number; onClose: () => void }) {
  const [language, setLanguage] = useState<LanguageChoice>(preferredLanguage)
  /** 最近一次换语言，可以撤销回去。 */
  const [undo, setUndo] = useState<{ token: string; from: LanguageChoice }>()
  const [update, setUpdate] = useState<UpdateStatus>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    // 打开面板时真查一次（宿主保证每天最多一次）；失败就什么都不显示，不打扰用户
    checkUpdate().then(s => { if (alive) setUpdate(s) }, () => undefined)
    return () => { alive = false }
  }, [])

  const run = async (op: string, args: Record<string, unknown>): Promise<unknown> => {
    setBusy(true)
    setError('')
    try { return await palaceOp(op, args) }
    catch (e) { setError((e as Error).message); return undefined }
    finally { setBusy(false) }
  }

  const switchLanguage = async (choice: LanguageChoice) => {
    const from = language
    const result = await run('reseedSamples', { lang: languageOf(choice) }) as { undoToken?: string } | undefined
    // 失败就什么都不改：画布还是原来的语言
    if (result === undefined) return
    setLanguage(choice)
    rememberLanguage(choice)
    setUndo(result.undoToken === undefined ? undefined : { token: result.undoToken, from })
  }

  const undoSwitch = async () => {
    if (undo === undefined) return
    if (await run('undoReseedSamples', { undoToken: undo.token }) === undefined) return
    setLanguage(undo.from)
    rememberLanguage(undo.from)
    setUndo(undefined)
  }

  return (
    <div className="mp-dialog-backdrop" onPointerDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}>
      <div className="mp-dialog" role="dialog" aria-modal="true" aria-label="关于 Memory Palace">
        <div className="mp-dialog-head">
          <h2>Memory Palace</h2>
          <button type="button" className="mp-text-btn" onClick={onClose}>关闭</button>
        </div>

        <p className="mp-guide-text">带浅色圆环的格子是示例，可以随便改、随便删。点「转化成我的」，它就变成你自己的格子。</p>

        <label>示例语言
          <select value={language} disabled={busy} onChange={e => void switchLanguage(e.target.value as LanguageChoice)}>
            <option value="auto">跟随系统</option><option value="zh">中文</option><option value="en">English</option>
          </select>
        </label>
        {undo !== undefined && (
          <p className="mp-guide-text">已换成{languageName(language)}示例。<button type="button" className="mp-text-btn mp-underline" disabled={busy} onClick={() => void undoSwitch()}>撤销</button></p>
        )}
        {count === 0 && (
          <p className="mp-guide-text"><button type="button" className="mp-text-btn mp-underline" disabled={busy} onClick={() => void run('recallAll', { lang: languageOf(language) })}>放回全部示例</button></p>
        )}

        <div className="mp-guide-foot">
          <p className="mp-guide-version">版本 {update?.currentVersion ?? '—'}</p>
          {update !== undefined && update.whatsNew.length > 0 && <ul className="mp-guide-notes">{update.whatsNew.map(line => <li key={line}>{line}</li>)}</ul>}
          {update?.updateAvailable === true && (
            <p className="mp-guide-text">有新版 {update.latestVersion} 可用。更新内容见 <a href={RELEASES} target="_blank" rel="noreferrer">GitHub</a>。</p>
          )}
          <p className="mp-guide-text">有想法或遇到问题，去小红书搜「瓦阿」进群。</p>
          <div className="mp-dialog-actions">
            <button type="button" className="mp-text-btn" onClick={() => void openWelcome().catch((e: Error) => setError(e.message))}>去演示站 ↗</button>
          </div>
        </div>
        {error && <p className="mp-error">{error}</p>}
      </div>
    </div>
  )
}
