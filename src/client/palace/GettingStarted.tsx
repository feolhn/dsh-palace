/**
 * ⓘ 面板：当作设置页来做，左边一栏导航，右边一页内容。
 * 现在有语言、示例、版本、反馈、演示五项；以后皮肤、开关这些进来，往 SECTIONS 里加一项就行。
 */
import { useEffect, useState } from 'react'
import notes from '../../../whats-new.json'
import { openWelcome } from '../api.ts'
import { palaceOp } from './data.ts'
import { language, languageChoice, languageOf, setLanguageChoice, t, type Key, type LanguageChoice } from '../i18n.ts'
import { checkUpdate, updatesViaCodex, type UpdateStatus } from './update.ts'

const RELEASES = 'https://github.com/feolhn/dsh-palace/releases'

/** 导航名限两个字，栏才窄得下来。 */
type SectionId = 'language' | 'samples' | 'version' | 'feedback' | 'demo'

const SECTIONS: { id: SectionId; label: Key }[] = [
  { id: 'language', label: 'settings.language' },
  { id: 'samples', label: 'settings.samples' },
  { id: 'version', label: 'settings.version' },
  { id: 'feedback', label: 'settings.feedback' },
  { id: 'demo', label: 'settings.demo' },
]

/** 语言名用各自的写法，不跟着界面翻译：看不懂当前语言的人也认得出自己的那个。 */
const LANGUAGES: [LanguageChoice, string | Key][] = [['auto', 'language.auto'], ['zh', '中文'], ['en', 'English']]

/** 往期版本：随包的 whats-new.json 里当前版本以前的条目，新的在前。 */
const history = (current: string | undefined): [string, string[]][] =>
  Object.entries(notes as Record<string, { zh: string[]; en: string[] }>)
    .filter(([v]) => v !== current)
    .sort((a, b) => b[0].localeCompare(a[0], undefined, { numeric: true }))
    .map(([v, lines]) => [v, lines[language()]])

export function GettingStarted({ count, onClose }: { count: number; onClose: () => void }) {
  const [section, setSection] = useState<SectionId>('samples')
  const [choice, setChoice] = useState<LanguageChoice>(languageChoice)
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

  const switchLanguage = async (next: LanguageChoice) => {
    // 界面和示例一起换。实际语言没变（比如「跟随系统」换成同一种语言），或示例已经收起，只记偏好：
    // 不重建示例，免得冲掉用户在示例里写的东西，也不把收起的示例放回来；以后「放回全部示例」按新语言放
    // 失败就什么都不改：界面和画布都还是原来的语言
    if (count > 0 && languageOf(next) !== language() && await run('reseedSamples', { lang: languageOf(next) }) === undefined) return
    setChoice(next)
    setLanguageChoice(next)
  }

  const version = update?.currentVersion
  const old = history(version)

  return (
    <div className="mp-dialog-backdrop" onPointerDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}>
      <div className="mp-dialog mp-settings" role="dialog" aria-modal="true" aria-label={t('settings.title')}>
        <nav className="mp-settings-nav" aria-label={t('settings.nav')}>
          {SECTIONS.map(s => (
            <button key={s.id} type="button" aria-current={section === s.id ? 'page' : undefined}
              onClick={() => setSection(s.id)}>
              {t(s.label)}
              {s.id === 'version' && update?.updateAvailable === true && <i className="mp-settings-dot" aria-hidden="true" />}
            </button>
          ))}
        </nav>

        <div className="mp-settings-body">
          <div className="mp-dialog-head">
            <h2>{t(SECTIONS.find(s => s.id === section)?.label ?? 'settings.nav')}</h2>
            <button type="button" className="mp-text-btn" onClick={onClose}>{t('common.close')}</button>
          </div>

          {section === 'language' && (
            <>
              <p className="mp-guide-text">{t('language.hint')}</p>
              {/* 三个选项直接摆出来，点一下就换，不用先展开下拉 */}
              <div className="nb-seg" role="radiogroup" aria-label={t('settings.language')}>
                {LANGUAGES.map(([v, label]) => (
                  <button key={v} type="button" role="radio" aria-checked={choice === v} disabled={busy}
                    onClick={() => { if (v !== choice) void switchLanguage(v) }}>{v === 'auto' ? t(label as Key) : label}</button>
                ))}
              </div>
            </>
          )}

          {section === 'samples' && (
            <>
              <p className="mp-guide-text">{t('samples.intro')}</p>
              <div className="mp-settings-row">
                <span>{t('samples.cells')}</span>
                {count === 0
                  ? <button type="button" className="nb-btn" disabled={busy} onClick={() => void run('recallAll', { lang: language() })}>{t('samples.recallAll')}</button>
                  : <button type="button" className="nb-btn" disabled={busy} onBlur={() => setArmed(false)}
                    onClick={() => { if (!armed) { setArmed(true); return } setArmed(false); void run('dismissSamples', {}) }}>
                    {armed ? t('samples.dismissConfirm') : t('samples.dismiss', { n: count })}
                  </button>}
              </div>
            </>
          )}

          {section === 'version' && (
            <>
              <p className="mp-guide-version">{t('version.label', { v: version ?? '—' })}</p>
              {update !== undefined && update.whatsNew[language()].length > 0 && <ul className="mp-guide-notes">{update.whatsNew[language()].map(line => <li key={line}>{line}</li>)}</ul>}
              {/* 只在确认有新版时提示；断网、检查失败和没有新版都不说话 */}
              {update?.updateAvailable === true && (updatesViaCodex()
                ? <p className="mp-guide-new"><i className="mp-settings-dot" aria-hidden="true" />{t('version.newCodex', { v: update.latestVersion ?? '' })}</p>
                : <>
                  <p className="mp-guide-new"><i className="mp-settings-dot" aria-hidden="true" />{t('version.new', { v: update.latestVersion ?? '' })}</p>
                  <p className="mp-guide-text">{t('version.harnessBefore')} <code className="mp-code">dsh-palace</code><button type="button" className="mp-copy" onClick={() => void navigator.clipboard.writeText('dsh-palace').then(() => setCopied(true), () => undefined)}>{copied ? t('common.copied') : t('common.copy')}</button> {t('version.harnessAfter')}</p>
                </>)}
              {/* 预填好、由用户发送；数据目录和插件分开放，更新不碰数据，所以明说不用备份 */}
              {update?.updateAvailable === true && updatesViaCodex() && (
                <div className="mp-settings-actions">
                  <a className="nb-btn" href={`codex://new?prompt=${encodeURIComponent(t('version.codexPrompt', { v: update.latestVersion ?? '' }))}`}>{t('version.updateInCodex')}</a>
                </div>
              )}
              <div className="mp-settings-actions">
                {old.length > 0 && <button type="button" className="nb-btn" aria-expanded={oldOpen} onClick={() => setOldOpen(!oldOpen)}>{oldOpen ? t('version.hideOld') : t('version.showOld', { n: old.length })}</button>}
                <a className="nb-btn" href={RELEASES} target="_blank" rel="noreferrer">{update?.updateAvailable === true ? t('version.whatsNew') : t('version.allNotes')}</a>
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
            <p className="mp-guide-text">{t('feedback.text')}</p>
          )}

          {section === 'demo' && (
            <>
              <p className="mp-guide-text">{t('demo.text')}</p>
              <div className="mp-settings-actions">
                <button type="button" className="nb-btn" onClick={() => void openWelcome().catch((e: Error) => setError(e.message))}>{t('demo.open')}</button>
              </div>
            </>
          )}

          {error && <p className="mp-error">{error}</p>}
        </div>
      </div>
    </div>
  )
}
