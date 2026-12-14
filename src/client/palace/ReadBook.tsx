/**
 * 从宫殿直接进入阅读（点格子上的月亮）：EPUB 在插件里打开，PDF 由当前面板决定打开方式。
 */
import { useEffect, useState } from 'react'
import { useChatSlots } from '../chat/host.tsx'
import { t } from '../i18n.ts'
import { Dialog } from './Dialog.tsx'
import { progressOf } from '../../shared/palace.ts'
import { openSource } from '../api.ts'
import { EpubReader } from '../readers/EpubReader.tsx'
import { useItem } from './data.ts'

const SKIP_KEY = 'dsh-palace:skip-pdf-prompt'

export function ReadBook({ id, title, subtitle, onClose, onError }: { id: string; title: string; subtitle?: string; onClose: () => void; onError: (m: string) => void }) {
  const { item, error } = useItem(id)
  const slots = useChatSlots()
  const [prompt, setPrompt] = useState<'pdfLarge' | 'pdfExternal' | 'previewFailed'>()
  const [skip, setSkip] = useState(false)
  const path = item?.source?.type === 'pdf' ? item.source.path : undefined
  const external = item?.source?.type === 'video'

  const openOriginal = (section?: string) => {
    void openSource(id, section).catch((e: Error) => onError(e.message)).finally(onClose)
  }

  useEffect(() => {
    if (error) { onError(error); onClose(); return }
    if (external && item) { openOriginal(progressOf(item).current?.section.id); return }
    if (!path) return
    if (!slots?.previewPdf) {
      if (slots && localStorage.getItem(SKIP_KEY) !== '1') setPrompt('pdfExternal')
      else openOriginal()
      return
    }
    const ac = new AbortController()
    slots.previewPdf(path, ac.signal).then(opened => {
      if (ac.signal.aborted) return
      if (opened) onClose()
      else setPrompt('pdfLarge')
    }, () => { if (!ac.signal.aborted) setPrompt('previewFailed') })
    return () => ac.abort()
  }, [external, error, path]) // eslint-disable-line react-hooks/exhaustive-deps

  if (path) return prompt ? (
    <Dialog title={t('notebook.openPdf')} onClose={onClose} onSubmit={() => {
      if (prompt === 'pdfExternal' && skip) localStorage.setItem(SKIP_KEY, '1')
      openOriginal()
    }}>
      <p>{t(`notebook.${prompt}`)}</p>
      {prompt === 'pdfExternal' && <label><input type="checkbox" checked={skip} onChange={e => setSkip(e.target.checked)} /> {t('notebook.skipPrompt')}</label>}
      <div className="mp-dialog-actions"><button type="submit" autoFocus className="nb-btn">{t('notebook.openOriginal')}</button></div>
    </Dialog>
  ) : null
  if (item === undefined || external) return null
  return <EpubReader item={item} title={title} subtitle={subtitle} onClose={onClose} />
}
