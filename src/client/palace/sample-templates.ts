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
import groupZh from '../../../vendor/samples/group/zh.json'
import groupEn from '../../../vendor/samples/group/en.json'
import diaryZh from '../../../vendor/samples/diary/zh.json'
import diaryEn from '../../../vendor/samples/diary/en.json'
import weekendZh from '../../../vendor/samples/weekend/zh.json'
import weekendEn from '../../../vendor/samples/weekend/en.json'

const templates = {
  reading: { zh: readingZh, en: readingEn },
  exam: { zh: examZh, en: examEn },
  skill: { zh: skillZh, en: skillEn },
  series: { zh: seriesZh, en: seriesEn },
  notes: { zh: notesZh, en: notesEn },
  about: { zh: aboutZh, en: aboutEn },
  group: { zh: groupZh, en: groupEn },
  diary: { zh: diaryZh, en: diaryEn },
  weekend: { zh: weekendZh, en: weekendEn },
} as unknown as Record<SampleId, { zh: SampleTemplate; en?: SampleTemplate }>

let hostLanguage: (() => string) | undefined
export type SampleLanguagePreference = 'auto' | 'zh' | 'en'
const LANGUAGE_KEY = 'dsh-palace:sample-language'

export function setSampleHostLanguage(get: () => string): void { hostLanguage = get }
export function sampleLanguagePreference(): SampleLanguagePreference {
  const value = localStorage.getItem(LANGUAGE_KEY)
  return value === 'zh' || value === 'en' ? value : 'auto'
}
export function setSampleLanguagePreference(value: SampleLanguagePreference): void {
  if (value === 'auto') localStorage.removeItem(LANGUAGE_KEY)
  else localStorage.setItem(LANGUAGE_KEY, value)
}
export function sampleLanguage(): 'zh' | 'en' {
  const preference = sampleLanguagePreference()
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
    if (cell.sample === undefined && 'title' in cell) return cell
    const template = templateOf(cell.sample)
    return {
      ...cell, kind: cell.kind === 'group' ? 'group' : template?.kind ?? 'note', icon: template?.icon ?? 'open-book', subtitle: template?.subtitle,
      title: template?.title ?? (sampleLanguage() === 'en' ? 'Sample (please upgrade)' : '示例（请升级插件）'),
    }
  }) }
}
