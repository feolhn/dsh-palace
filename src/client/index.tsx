/**
 * dsh-palace（Memory Palace）前端入口。注册四个位置：
 * 1. 右侧栏页面：和全屏同一个宫殿（窄一点而已，不维护两套界面）
 * 2. 右侧栏引导页里的入口卡片
 * 3. 对话标题栏右侧的书本按钮
 * 4. 左侧导航「学习」→ 全屏宫殿（v0.2，Memory Palace）
 */
import notebookCss from './notebook/notebook.css?raw'
import palaceCss from './palace/palace.css?raw'
import shareCss from './share/share.css?raw'
import readerCss from './readers/reader.css?raw'
import fontsCss from '../../vendor/fonts/fonts.css?raw'
import { apiUrl } from './api.ts'
import { Palace } from './palace/Palace.tsx'
import { themeRoot, useThemeId } from './palace/theme.ts'
import { t, useLanguage } from './i18n.ts'
import { Component, type ReactNode } from 'react'
import { bindChat } from './chat.ts'
import { bindSessions, CHAT_SLOT, ChatSlotPanel, SIDEBAR_CHAT_SLOT, ChatSlotsProvider, type ChatSlots } from './chat/host.tsx'

export const name = 'dsh-palace'
export const inject = ['slots', 'sidebarRightTabs', 'sidebarRight', 'remote', 'remote.workspaceFiles']

const TAB_ID = 'dsh-palace/palace'
const TAB_KIND = 'dshPalace'
const PANEL_ID = 'dsh-palace'

// 前端上下文只用到少量方法，这里给出最小类型
interface ClientContext {
  get(name: string): unknown
  effect(execute: () => () => void, label?: string): void
  slots: {
    inject(name: string, callback: () => (() => void) | void): void
    register(options: Record<string, unknown>, component: unknown): () => void
  }
  sidebarRightTabs: { register(definition: Record<string, unknown>): () => void }
  remote: { workspaceFiles: {
    stat(session: string, path: string, signal: AbortSignal): Promise<{ ok: true; value: { bytes?: number } } | { ok: false }>
  } }
  sidebarRight: {
    mounted: { getSnapshot(): string | undefined }
    openResource(address: string): void
    openTab(kind: string, options?: Record<string, unknown>): void
  }
}

function BookIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5V5a2 2 0 0 1 2-2h13v15H6.5A2.5 2.5 0 0 0 4 20.5 2.5 2.5 0 0 0 6.5 23H19v-5" />
      <path d="M9 7h6" />
    </svg>
  )
}

/** 界面出错时显示提示和「重新加载」，而不是整页空白。 */
class Guard extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {}
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error) { console.error('[dsh-palace]', error) }
  render() {
    if (this.state.error === undefined) return this.props.children
    return (
      <div style={{ padding: 32, fontSize: 12, lineHeight: 1.8 }}>
        <p>{t('app.crashed', { message: this.state.error.message })}</p>
        <button type="button" onClick={() => this.setState({ error: undefined })}>{t('app.reload')}</button>
      </div>
    )
  }
}

/**
 * 全屏面板和右侧栏页面：同一个宫殿。渲染器注入 SessionProvider / renderSlot（因为声明了 session 作用域的子 slot），
 * 交给宫殿里的 AI 对话用。data-mp-host：阅读器等浮层盖在这个容器上，不盖住 Harness 的界面。
 */
/** 皮肤的类名和 CSS 变量放在浮层容器上：宫殿、阅读器、分享卡片编辑器（portal 到这里）都跟着换。 */
function ThemeHost({ lang, children }: { lang: string; children: ReactNode }) {
  const skin = themeRoot(useThemeId())
  return <div data-mp-host lang={lang} className={skin.className} style={{ position: 'relative', height: '100%', overflow: 'hidden', ...skin.style }}>{children}</div>
}

function palacePanel(chatSlot: string, previewPdf?: ChatSlots['previewPdf']) {
  return function PalacePanel(props: Partial<ChatSlots>) {
    const slots = props.SessionProvider && props.renderSlot ? { SessionProvider: props.SessionProvider, renderSlot: props.renderSlot, chatSlot, previewPdf } : undefined
    // 换语言时从这里整棵重新渲染（t() 在渲染时取当前语言）
    const lang = useLanguage()
    return (
      <ThemeHost lang={lang}>
        <ChatSlotsProvider value={slots}><Guard><Palace /></Guard></ChatSlotsProvider>
      </ThemeHost>
    )
  }
}
const MainPanel = palacePanel(CHAT_SLOT)

function HeaderButton(props: { openShelf?: () => void }) {
  return (
    <button
      type="button"
      title="Memory Palace"
      aria-label="Memory Palace"
      onClick={() => props.openShelf?.()}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28,
        border: 0, borderRadius: 8, background: 'transparent', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer',
      }}
      onMouseEnter={e => (e.currentTarget.style.background = 'var(--dsw-alias-interactive-bg-hover)')}
      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
    >
      <BookIcon />
    </button>
  )
}

function PanelIcon({ size }: { size: number }) {
  return <BookIcon size={size} />
}

export function apply(ctx: ClientContext): void {
  // RC2 文档标签只接受带会话的文件地址，整份读取默认上限 32 MiB。
  const SidebarPanel = palacePanel(SIDEBAR_CHAT_SLOT, async (path, signal) => {
    const sidebar = ctx.sidebarRight
    const session = sidebar.mounted.getSnapshot()
    if (!session) throw new Error(t('notebook.previewFailed'))
    const result = await ctx.remote.workspaceFiles.stat(session, path, signal)
    signal.throwIfAborted()
    if (!result.ok || session !== sidebar.mounted.getSnapshot()) throw new Error(t('notebook.previewFailed'))
    if ((result.value.bytes ?? 0) > 32 * 1024 * 1024) return false
    // 对齐 Harness sessionFileAddress，保留绝对路径开头的空段和 Windows 盘符。
    const encode = (part: string) => encodeURIComponent(part).replace(/%3A/gi, ':')
    const file = path.replace(/\\/g, '/').split('/').map(encode).join('/')
    sidebar.openResource(`dsh-resource://file/session/${encode(session)}/${file}`)
    return true
  })
  bindChat(ctx)
  bindSessions(name => ctx.get(name))

  ctx.effect(() => {
    const style = document.createElement('style')
    style.dataset.plugin = 'dsh-palace'
    // 字体（#10）：随插件发布、默认加载；fonts.css 里的相对路径换成插件的资源接口
    const fonts = fontsCss.replace(/url\(fonts\/([^)]+)\)/g, (_, f: string) => `url("${apiUrl('asset', { f: `fonts/${f}` })}")`)
    style.textContent = [fonts, notebookCss, palaceCss, shareCss, readerCss].join('\n')
    document.head.appendChild(style)
    return () => style.remove()
  }, 'dsh-palace: styles')

  const openShelf = () => ctx.sidebarRight.openTab(TAB_KIND)

  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: TAB_ID,
    kind: TAB_KIND,
    title: () => 'Memory Palace',
    guide: [{ id: 'dsh-palace', order: 40, title: () => 'Memory Palace', description: () => t('app.guideDescription') }],
  }), 'dsh-palace: tab type')

  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: TAB_ID,
    children: { [SIDEBAR_CHAT_SLOT]: { kind: 'single', scope: 'session' } },
  }, SidebarPanel))

  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities',
    id: 'dsh-palace',
    order: -6,
    inject: () => ({ openShelf }),
  }, HeaderButton))

  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    children: { [CHAT_SLOT]: { kind: 'single', scope: 'session' } },
  }, MainPanel))
  for (const slot of [CHAT_SLOT, SIDEBAR_CHAT_SLOT]) ctx.slots.inject(slot, () => ctx.slots.register({ name: slot }, ChatSlotPanel))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 30,
    label: 'Memory Palace',
  }, PanelIcon))
}
