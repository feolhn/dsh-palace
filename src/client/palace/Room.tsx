/**
 * 阅览室（#29 第二步，移植原型的 #room / #notes-panel）：点开书 / 笔记格子后，这一格在网格里展开（Palace 负责几何），
 * 里面是标题、备注、右上角图标（点了进入阅读）和笔记本；三个标签是画面顶上的舷窗（Palace 里的 RoomTabs）。
 */
import { useEffect, useState } from 'react'
import type { Cell, CellSummary, Palace } from '../../shared/palace.ts'
import { Notebook, type NotebookTab } from '../notebook/Notebook.tsx'
import { palaceOp } from './data.ts'
import { t } from '../i18n.ts'
import { ICON_NAMES, iconGroups, iconOf } from './icons.ts'
import { Moon } from './Moon.tsx'
import { iconChoices, iconImage, useThemeId } from './theme.ts'

export function tabsOf(summary: CellSummary | undefined): [NotebookTab, string][] {
  // 笔记格子没有原文，也就没有进度
  return summary?.source === undefined && (summary?.total ?? 0) === 0
    ? [['cards', t('palace.tabCards')], ['inspirations', t('palace.tabInspirations')]]
    : [['progress', t('palace.tabProgress')], ['cards', t('palace.tabCards')], ['inspirations', t('palace.tabInspirations')]]
}

/** 画面顶上的三个舷窗标签（原型 #note-tabs）。 */
export function RoomTabs({ summary, tab, onTab, style }: { summary?: CellSummary; tab: NotebookTab; onTab: (t: NotebookTab) => void; style?: React.CSSProperties }) {
  const tabs = tabsOf(summary)
  const current = tabs.some(([t]) => t === tab) ? tab : tabs[0][0]
  return (
    <nav className="mp-tabs" role="tablist" aria-label={t('palace.notebook')} style={style} onPointerDown={e => e.stopPropagation()}>
      {tabs.map(([t, label]) => (
        <button key={t} type="button" role="tab" aria-selected={current === t} onClick={() => onTab(t)}>
          <span className="mp-porthole" aria-hidden="true" /><span>{label}</span>
        </button>
      ))}
    </nav>
  )
}

export function Room({ palace, cellId, summary, sessionId, tab, onTab, onRead, onClose }: {
  palace: Palace; cellId: string; summary?: CellSummary; sessionId?: string
  tab: NotebookTab; onTab: (t: NotebookTab) => void; onRead: () => void; onClose: () => void
}) {
  const cell = palace.cells.find(c => c.id === cellId) as Cell
  const [title, setTitle] = useState(cell.title)
  const [subtitle, setSubtitle] = useState(cell.subtitle ?? '')
  const [error, setError] = useState<string>()
  const [armed, setArmed] = useState(false)
  const themeId = useThemeId()
  const [picking, setPicking] = useState(false)

  useEffect(() => {
    setTitle(cell.title)
    setSubtitle(cell.subtitle ?? '')
  }, [cell.id, cell.title, cell.subtitle])

  const run = (op: string, args: Record<string, unknown>) => palaceOp(op, { id: cell.id, ...args }).catch((e: Error) => { setError(e.message); throw e })
  const saveText = () => {
    if (title.trim() === cell.title && subtitle.trim() === (cell.subtitle ?? '')) return
    void run('updateCell', { title, subtitle: subtitle.trim() === '' ? null : subtitle }).catch(() => setTitle(cell.title))
  }
  const close = () => { saveText(); onClose() }
  const tabs = tabsOf(summary)
  const current = tabs.some(([t]) => t === tab) ? tab : tabs[0][0]
  const readable = summary?.source !== undefined || cell.href !== undefined

  return (
    <div className="mp-room-panel" onPointerDown={e => e.stopPropagation()}>
      <div className="mp-room-heading">
        <div className="mp-room-heading-text">
          <span className="mp-eyebrow">{cell.kind === 'book' ? 'READING ROOM' : 'NOTEBOOK'}</span>
          <input className="mp-room-sub" value={subtitle} placeholder={t('palace.subtitlePh')} onChange={e => setSubtitle(e.target.value)} onBlur={saveText}
            onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
          <input className="mp-room-title" value={title} onChange={e => setTitle(e.target.value)} onBlur={saveText}
            onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        </div>
        <div className="mp-room-moon">
          <Moon icon={iconOf(cell)} percent={summary?.percent} label={cell.href !== undefined ? t('palace.openInBrowser', { title: cell.title }) : readable ? t('palace.readBook', { title: cell.title }) : t('palace.changeIcon')}
            onOpen={readable ? onRead : () => setPicking(!picking)} />
          {readable && <button type="button" className="mp-text-btn mp-room-icon-btn" onClick={() => setPicking(!picking)}>{t('palace.changeIconBtn')}</button>}
        </div>
        {picking && (
          <div className={`mp-icon-picker ${iconChoices(themeId).length > 16 ? 'mp-many' : ''}`} role="listbox" aria-label={t('palace.pickIcon')}>
            {iconGroups(iconChoices(themeId)).map((g, _, all) => [
              all.length > 1 && <span key={g.name} className="mp-icon-group">{g.name}</span>,
              ...g.keys.map(k => (
                <button key={k} type="button" role="option" aria-selected={iconOf(cell) === k}
                  onClick={() => { void run('updateCell', { icon: k }); setPicking(false) }}>
                  <img {...iconImage(themeId, k)} alt="" draggable={false} />
                  <span>{ICON_NAMES[k] ? t(ICON_NAMES[k]) : k}</span>
                </button>
              )),
            ])}
          </div>
        )}
      </div>

      <Notebook id={cell.id} title={cell.title} subtitle={cell.subtitle} sessionId={sessionId} tab={current} onTab={onTab} onRead={onRead} hideTabs />

      {error && <p className="mp-error">{error}</p>}
      <div className="mp-room-footer">
        <button type="button" className="mp-text-btn" onClick={close}>{t('palace.backToPalace')}</button>
        <span className="mp-spacer" />
        {cell.parentId !== null && <button type="button" className="mp-text-btn" onClick={() => void run('moveCell', { parentId: null })}>{t('palace.ungroup')}</button>}
        <button type="button" className="mp-text-btn mp-danger"
          onClick={() => (armed ? void run('deleteCell', {}).then(onClose) : setArmed(true))}
          onBlur={() => setArmed(false)}>
          {armed ? t('palace.deleteAgain') : t('palace.delete')}
        </button>
      </div>
    </div>
  )
}
