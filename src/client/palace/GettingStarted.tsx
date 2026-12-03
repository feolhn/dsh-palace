/**
 * ⓘ 面板：当作设置页来做，左边一栏导航，右边一页内容。
 * 现在只有示例、版本、反馈、演示四项；以后皮肤、开关这些进来，往 SECTIONS 里加一项就行。
 */
import { useEffect, useState } from 'react'
import notes from '../../../whats-new.json'
import { openWelcome } from '../api.ts'
import { palaceOp } from './data.ts'
import { languageName, languageOf, preferredLanguage, rememberLanguage, type LanguageChoice } from './samples.ts'
import { checkUpdate, type UpdateStatus } from './update.ts'

const RELEASES = 'https://github.com/feolhn/dsh-palace/releases'

/** 导航名限两个字，栏才窄得下来。 */
type SectionId = 'samples' | 'version' | 'feedback' | 'demo'

const SECTIONS: { id: SectionId; label: string }[] = [
  { id: 'samples', label: '示例' },
  { id: 'version', label: '版本' },
  { id: 'feedback', label: '反馈' },
  { id: 'demo', label: '演示' },
]

/** 往期版本：随包的 whats-new.json 里当前版本以前的条目，新的在前。 */
const history = (current: string | undefined): [string, string[]][] =>
  Object.entries(notes as Record<string, string[]>)
    .filter(([v]) => v !== current)
    .sort((a, b) => b[0].localeCompare(a[0], undefined, { numeric: true }))

export function GettingStarted({ count, onClose }: { count: number; onClose: () => void }) {
  const [section, setSection] = useState<SectionId>('samples')
  const [language, setLanguage] = useState<LanguageChoice>(preferredLanguage)
  /** 最近一次换语言，可以撤销回去。 */
  const [undo, setUndo] = useState<{ token: string; from: LanguageChoice }>()
  const [update, setUpdate] = useState<UpdateStatus>()
  const [oldOpen, setOldOpen] = useState(false)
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

  const version = update?.currentVersion
  const old = history(version)

  return (
    <div className="mp-dialog-backdrop" onPointerDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}>
      <div className="mp-dialog mp-settings" role="dialog" aria-modal="true" aria-label="Memory Palace 设置">
        <nav className="mp-settings-nav" aria-label="设置">
          {SECTIONS.map(s => (
            <button key={s.id} type="button" aria-current={section === s.id ? 'page' : undefined}
              onClick={() => setSection(s.id)}>
              {s.label}
              {s.id === 'version' && update?.updateAvailable === true && <i className="mp-settings-dot" aria-hidden="true" />}
            </button>
          ))}
        </nav>

        <div className="mp-settings-body">
          <div className="mp-dialog-head">
            <h2>{SECTIONS.find(s => s.id === section)?.label}</h2>
            <button type="button" className="mp-text-btn" onClick={onClose}>关闭</button>
          </div>

          {section === 'samples' && (
            <>
              <p className="mp-guide-text">带浅色圆环的格子是示例，可以随便改、随便删。点「转化成我的」，它就变成你自己的格子。</p>
              {/* 三个选项直接摆出来，点一下就换，不用先展开下拉 */}
              <div className="mp-settings-row">
                <span>示例语言</span>
                <div className="mp-segmented" role="radiogroup" aria-label="示例语言">
                  {([['auto', '跟随系统'], ['zh', '中文'], ['en', 'English']] as const).map(([v, label]) => (
                    <button key={v} type="button" role="radio" aria-checked={language === v} disabled={busy}
                      onClick={() => { if (v !== language) void switchLanguage(v) }}>{label}</button>
                  ))}
                </div>
              </div>
              {undo !== undefined && (
                <p className="mp-guide-text">已换成{languageName(language)}示例。<button type="button" className="mp-text-btn mp-underline" disabled={busy} onClick={() => void undoSwitch()}>撤销</button></p>
              )}
              <div className="mp-settings-row">
                <span>示例格子</span>
                {count === 0
                  ? <button type="button" className="mp-pill" disabled={busy} onClick={() => void run('recallAll', { lang: languageOf(language) })}>放回全部示例</button>
                  : <button type="button" className="mp-pill" disabled={busy} onClick={() => void run('dismissSamples', {})}>收起全部示例 · {count}</button>}
              </div>
            </>
          )}

          {section === 'version' && (
            <>
              <p className="mp-guide-version">版本 {version ?? '—'}</p>
              {update !== undefined && update.whatsNew.length > 0 && <ul className="mp-guide-notes">{update.whatsNew.map(line => <li key={line}>{line}</li>)}</ul>}
              {update?.updateAvailable === true
                ? <p className="mp-guide-text">有新版 {update.latestVersion} 可用。<a href={RELEASES} target="_blank" rel="noreferrer">去升级</a>。</p>
                : update !== undefined && <p className="mp-guide-text">已经是最新的了。</p>}
              {old.length > 0 && (
                <p className="mp-guide-text"><button type="button" className="mp-text-btn mp-underline" onClick={() => setOldOpen(!oldOpen)}>{oldOpen ? '收起往期版本' : `往期版本（${old.length}）`}</button></p>
              )}
              {oldOpen && old.map(([v, lines]) => (
                <div key={v} className="mp-guide-old">
                  <p className="mp-guide-version">{v}</p>
                  <ul className="mp-guide-notes">{lines.map(line => <li key={line}>{line}</li>)}</ul>
                </div>
              ))}
              <p className="mp-guide-text"><a href={RELEASES} target="_blank" rel="noreferrer">全部更新记录 ↗</a></p>
            </>
          )}

          {section === 'feedback' && (
            <>
              <p className="mp-guide-text">有想法、遇到问题，或者想看看别人怎么用，去小红书搜「瓦阿」进群。</p>
              <p className="mp-guide-text">说清楚你在做什么、看到了什么，比一句「用不了」更容易被修好。</p>
            </>
          )}

          {section === 'demo' && (
            <>
              <p className="mp-guide-text">不想装插件也能先逛一圈：演示站里是一座只读的宫殿，格子随便挪，刷新就复原。</p>
              <div className="mp-dialog-actions">
                <button type="button" className="mp-text-btn mp-underline" onClick={() => void openWelcome().catch((e: Error) => setError(e.message))}>去演示站 ↗</button>
              </div>
            </>
          )}

          {error && <p className="mp-error">{error}</p>}
        </div>
      </div>
    </div>
  )
}
