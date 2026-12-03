/**
 * ⓘ 面板：当作设置页来做，左边一栏导航，右边一页内容。
 * 现在只有示例、版本、反馈、演示四项；以后皮肤、开关这些进来，往 SECTIONS 里加一项就行。
 */
import { useEffect, useState } from 'react'
import notes from '../../../whats-new.json'
import { openWelcome } from '../api.ts'
import { palaceOp } from './data.ts'
import { languageOf, preferredLanguage, rememberLanguage, type LanguageChoice } from './samples.ts'
import { checkUpdate, updatesViaCodex, type UpdateStatus } from './update.ts'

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
  const [update, setUpdate] = useState<UpdateStatus>()
  const [oldOpen, setOldOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  /** 收起示例点第一下只是待确认，和画布上那个入口一样要确认一次 */
  const [armed, setArmed] = useState(false)
  const [copied, setCopied] = useState(false)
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
    // 实际语言没变（比如「跟随系统」换成同一种语言）只记偏好，不重建示例，免得冲掉用户在示例里写的东西
    // 失败就什么都不改：画布还是原来的语言
    if (languageOf(choice) !== languageOf(language) && await run('reseedSamples', { lang: languageOf(choice) }) === undefined) return
    setLanguage(choice)
    rememberLanguage(choice)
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
                <div className="nb-seg" role="radiogroup" aria-label="示例语言">
                  {([['auto', '跟随系统'], ['zh', '中文'], ['en', 'English']] as const).map(([v, label]) => (
                    <button key={v} type="button" role="radio" aria-checked={language === v} disabled={busy}
                      onClick={() => { if (v !== language) void switchLanguage(v) }}>{label}</button>
                  ))}
                </div>
              </div>
              <div className="mp-settings-row">
                <span>示例格子</span>
                {count === 0
                  ? <button type="button" className="nb-btn" disabled={busy} onClick={() => void run('recallAll', { lang: languageOf(language) })}>放回全部示例</button>
                  : <button type="button" className="nb-btn" disabled={busy} onBlur={() => setArmed(false)}
                    onClick={() => { if (!armed) { setArmed(true); return } setArmed(false); void run('dismissSamples', {}) }}>
                    {armed ? `再点一次收起（示例里写的也会删掉）` : `收起全部示例 · ${count}`}
                  </button>}
              </div>
            </>
          )}

          {section === 'version' && (
            <>
              <p className="mp-guide-version">版本 {version ?? '—'}</p>
              {update !== undefined && update.whatsNew.length > 0 && <ul className="mp-guide-notes">{update.whatsNew.map(line => <li key={line}>{line}</li>)}</ul>}
              {/* 只在确认有新版时提示；断网、检查失败和没有新版都不说话 */}
              {update?.updateAvailable === true && (updatesViaCodex()
                ? <p className="mp-guide-new"><i className="mp-settings-dot" aria-hidden="true" />有新版 {update.latestVersion}，让 Codex 帮你更新。</p>
                : <>
                  <p className="mp-guide-new"><i className="mp-settings-dot" aria-hidden="true" />有新版 {update.latestVersion}</p>
                  <p className="mp-guide-text">去 Harness 插件页搜索 <code className="mp-code">dsh-palace</code><button type="button" className="mp-copy" onClick={() => void navigator.clipboard.writeText('dsh-palace').then(() => setCopied(true), () => undefined)}>{copied ? '已复制' : '复制'}</button> 更新。</p>
                </>)}
              {/* 预填好、由用户发送；数据目录和插件分开放，更新不碰数据，所以明说不用备份 */}
              {update?.updateAvailable === true && updatesViaCodex() && (
                <div className="mp-settings-actions">
                  <a className="nb-btn" href={`codex://new?prompt=${encodeURIComponent(`帮我把 Memory Palace 更新到 ${update.latestVersion}：运行 npm install -g dsh-palace@${update.latestVersion} 。数据在单独的目录，更新不会动它，不用备份。装好后提醒我重启 Codex。`)}`}>在 Codex 中更新 ↗</a>
                </div>
              )}
              <div className="mp-settings-actions">
                {old.length > 0 && <button type="button" className="nb-btn" aria-expanded={oldOpen} onClick={() => setOldOpen(!oldOpen)}>{oldOpen ? '收起往期版本' : `往期版本（${old.length}）`}</button>}
                <a className="nb-btn" href={RELEASES} target="_blank" rel="noreferrer">{update?.updateAvailable === true ? '看看更新了什么 ↗' : '全部更新记录 ↗'}</a>
              </div>
              {oldOpen && old.map(([v, lines]) => (
                <div key={v} className="mp-guide-old">
                  <p className="mp-guide-version">{v}</p>
                  <ul className="mp-guide-notes">{lines.map(line => <li key={line}>{line}</li>)}</ul>
                </div>
              ))}
            </>
          )}

          {section === 'feedback' && (
            <p className="mp-guide-text">小红书搜「瓦阿」或「memory palace」进群。</p>
          )}

          {section === 'demo' && (
            <>
              <p className="mp-guide-text">不想装插件也能先逛一圈：演示站里是一座只读的宫殿，格子随便挪，刷新就复原。</p>
              <div className="mp-settings-actions">
                <button type="button" className="nb-btn" onClick={() => void openWelcome().catch((e: Error) => setError(e.message))}>去演示站 ↗</button>
              </div>
            </>
          )}

          {error && <p className="mp-error">{error}</p>}
        </div>
      </div>
    </div>
  )
}
