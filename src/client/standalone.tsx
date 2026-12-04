import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import fontsCss from '../../vendor/fonts/fonts.css?raw'
import notebookCss from './notebook/notebook.css?raw'
import palaceCss from './palace/palace.css?raw'
import readerCss from './readers/reader.css?raw'
import { apiUrl, setStaticAssetBase } from './api.ts'
import { useLanguage } from './i18n.ts'
import { setChatSlot, type ChatSlot } from './chat/host.tsx'
import { Palace, type PalaceProps } from './palace/Palace.tsx'

export function PalaceStage({ className, ...props }: PalaceProps & { className?: string }) {
  // 换语言时从这里整棵重新渲染（t() 在渲染时取当前语言）
  const lang = useLanguage()
  return <div className={className} data-mp-host lang={lang} style={className === undefined ? { height: '100%' } : undefined}><Palace {...props} /></div>
}

/** 两个浏览器入口共用真实组件、皮肤和字体，数据与对话内容由入口提供。 */
export function mountStandalone(view: ReactNode, chat: ChatSlot, options: { staticAssets?: string; extraCss?: string } = {}): void {
  if (options.staticAssets !== undefined) setStaticAssetBase(options.staticAssets)
  setChatSlot(chat)
  const fonts = fontsCss.replace(/url\((fonts\/[^)]+)\)/g, (_, f: string) => `url("${apiUrl('asset', { f })}")`)
  const style = document.createElement('style')
  style.textContent = ['html, body, #app { margin: 0; height: 100%; }', fonts, notebookCss, palaceCss, readerCss, options.extraCss].filter(Boolean).join('\n')
  document.head.appendChild(style)
  createRoot(document.getElementById('app')!).render(view)
}
