import shareCss from './share/share.css?raw'
import { mountStandalone, PalaceStage } from './standalone.tsx'
import { updateViaCodex } from './palace/update.ts'
import { t } from './i18n.ts'

updateViaCodex()

/** 浏览器里的宫殿没有聊天后端：版式照抄 Harness 空对话的引导，点哪条都跳到 Codex 新对话，预填好、由用户发送。 */
mountStandalone(<PalaceStage onImport={draft => { location.href = `codex://new?prompt=${encodeURIComponent(draft)}` }} />, ({ itemId, context, prompts = [], draft }) => {
  const lead = itemId === undefined ? t('app.codexLeadPalace') : t('app.codexLeadItem', { context: context ?? t('app.thisCell'), id: itemId })
  const codex = (text = '') => `codex://new?prompt=${encodeURIComponent(`${lead}${t('app.codexReadContext')}${text}`)}`
  return (
    <div className="mp-chat-intro mp-codex">
      <span className="mp-chat-mark" aria-hidden="true">✧</span>
      <p>{t('app.codexIntro')}</p>
      {context && <p className="mp-chat-context">{context}</p>}
      <a className="mp-codex-go" href={codex(draft)}>{t('app.codexOpen')} <span aria-hidden="true">↗</span></a>
      {prompts.length > 0 && <span className="mp-chat-example">{t('app.chatExamplesOr')}</span>}
      {prompts.map(p => <a key={p} className="mp-chat-prompt" href={codex(p)}>{p}</a>)}
      <p className="mp-codex-hint">{t('app.codexHint')}</p>
    </div>
  )
}, { extraCss: shareCss })
