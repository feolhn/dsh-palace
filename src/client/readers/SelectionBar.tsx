import { t } from '../i18n.ts'

export function SelectionBar({ quote, onSave, onAsk, onClear }: {
  quote: string; onSave: () => void; onAsk?: (quote: string) => void; onClear: () => void
}) {
  return <div className="rd-select" onMouseDown={e => e.preventDefault()}>
    <span className="rd-quote">{quote}</span>
    <button type="button" className="rd-btn" onClick={onSave}>{t('reader.saveExcerpt')}</button>
    {onAsk && <button type="button" className="rd-text" onClick={() => { onClear(); onAsk(quote) }}>{t('reader.askAi')}</button>}
    <button type="button" className="rd-text" onClick={onClear}>{t('reader.cancel')}</button>
  </div>
}
