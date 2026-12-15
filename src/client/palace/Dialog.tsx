import type { ReactNode } from 'react'
import { t } from '../i18n.ts'

export function Dialog({ title, onClose, onSubmit, children }: {
  title: string; onClose: () => void; onSubmit: () => void; children: ReactNode
}) {
  return (
    <div className="mp-dialog-backdrop" onPointerDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }}>
      <form className="mp-dialog" role="dialog" aria-label={title} onSubmit={e => { e.preventDefault(); onSubmit() }}
        onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
        <div className="mp-dialog-head">
          <h2>{title}</h2>
          <button type="button" className="nb-link" onClick={onClose}>{t('palace.cancel')}</button>
        </div>
        {children}
      </form>
    </div>
  )
}
