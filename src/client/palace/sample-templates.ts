import type { Cell, Palace, PalaceCanvas, SampleId, SampleTemplate } from '../../shared/palace.ts'
import readingZh from '../../../vendor/samples/reading/zh.json'
import readingEn from '../../../vendor/samples/reading/en.json'
import examZh from '../../../vendor/samples/exam/zh.json'
import examEn from '../../../vendor/samples/exam/en.json'
import skillZh from '../../../vendor/samples/skill/zh.json'
import skillEn from '../../../vendor/samples/skill/en.json'
import seriesZh from '../../../vendor/samples/series/zh.json'
import seriesEn from '../../../vendor/samples/series/en.json'
import notesZh from '../../../vendor/samples/notes/zh.json'
import notesEn from '../../../vendor/samples/notes/en.json'
import aboutZh from '../../../vendor/samples/about/zh.json'
import aboutEn from '../../../vendor/samples/about/en.json'

const templates = {
  reading: { zh: readingZh, en: readingEn },
  exam: { zh: examZh, en: examEn },
  skill: { zh: skillZh, en: skillEn },
  series: { zh: seriesZh, en: seriesEn },
  notes: { zh: notesZh, en: notesEn },
  about: { zh: aboutZh, en: aboutEn },
} as unknown as Record<SampleId, { zh: SampleTemplate; en?: SampleTemplate }>

let hostLanguage: (() => string) | undefined
export type SampleLanguagePreference = 'auto' | 'zh' | 'en'
let preference: SampleLanguagePreference = 'auto'

export function setSampleHostLanguage(get: () => string): void { hostLanguage = get }
export function sampleLanguagePreference(): SampleLanguagePreference { return preference }
export function setSampleLanguagePreference(value: SampleLanguagePreference): void { preference = value }
export function sampleLanguage(): 'zh' | 'en' {
  if (preference !== 'auto') return preference
  return /^(en)(?:-|$)/i.test(hostLanguage?.() || navigator.language || '') ? 'en' : 'zh'
}

export function templateOf(id: string | undefined): SampleTemplate | undefined {
  if (id === undefined || !Object.hasOwn(templates, id)) return undefined
  const set = templates[id as SampleId]
  return set[sampleLanguage()] ?? set.zh
}

export function sampleCanvas(raw: PalaceCanvas): Palace {
  return { ...raw, cells: raw.cells.map((cell): Cell => {
    if (cell.sample === undefined && 'kind' in cell) return cell
    const template = templateOf(cell.sample)
    return {
      ...cell, kind: template?.kind ?? 'note', icon: template?.icon ?? 'open-book', subtitle: template?.subtitle,
      title: template?.title ?? (sampleLanguage() === 'en' ? 'Sample (please upgrade)' : '示例（请升级插件）'),
    }
  }) }
}
