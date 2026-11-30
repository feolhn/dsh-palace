import shareCss from './share/share.css?raw'
import { mountStandalone, PalaceStage } from './standalone.tsx'

/** 浏览器里的宫殿没有聊天后端：版式照抄 Harness 空对话的引导，点哪条都跳到 Codex 新对话，预填好、由用户发送。 */
mountStandalone(<PalaceStage />, ({ itemId, context, prompts = [], draft }) => {
  const lead = itemId === undefined ? '我在看我的记忆宫殿。' : `我在看${context ?? '这个格子'}（item_id=${itemId}）。`
  const prompt = (text = '') => `${lead}请先读取 palace_context${itemId ? `（item_id=${itemId}）` : ''}，再接着聊。${text}`
  const codex = (text = '') => `codex://new?prompt=${encodeURIComponent(prompt(text))}`
  return (
    <div className="mp-chat-intro mp-codex">
      <span className="mp-chat-mark" aria-hidden="true">✧</span>
      <p>在这里看宫殿，到 Codex 里聊。</p>
      {context && <p className="mp-chat-context">{context}</p>}
      <a className="mp-codex-go" href={codex(draft)}>在 Codex 中打开 <span aria-hidden="true">↗</span></a>
      {prompts.length > 0 && <span className="mp-chat-example">或者从这里聊起</span>}
      {prompts.map(t => <a key={t} className="mp-chat-prompt" href={codex(t)}>{t}</a>)}
      <details className="mp-codex-fallback">
        <summary>没有跳转？复制这段话到 Codex</summary>
        <textarea aria-label="带格子信息的对话内容" readOnly value={prompt(draft)} onFocus={event => event.currentTarget.select()} rows={4} />
      </details>
      <p className="mp-codex-hint">会在 Codex 里新开一个对话，内容预先填好，由你来发送。</p>
    </div>
  )
}, { extraCss: shareCss })
