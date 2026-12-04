/**
 * 演示站入口（#107）：一座只读的宫殿，访客自己逛。
 * 宫殿、阅览室是插件的真实组件，数据来自 demo/data/（构建时算成 assets/demo/data.json）。
 * 对话面板里是素材包里的聊天记录；访客可以试发一句，下面提示装插件。挪格子、换图标在内存里生效，刷新复原。
 */
import { useEffect, useRef, useState } from 'react'
import { mountStandalone, PalaceStage } from '../../src/client/standalone.tsx'
import { setTheme, themeRoot, useThemeId } from '../../src/client/palace/theme.ts'
import { Markdown } from '../../src/client/markdown/Markdown.tsx'
import type { ChatLine, Snapshot } from '../snapshot.ts'
import { installFakeApi, loadDemo } from './fakeApi.ts'
import { dt } from './i18n.ts'
import { useLanguage } from '../../src/client/i18n.ts'

installFakeApi()

// 第一次来默认轴测视图：电弧只在轴测里画，一眼能看见格子连在一起
if (localStorage.getItem('dsh-palace:view') === null) localStorage.setItem('dsh-palace:view', 'iso')
// 第一次来默认像素皮肤（访客换过就按访客的）
if (localStorage.getItem('dsh-palace:theme') === null) setTheme('pixel')

/**
 * 第一次进来的镜头（轴测）。下面的 u、v 是屏幕方向的格子坐标：u = col − row 往右，v = col + row 往下。
 * 宽屏：整座宫殿（u −3…9，v −9.5…8，最上面是「臣服实验」，右边是箭头和字）尽量都露出来，1255×795 时约 39%；
 * 窄屏：从「臣服实验」（顶上 v ≈ −10）到箭头（尖在 u = 5、v ≈ 5，字写在箭头下面，约 150px 宽）都露出来，
 * 393px 宽约 23%，最小 20%。坐标对应 demo/data/palace.json 里的位置，挪了格子这里要跟着改。
 */
function startView(size: { w: number; h: number }): { col: number; row: number; scale: number } {
  const B = 268, perU = B / Math.SQRT2, perV = B / Math.sqrt(6)
  if (size.w > 760) {
    const scale = Math.min(0.7, Math.max(0.35, Math.min((size.w - 40) / (12 * perU), (size.h - 40) / (17.5 * perV))))
    return { col: (3 - 0.75) / 2, row: (-0.75 - 3) / 2, scale }
  }
  const scale = Math.max(0.2, Math.min(0.35, (size.w - 174) / (5 * perU), (size.h - 200) / (15.5 * perV)))
  // 横向：引导文字的右边离屏幕右边 8px（字约 150px 宽，写在箭头下面，箭头尖在 u = 5）
  // 纵向：「臣服实验」的图标顶（v ≈ −10）放在标题下面 y = 80，箭头和字就落在底栏上方
  const u = 5 - (size.w / 2 - 166) / (perU * scale), v = -10 - (80 - size.h / 2) / (perV * scale)
  return { col: (u + v) / 2, row: (v - u) / 2, scale }
}

/** 箭头指着的格子：「Personal Narrative」第 1 卷（第一本英文书） */
const POINT_AT = 'c_660bd56cbe'

/** 打开安装面板：对话里的「安装」、底栏「ⓘ」都发这个事件（不在同一棵组件树里，fakeApi.ts 里也用这个名字） */
const ASK_INSTALL = 'dm-ask-install'

/** 访客在演示里试发的话：只留在这个页面里（关掉面板再打开还在，刷新就没了） */
const tried = new Map<string, string[]>()

function DemoChat({ scope, lines }: { scope: string; lines: ChatLine[] | undefined }) {
  const [mine, setMine] = useState(() => tried.get(scope) ?? [])
  const [draft, setDraft] = useState('')
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [mine.length])
  const send = () => {
    const text = draft.trim()
    if (text === '') return
    const next = [...mine, text]
    tried.set(scope, next); setMine(next); setDraft('')
  }
  const empty = (lines === undefined || lines.length === 0) && mine.length === 0
  return (
    <div className="dm-chat-log">
      {empty
        ? <p className="mp-chat-note">{dt('demo.chatEmpty')}</p>
        : (
          <div className="dm-lines">
            {/* AI 的回答和插件里一样按 Markdown 显示，不露出 ** 这类符号 */}
            {(lines ?? []).map((l, i) => l.who === 'ai'
              ? <Markdown key={i} className="dm-line dm-ai" text={l.text} />
              : <p key={i} className={`dm-line dm-${l.who}`}>{l.text}</p>)}
            {/* 试发的话照常显示；下面接一行系统提示，不冒充 AI 回答 */}
            {mine.map((t, i) => (
              <div key={`t${i}`} className="dm-tried">
                <p className="dm-line dm-user">{t}</p>
                <p className="dm-system">{dt('demo.chatNote')}
                  <button type="button" className="mp-copy" onClick={() => dispatchEvent(new Event(ASK_INSTALL))}>{dt('demo.install')}</button></p>
              </div>
            ))}
            <div ref={end} />
          </div>
        )}
      <form className="dm-composer" onSubmit={(e) => { e.preventDefault(); send() }}>
        <textarea value={draft} rows={1} placeholder={dt('demo.composerPlaceholder')} aria-label={dt('demo.composerLabel')}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} />
        <button type="submit" className="dm-send" aria-label={dt('demo.send')} disabled={draft.trim() === ''}>↑</button>
      </form>
    </div>
  )
}

/** 「ⓘ」：打开「关于 Palace」分组。用插件自己的交互：轴测视图里分组是摊开的，先切回平面，再在分组格子上点一下 */
const ABOUT = 'c_ffffff0000' // 「关于 Palace」分组的 id（demo/data/palace.json）：访客能改分组名，不能按标题找
async function openAbout(): Promise<void> {
    const flat = document.querySelector<HTMLButtonElement>('.mp-view-toggle[aria-keyshortcuts="I"][aria-pressed="true"]')
  if (flat !== null) { flat.click(); await new Promise(r => setTimeout(r, 900)) }
  const el = document.querySelector(`.mp-cell[data-cell-id="${ABOUT}"]`)
  if (el === null) return
  const r = el.getBoundingClientRect(), at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, pointerId: 99, bubbles: true }
  el.dispatchEvent(new PointerEvent('pointerdown', at))
  await new Promise(r => setTimeout(r, 50)) // 等宫殿记下这次按下，再抬起
  el.dispatchEvent(new PointerEvent('pointerup', at))
}

function Demo() {
  useLanguage()
  const themeId = useThemeId()
  const skin = themeRoot(themeId)
  const [howto, setHowto] = useState<{ lead?: string }>()
  // 轻引导：箭头指着一本书，点开任意格子后就收起
  const [hint, setHint] = useState(true)
  useEffect(() => {
    const ask = () => setHowto({})
    const down = (e: PointerEvent) => { if ((e.target as Element | null)?.closest?.('.mp-cell')) setHint(false) }
    const about = () => { setHint(false); void openAbout() }
    addEventListener(ASK_INSTALL, ask)
    addEventListener('dm-about', about)
    addEventListener('pointerdown', down, true)
    return () => { removeEventListener(ASK_INSTALL, ask); removeEventListener('dm-about', about); removeEventListener('pointerdown', down, true) }
  }, [])

  return (
    <div className={`dm-root ${skin.className}`} style={skin.style}>
      <PalaceStage className="dm-stage" sampleTitlePages start={startView} footer={<Bgm theme={themeId} />} />
      {hint && <Pointer pixel={themeId === 'pixel'} />}
      <button type="button" className="dm-install" aria-expanded={howto !== undefined} onClick={() => setHowto(h => h === undefined ? {} : undefined)}>{dt('demo.install')}</button>
      {howto !== undefined && <HowTo lead={howto.lead} onClose={() => setHowto(undefined)} />}
    </div>
  )
}

/**
 * 像素箭头 +「点击试试吧！」：跟着那一格走（拖动、缩放都跟着）。每帧读一次格子在屏幕上的位置，
 * 格子是斜切后的菱形，外接矩形的右边中点就是菱形的右角，箭头尖贴在那里。
 */
function Pointer({ pixel }: { pixel: boolean }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const cell = document.querySelector(`.mp-cell[data-cell-id="${POINT_AT}"]`)
      const box = el.current
      if (box !== null) {
        if (cell === null) box.style.visibility = 'hidden'
        else {
          const r = cell.getBoundingClientRect()
          box.style.visibility = 'visible'
          box.style.transform = `translate(${Math.round(r.right + 6)}px, ${Math.round(r.top + r.height / 2)}px)`
        }
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div ref={el} className="dm-pointer" aria-hidden="true">
      {pixel
        ? <svg className="dm-arrow" viewBox="0 0 15 9" shapeRendering="crispEdges">{ARROW}</svg>
        // 水彩：一笔带弯的箭头，描边借宫殿里的水彩滤镜（#mp-watercolor-ring，Palace.tsx 里定义），边缘有点晕开
        : (
          <svg className="dm-arrow dm-arrow-soft" viewBox="0 0 60 36" aria-hidden="true">
            <path className="dm-arrow-wash" d="M58 22c-12-9-27-11-42-7" />
            <path className="dm-arrow-line" d="M58 22c-12-9-27-11-42-7 M24 7 14 15.5l11 7" />
          </svg>
        )}
      {/* 像素皮肤用像素字（截了这 6 个字的 Fusion Pixel），灰白字黑边 */}
      <span className="dm-say">{pixel ? <b>{dt('demo.pointer')}</b> : dt('demo.pointer')}</span>
    </div>
  )
}

/** 向左的像素箭头：# 描边，o 填色 */
const ARROW = [
  '....##.........',
  '...#o#.........',
  '..#oo#########.',
  '.#oooooooooooo#',
  '#ooooooooooooo#',
  '.#oooooooooooo#',
  '..#oo#########.',
  '...#o#.........',
  '....##.........',
].flatMap((line, y) => [...line].map((ch, x) => ch === '.' ? null
  : <rect key={`${x},${y}`} x={x} y={y} width="1" height="1" className={ch === '#' ? 'dm-arrow-edge' : 'dm-arrow-fill'} />))

/** 背景音乐：像素和水彩各一首，跟着皮肤换；访客第一次点页面时开始放，喇叭按钮可以关。放在底栏最右边 */
const BGM: Record<string, string> = { pixel: 'assets/demo/bgm/pixel.mp3', watercolor: 'assets/demo/bgm/watercolor.mp3' }
const audio = new Audio()
audio.loop = true

function Bgm({ theme }: { theme: string }) {
  const [on, setOn] = useState(false)
  // 访客第一次在页面上点一下或按一下键，就开始放（浏览器不许没点过就出声）。
  // 在这次点击里直接 play()，iOS 才认；点的是喇叭按钮本身就交给按钮自己处理
  useEffect(() => {
    const first = (e: Event) => {
      off()
      if ((e.target as Element | null)?.closest?.('.dm-bgm')) return
      const src = BGM[theme]
      if (src === undefined) return
      audio.src = src
      audio.play().then(() => setOn(true), () => {})
    }
    const off = () => { removeEventListener('pointerup', first, true); removeEventListener('keydown', first, true) }
    addEventListener('pointerup', first, true)
    addEventListener('keydown', first, true)
    return off
  }, []) // 只等第一次；之后换皮肤由下面的 effect 换歌
  useEffect(() => {
    const src = BGM[theme]
    if (!on || src === undefined) { audio.pause(); return }
    if (!audio.src.endsWith(src)) audio.src = src
    // 换皮肤时上一首的 play() 会被打断（AbortError），那不是播放失败，不关音乐
    audio.play().catch((e: Error) => { if (e.name !== 'AbortError') setOn(false) })
  }, [on, theme])
  return (
    <button type="button" className="mp-view-toggle mp-icon-only dm-bgm" aria-pressed={on} aria-label={on ? dt('demo.musicPause') : dt('demo.musicPlay')} title={on ? dt('demo.musicPause') : dt('demo.musicPlay')}
      onClick={() => setOn(o => !o)}>
      {/* 喇叭；放着的时候带声波，停着的时候是一个叉 */}
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4Z" />{on ? <path d="M16 9.5a3.5 3.5 0 0 1 0 5 M18.5 7a7 7 0 0 1 0 10" /> : <path d="m16.5 9.5 5 5 m0-5-5 5" />}</svg>
    </button>
  )
}

/** 安装：三个宿主并列（让人知道以后都能用），现在只有 DeepSeek Harness 能点开看步骤，和 README「安装」一节保持一致 */
const hosts = () => [
  { id: 'dsh', name: 'DeepSeek Harness', ready: true },
  { id: 'chatgpt', name: dt('demo.hostChatgpt'), ready: true },
  { id: 'claude', name: 'Claude', ready: false },
]

/** 小白不用开终端：把这段话交给 Codex，由它运行安装命令 */
const mcpAsk = () => dt('demo.mcpAsk')

function HowTo({ lead, onClose }: { lead?: string; onClose: () => void }) {
  const [open, setOpen] = useState<string>()
  const [copied, setCopied] = useState<string>()
  const MCP_ASK = mcpAsk()
  const copy = (text: string) => { void navigator.clipboard?.writeText(text).then(() => setCopied(text)) }
  return (
    <section className="dm-howto" aria-label={dt('demo.install')}>
      {lead !== undefined && <p className="dm-lead">{lead}</p>}
      <h2>{dt('demo.where')}</h2>
      {hosts().map(h => (
        <div key={h.id} className="dm-host">
          <button type="button" className="dm-host-name" disabled={!h.ready} aria-expanded={h.ready ? open === h.id : undefined}
            onClick={() => setOpen(o => o === h.id ? undefined : h.id)}>
            {h.name}<span className="dm-host-tag">{h.ready ? (open === h.id ? dt('demo.hostCollapse') : dt('demo.hostSteps')) : dt('demo.hostSoon')}</span>
          </button>
          {h.id === 'dsh' && open === 'dsh' && (
            <ol>
              <li>{dt('demo.dsh1a')}<a href="https://www.deepseek.com/harness/" target="_blank" rel="noreferrer">{dt('demo.dsh1b')}</a>{dt('demo.dsh1c')}</li>
              <li>{dt('demo.dsh2')}</li>
              <li>{dt('demo.dsh3a')}<code className="mp-code">dsh-palace</code><button type="button" className="mp-copy" onClick={() => copy('dsh-palace')}>{copied === 'dsh-palace' ? dt('demo.copied') : dt('demo.copy')}</button>{dt('demo.dsh3b')}</li>
              <li>{dt('demo.dsh4')}</li>
              <li>{dt('demo.dsh5')}</li>
            </ol>
          )}
          {h.id === 'chatgpt' && open === 'chatgpt' && (
            <ol>
              <li>{dt('demo.gpt1a')}<button type="button" className="mp-copy" onClick={() => copy(MCP_ASK)}>{copied === MCP_ASK ? dt('demo.copied') : dt('demo.copy')}</button>：
                <code className="mp-code dm-cmd">{MCP_ASK}</code>{dt('demo.gpt1b')}</li>
              <li>{dt('demo.gpt2')}</li>
              <li>{dt('demo.gpt3')}</li>
            </ol>
          )}
        </div>
      ))}
      {/* 请喜欢的人去 GitHub 点星：不说「开源」，说「免费、代码公开」，小白也看得懂 */}
      <p className="dm-star">{dt('demo.star')}
        <a href="https://github.com/feolhn/dsh-palace" target="_blank" rel="noreferrer">{dt('demo.starLink')}</a></p>
      <button type="button" className="dm-copy dm-close" onClick={onClose}>{dt('demo.close')}</button>
    </section>
  )
}


void loadDemo().then((d: Snapshot) => {
  mountStandalone(<Demo />, ({ scope }) => <DemoChat key={scope} scope={scope} lines={d.chats[scope]} />, { staticAssets: 'assets/' })
})
