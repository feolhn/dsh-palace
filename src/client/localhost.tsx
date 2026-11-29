import shareCss from './share/share.css?raw'
import { mountStandalone, PalaceStage } from './standalone.tsx'

mountStandalone(<PalaceStage />, ({ itemId, context, draft }) => {
  const intro = itemId === undefined ? '我在看我的记忆宫殿，' : `我在看${context ?? '这个格子'}（item_id=${itemId}），`
  const link = `codex://new?prompt=${encodeURIComponent(intro + (draft ?? ''))}`
  return <p className="mp-chat-note"><a className="mp-text-btn" href={link}>去 Codex 聊</a></p>
}, { extraCss: shareCss })
