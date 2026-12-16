/**
 * 笔记本：一个书 / 笔记格子的内容，三个标签：进度 / 卡片 / 灵感。
 * 右侧栏（有对话，AI 功能能用）和全屏宫殿的详情里共用。
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  findSection, paceOf, progressOf, summaryOf, today,
  type Card, type CardType, type Inspiration, type Item, type Section,
} from '../../shared/palace.ts'
import { apiUrl, openSource } from '../api.ts'
import { canChat, sendText } from '../chat.ts'
import { t } from '../i18n.ts'
import { useItem } from '../palace/data.ts'
import { ConfirmButton, Overlay, useOp } from './common.tsx'
import { PagePicker } from './PagePicker.tsx'
import { ShareEditor } from '../share/ShareEditor.tsx'
import { EpubReader } from '../readers/EpubReader.tsx'
import { percentText } from '../palace/Moon.tsx'
import { Markdown } from '../markdown/Markdown.tsx'

export type NotebookTab = 'progress' | 'cards' | 'inspirations'

export function Notebook({ id, title, subtitle, sessionId, tab, onTab, onRead, hideTabs = false }: {
  id: string
  title: string
  /** 备注（作者、中文名……），分享卡片的出处用。 */
  subtitle?: string
  /** 右侧栏传入当前对话；全屏宫殿没有对话。 */
  sessionId?: string
  tab: NotebookTab
  onTab: (tab: NotebookTab) => void
  /** 「继续读」交给宫殿（在这一格里打开阅读器）；不给就自己弹出阅读器。 */
  onRead?: (loc?: string) => void
  /** 全屏阅览室里标签是画面顶上的舷窗，这里不画。 */
  hideTabs?: boolean
}) {
  const { item, error } = useItem(id)
  const [picking, setPicking] = useState(false)
  const [opError, setOpError] = useState<string>()

  if (item === undefined) return <div className="nb-muted nb-pad">{error ? t('notebook.loadFailed', { error }) : t('notebook.loading')}</div>
  if (picking) return <PagePicker item={item} title={title} sessionId={sessionId} onDone={() => setPicking(false)} />

  // 笔记格子没有原文，也就没有进度
  const tabs: [NotebookTab, string][] = item.source === null && item.chapters.length === 0
    ? [['cards', t('notebook.tabCards')], ['inspirations', t('notebook.tabInspirations')]]
    : [['progress', t('notebook.tabProgress')], ['cards', t('notebook.tabCards')], ['inspirations', t('notebook.tabInspirations')]]
  const current = tabs.some(([t]) => t === tab) ? tab : tabs[0][0]
  const count = (t: NotebookTab) => (t === 'cards' ? item.cards.length : t === 'inspirations' ? item.inspirations.length : undefined)

  return (
    <div className="nb">
      {!hideTabs && <div className="nb-tabs">
        {tabs.map(([t, label]) => (
          <button key={t} type="button" className={current === t ? 'nb-on' : ''} onClick={() => onTab(t)}>
            {label}{count(t) ? <small>{count(t)}</small> : null}
          </button>
        ))}
      </div>}
      {opError && <div className="nb-error" onClick={() => setOpError(undefined)}>{opError}</div>}
      {current === 'progress' && <ProgressTab key={item.targetDate ?? ''} item={item} title={title} subtitle={subtitle} onPick={() => setPicking(true)} onRead={onRead} onError={setOpError} />}
      {current === 'cards' && <CardsTab onRead={onRead} item={item} title={title} subtitle={subtitle} onError={setOpError} />}
      {current === 'inspirations' && <InspirationsTab item={item} title={title} sessionId={sessionId} onError={setOpError} />}
    </div>
  )
}

// ---------- 进度 ----------

/** 目标日期按设计稿显示成 YYYY.MM.DD。 */
const dotted = (d?: string) => (d ?? '').replaceAll('-', '.')

function ProgressTab({ item, title, subtitle, onPick, onRead, onError }: { item: Item; title: string; subtitle?: string; onPick: () => void; onRead?: () => void; onError: (m: string) => void }) {
  const run = useOp(onError)
  const [reading, setReading] = useState(false)
  const p = progressOf(item)
  const pace = paceOf(item)
  const finished = item.finishedAt !== undefined
  const percent = summaryOf(item).percent
  const video = item.source?.type === 'video'
  const unit = video ? t('notebook.unitEpisode') : t('notebook.unitSection')
  const picker = useRef<HTMLInputElement>(null)
  const saveDate = (value: string) => { if (value !== (item.targetDate ?? '')) void run('updateItem', { id: item.id, targetDate: value || null }) }

  let paceText = ''
  if (!finished && pace !== undefined && p.total > 0) {
    if (pace.remaining === 0) paceText = t('notebook.paceDone')
    else if (pace.daysLeft <= 0) paceText = t('notebook.paceOverdue', { n: pace.remaining, unit })
    else paceText = t('notebook.paceLeft', { days: pace.daysLeft, perDay: pace.perDay ?? '', unit })
  }
  const current = p.current && (p.current.chapter.title === p.current.section.title ? p.current.section.title : `${p.current.chapter.title} › ${p.current.section.title}`)

  return (
    <div className="nb-section nb-progress">
      {/* 设计稿 #40：左边大号百分比 + 正在读哪里，右边目标完成日期 */}
      <div className="nb-journey">
        <div className="nb-journey-main">
          <span className="nb-eyebrow">THE JOURNEY</span>
          <p className="nb-pct">{finished ? t('notebook.finished') : percent !== undefined ? percentText(percent) : t('notebook.noProgress')}</p>
          {/* 单行显示，放不下的部分省略；鼠标停留可看全文 */}
          {(() => {
            const line = current !== undefined && !finished ? `${p.done === 0 ? t('notebook.startHere') : t('notebook.upNext')} · ${current}` : t('notebook.tagline')
            return <small title={line}>{line}</small>
          })()}
        </div>
        {/* 点日期弹出系统日历（和原来一样），显示按设计稿写成 YYYY.MM.DD */}
        <div className="nb-target">{t('notebook.targetDate')}
          <button type="button" className={item.targetDate ? '' : 'nb-target-empty'}
            onClick={() => { const el = picker.current; if (!el) return; try { el.showPicker() } catch { el.focus(); el.click() } }}>
            {item.targetDate ? dotted(item.targetDate) : 'YYYY.MM.DD'}
          </button>
          <input ref={picker} type="date" className="nb-target-picker" tabIndex={-1} aria-label={t('notebook.targetDate')} value={item.targetDate ?? ''} onChange={e => saveDate(e.target.value)} />
          {paceText !== '' && <small className={pace?.overdue ? 'nb-danger' : undefined}>{paceText}</small>}
        </div>
      </div>

      {(item.source?.type === 'epub' || (item.source?.type === 'pdf' && onRead)) && (
        <div className="nb-row">
          <button type="button" className="nb-btn" onClick={() => (onRead ? onRead() : setReading(true))}>{item.position ? t('notebook.continueRead') : t('notebook.startRead')}</button>
        </div>
      )}
      {reading && <EpubReader item={item} title={title} subtitle={subtitle} onClose={() => setReading(false)} />}
      {item.source !== null && item.source.type !== 'epub' && !(item.source.type === 'pdf' && onRead) && (
        <div className="nb-row">
          <button type="button" className="nb-btn" onClick={() => void openSource(item.id, video ? p.current?.section.id : undefined).catch((e: Error) => onError(e.message))}>
            {video ? (p.current ? t('notebook.continueWatch') : t('notebook.openVideo')) : item.source.type === 'pdf' ? t('notebook.openPdf') : t('notebook.openSource')}
          </button>
        </div>
      )}

      {item.chapters.length === 0
        ? (
          <div className="nb-empty">
            <p>{t('notebook.noOutline')}</p>
            {item.source?.type === 'epub' && <p className="nb-small nb-muted">{t('notebook.epubOutlineHint')}</p>}
            {video && <p className="nb-small nb-muted">{t('notebook.videoOutlineHint')}</p>}
            {item.source?.type === 'pdf' && (
              <>
                <p className="nb-small nb-muted">{t('notebook.pdfOutlineHint')}</p>
                <button type="button" className="nb-btn" onClick={onPick}>{t('notebook.pickPages')}</button>
              </>
            )}
          </div>
        )
        : <Outline item={item} currentId={p.current?.section.id} onError={onError} />}

      <div className="nb-progress-foot">
        {p.total > 0 && <span>{t('notebook.sectionsRead', { done: p.done, total: p.total })}</span>}
        <span className="nb-spacer" />
        {item.source?.type === 'pdf' && item.chapters.length > 0 && <button type="button" className="nb-link" onClick={onPick}>{t('notebook.regenOutline')}</button>}
        {p.done > 0 && <ConfirmButton label={t('notebook.resetProgress')} confirmLabel={t('notebook.resetConfirm')} onConfirm={() => void run('resetProgress', { id: item.id })} />}
        <button type="button" className="nb-link" onClick={() => void run('updateItem', { id: item.id, finishedAt: finished ? null : today() })}>{finished ? t('notebook.markReading') : t('notebook.markFinished')}</button>
      </div>
    </div>
  )
}

function Outline({ item, currentId, onError }: { item: Item; currentId?: string; onError: (m: string) => void }) {
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({})
  const single = item.chapters.length === 1
  return (
    <div className="nb-outline">
      {item.chapters.map((c) => {
        const flat = c.sections.length === 1 && c.sections[0].title === c.title
        if (flat) return <SectionRow key={c.id} item={item} section={c.sections[0]} current={c.sections[0].id === currentId} onError={onError} />
        const done = c.sections.filter(s => s.done).length
        // 默认展开当前章；章少时全部展开
        const open = openMap[c.id] ?? (single || item.chapters.length <= 3 || c.sections.some(s => s.id === currentId))
        return (
          <div key={c.id}>
            {/* 只有一章时也显示章名：示例格子靠它写出作品真名（#180） */}
            <button type="button" className="nb-chapter" onClick={() => setOpenMap({ ...openMap, [c.id]: !open })}>
              <span>{open ? '▾' : '▸'}</span>{c.title}<small>{done}/{c.sections.length}</small>
            </button>
            {open && c.sections.map(s => <SectionRow key={s.id} item={item} section={s} current={s.id === currentId} indent onError={onError} />)}
          </div>
        )
      })}
    </div>
  )
}

function SectionRow({ item, section: s, current, indent = false, onError }: { item: Item; section: Section; current: boolean; indent?: boolean; onError: (m: string) => void }) {
  const run = useOp(onError)
  const toggle = () => void run('setSectionDone', { id: item.id, sectionId: s.id, done: !s.done })
  const video = item.source?.type === 'video'
  return (
    <div className={`nb-sec ${s.done ? 'nb-done' : ''} ${current ? 'nb-cur' : ''} ${indent ? 'nb-indent' : ''}`}>
      <input type="checkbox" checked={s.done} onChange={toggle} />
      <span className="nb-sec-title" onClick={toggle}>{s.title}</span>
      {/* 「学到这里」：鼠标移到哪一节，就在那一节旁边出现一个白色向下三角（#40） */}
      <span className="nb-sec-actions">
        <button type="button" className="nb-upto" title={t('notebook.upToHint')} aria-label={t('notebook.upToLabel', { title: s.title })} onClick={() => void run('markUpTo', { id: item.id, sectionId: s.id })}><i /></button>
        {video && <button type="button" className="nb-link" onClick={() => void openSource(item.id, s.id).catch((e: Error) => onError(e.message))}>{t('notebook.play')}</button>}
      </span>
      <span className="nb-spacer" />
      {item.source?.type === 'pdf' && s.loc && <small className="nb-muted">p{s.loc}</small>}
    </div>
  )
}

// ---------- 卡片 ----------

type Filter = 'all' | CardType | 'random'
const typeLabel = (type: CardType): string => t(`notebook.type_${type}`)

function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function CardsTab({ onRead, item, title, subtitle, onError }: { onRead?: (loc?: string) => void; item: Item; title: string; subtitle?: string; onError: (m: string) => void }) {
  const run = useOp(onError)
  const [filter, setFilter] = useState<Filter>('all')
  const [seed, setSeed] = useState(0)
  const [draft, setDraft] = useState('')
  const todo = item.cards.filter(k => k.type === 'mistake' && k.status === 'todo')
  const randomIds = useMemo(() => shuffle(todo).slice(0, 5).map(k => k.id), [seed]) // eslint-disable-line react-hooks/exhaustive-deps
  const types = (['excerpt', 'thought', 'mistake'] as const).filter(t => item.cards.some(k => k.type === t))

  const shown = filter === 'random'
    ? randomIds.map(id => item.cards.find(k => k.id === id)).filter((k): k is Card => k !== undefined)
    : [...item.cards].reverse().filter(k => filter === 'all' || k.type === filter)

  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const root = list.current
    if (!root) return
    const cards = Array.from(root.children) as HTMLElement[]
    // 保持列表顺序和编辑状态，只把每张卡定位到较短的一列。
    const layout = () => {
      const gap = parseFloat(getComputedStyle(root).rowGap)
      const heights = cards.map(card => card.offsetHeight)
      const bottom = [0, 0]
      cards.forEach((card, i) => {
        const col = bottom[0] <= bottom[1] ? 0 : 1
        card.style.left = col === 0 ? '0' : 'auto'
        card.style.top = bottom[col] + 'px'
        bottom[col] += heights[i] + gap
      })
      root.style.setProperty('--cards-height', Math.max(gap, ...bottom) - gap + 'px')
    }
    const observer = new ResizeObserver(layout)
    cards.forEach(card => observer.observe(card))
    layout()
    return () => observer.disconnect()
  }, [item.cards, filter, randomIds])

  const addThought = () => {
    if (draft.trim() === '') return
    void run('addCard', { id: item.id, type: 'thought', note: draft, sectionId: progressOf(item).current?.section.id }).then(ok => { if (ok) setDraft('') })
  }

  return (
    <div className="nb-section">
      <div className="nb-compose">
        <textarea value={draft} placeholder={t('notebook.thoughtPlaceholder')} rows={2} onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) addThought() }} />
        {draft.trim() !== '' && <button type="button" className="nb-btn" onClick={addThought}>{t('notebook.save')}</button>}
      </div>

      {(types.length > 1 || todo.length > 1) && (
        <div className="nb-chips">
          <button type="button" className={filter === 'all' ? 'nb-on' : ''} onClick={() => setFilter('all')}>{t('notebook.filterAll')}</button>
          {types.length > 1 && types.map(t => <button key={t} type="button" className={filter === t ? 'nb-on' : ''} onClick={() => setFilter(t)}>{typeLabel(t)}</button>)}
          {todo.length > 1 && <button type="button" className={filter === 'random' ? 'nb-on' : ''} onClick={() => { setSeed(seed + 1); setFilter('random') }}>{t('notebook.randomMistakes', { n: Math.min(5, todo.length) })}</button>}
        </div>
      )}

      {item.cards.length === 0 && (
        <p className="nb-hint">
          {t('notebook.cardsHint1')}<br />
          {t('notebook.cardsHint2')}
        </p>
      )}
      <div className="nb-cards" ref={list}>
        {shown.map(k => <CardView onRead={onRead} key={k.id} item={item} card={k} title={title} subtitle={subtitle} onError={onError} />)}
      </div>
    </div>
  )
}

function Question({ text }: { text: string }) {
  const ref = useRef<HTMLQuoteElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [long, setLong] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || expanded) return
    const measure = () => setLong(el.scrollHeight > el.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [text, expanded])
  return <>
    <blockquote ref={ref} className={expanded ? undefined : 'nb-clamped'}>{text}</blockquote>
    {long && <button type="button" className="nb-link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? t('notebook.hideQuestion') : t('notebook.showQuestion')}
    </button>}
  </>
}

function CardView({ onRead, item, card: k, title, subtitle, onError }: { onRead?: (loc?: string) => void; item: Item; card: Card; title: string; subtitle?: string; onError: (m: string) => void }) {
  const [sharing, setSharing] = useState(false)
  const run = useOp(onError)
  const [showAnswer, setShowAnswer] = useState(false)
  const [zoom, setZoom] = useState(false)
  const [editing, setEditing] = useState<string>()
  const where = findSection(item, k.sectionId)
  const image = k.image ? apiUrl('image', { name: k.image }) : undefined
  const sections = item.chapters.flatMap(c => c.sections.map(s => ({ id: s.id, label: c.title === s.title ? s.title : `${c.title} › ${s.title}` })))
  const saveNote = () => {
    if (editing === undefined) return
    void run('updateCard', { id: item.id, cardId: k.id, note: editing.trim() === '' ? null : editing }).then(ok => { if (ok) setEditing(undefined) })
  }

  return (
    <article className={`nb-card nb-${k.type} ${k.status === 'mastered' ? 'nb-mastered' : ''}`}>
      <header className="nb-row nb-small nb-muted">
        <span>{typeLabel(k.type)}{k.type === 'mistake' && k.status === 'mastered' ? t('notebook.masteredSuffix') : ''}</span>
        {sections.length > 0
          ? (
            <select value={where?.section.id ?? ''} title={t('notebook.moveSection')} onChange={e => void run('updateCard', { id: item.id, cardId: k.id, sectionId: e.target.value === '' ? null : e.target.value })}>
              <option value="">{t('notebook.uncategorized')}</option>
              {sections.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          )
          : <span className="nb-spacer" />}
        <span>{k.createdAt.slice(5, 10).replace('-', '.')}</span>
      </header>
      {image && <img className="nb-card-img" src={image} alt={t('notebook.originalImage')} onClick={() => setZoom(true)} />}
      {k.quote && (k.type === 'mistake' ? <Question text={k.quote} /> : <blockquote>{k.quote}</blockquote>)}
      {editing !== undefined
        ? (
          <div className="nb-compose">
            <textarea autoFocus value={editing} rows={3} onChange={e => setEditing(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveNote(); if (e.key === 'Escape') setEditing(undefined) }} />
            <div className="nb-row">
              <button type="button" className="nb-btn" onClick={saveNote}>{t('notebook.save')}</button>
              <button type="button" className="nb-link" onClick={() => setEditing(undefined)}>{t('notebook.cancel')}</button>
            </div>
          </div>
        )
        : k.note && <Markdown className="nb-note" text={k.note} />}
      <footer className="nb-row">
        {k.type === 'mistake' && (
          <button type="button" className="nb-link" onClick={() => void run('updateCard', { id: item.id, cardId: k.id, status: k.status === 'mastered' ? 'todo' : 'mastered' })}>
            {k.status === 'mastered' ? t('notebook.backToTodo') : t('notebook.mastered')}
          </button>
        )}
        {/* 看答案和其他操作放在一排，点一下展开、再点收起 */}
        {k.answer && <button type="button" className="nb-link" aria-expanded={showAnswer} onClick={() => setShowAnswer(!showAnswer)}>{showAnswer ? t('notebook.hideAnswer') : t('notebook.showAnswer')}</button>}
        {editing === undefined && <button type="button" className="nb-link" onClick={() => setEditing(k.note ?? '')}>{k.note ? t('notebook.editThought') : t('notebook.writeThought')}</button>}
        {k.type !== 'mistake' && (k.quote || k.note) && <button type="button" className="nb-link" onClick={() => setSharing(true)}>{t('notebook.share')}</button>}
        {onRead && k.type === 'excerpt' && k.loc && (item.source?.type === 'pdf' || (item.source?.type === 'epub' && k.loc.startsWith('epubcfi('))) && (
          <button type="button" className="nb-link" title={item.source.type === 'pdf' ? t('reader.backToPage', { page: k.loc }) : undefined} onClick={() => onRead(k.loc)}>{t('reader.original')}</button>
        )}
        <span className="nb-spacer" />
        <ConfirmButton label={t('notebook.delete')} confirmLabel={t('notebook.deleteConfirm')} onConfirm={() => void run('deleteCard', { id: item.id, cardId: k.id })} />
      </footer>
      {k.answer && showAnswer && <Markdown className="nb-answer" text={k.answer} />}
      {sharing && <ShareEditor itemId={item.id} card={k} title={title} subtitle={subtitle} onClose={() => setSharing(false)} />}
      {zoom && image && <Overlay onClose={() => setZoom(false)}><img src={image} alt={t('notebook.originalImage')} /></Overlay>}
    </article>
  )
}

// ---------- 灵感 ----------

function InspirationsTab({ item, title, sessionId, onError }: { item: Item; title: string; sessionId?: string; onError: (m: string) => void }) {
  const chatOk = canChat(sessionId)
  const [sent, setSent] = useState(false)
  const save = () => {
    if (!chatOk) return
    sendText(sessionId, t('notebook.saveInspirationPrompt', { title, id: item.id }))
      .then(() => setSent(true), (e: Error) => onError(e.message))
  }
  return (
    <div className="nb-section">
      {chatOk
        ? (
          <div className="nb-row">
            <button type="button" className="nb-btn" onClick={save}>{t('notebook.saveInspiration')}</button>
            {sent && <span className="nb-small nb-muted">{t('notebook.summarizing')}</span>}
          </div>
        )
        : <p className="nb-hint">{t('notebook.inspNoChat')}</p>}
      {item.inspirations.length === 0 && chatOk && (
        <p className="nb-hint">{t('notebook.inspEmpty')}</p>
      )}
      {[...item.inspirations].reverse().map(i => <InspirationView key={i.id} item={item} insp={i} onError={onError} />)}
    </div>
  )
}

function InspirationView({ item, insp, onError }: { item: Item; insp: Inspiration; onError: (m: string) => void }) {
  const run = useOp(onError)
  return (
    <article className="nb-insp">
      <header className="nb-row">
        <h3>{insp.title}</h3>
        <span className="nb-spacer" />
        <span className="nb-small nb-muted">{insp.createdAt.slice(0, 10)}</span>
      </header>
      <Markdown className="nb-insp-body" text={insp.body} />
      <footer className="nb-row">
        <span className="nb-spacer" />
        <ConfirmButton label={t('notebook.delete')} confirmLabel={t('notebook.deleteConfirm')} onConfirm={() => void run('deleteInspiration', { id: item.id, inspirationId: insp.id })} />
      </footer>
    </article>
  )
}
