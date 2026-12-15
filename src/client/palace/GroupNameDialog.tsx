/**
 * 拖成新分组后弹出的命名框（#40，移植原型 #group-name-dialog）：标题必填（大字），副标题可选（标题上方的小字），哪种语言都行。
 * 关掉不填就保留默认名「新分组」，以后在分组顶部还能改。
 */
import { useState } from 'react'
import type { Cell } from '../../shared/palace.ts'
import { palaceOp } from './data.ts'
import { t } from '../i18n.ts'

export function GroupNameDialog({ group, onClose }: { group: Cell; onClose: () => void }) {
  const [zh, setZh] = useState('')
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const save = async () => {
    if (title.trim() === '' || busy) return
    setBusy(true)
    try {
      await palaceOp('updateCell', { id: group.id, title: title.trim(), subtitle: zh.trim() === '' ? null : zh.trim() })
      onClose()
    } catch {
      setError(t('palace.groupSaveFailed'))
      setBusy(false)
    }
  }

  return (
    <div className="mp-dialog-backdrop mp-glass-backdrop" onPointerDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}>
      <form className="mp-dialog mp-glass" onSubmit={e => { e.preventDefault(); void save() }}
        onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
        <div className="mp-glass-head">
          <h2>{t('palace.groupNameTitle')}</h2>
          <button type="button" aria-label={t('palace.cancel')} onClick={onClose}>×</button>
        </div>
        <label htmlFor="mp-group-title">{t('palace.groupTitle')}</label>
        <input id="mp-group-title" required maxLength={160} autoComplete="off" placeholder={t('palace.groupTitlePh')} autoFocus value={title} onChange={e => setTitle(e.target.value)} />
        <label htmlFor="mp-group-sub">{t('palace.groupSub')} <small>{t('palace.groupOptional')}</small></label>
        <input id="mp-group-sub" maxLength={80} autoComplete="off" placeholder={t('palace.groupSubPh')} value={zh} onChange={e => setZh(e.target.value)} />
        {error && <p className="mp-error" role="alert">{error}</p>}
        <div className="mp-glass-actions"><button type="submit" className="nb-link" disabled={title.trim() === '' || busy}>{t('palace.groupSave')}</button></div>
      </form>
    </div>
  )
}
