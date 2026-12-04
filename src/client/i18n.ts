/**
 * 界面语言（#189）。词典按区域放在 i18n/ 下，每个文件导出 zh 和 en：
 * zh 是源头，en 用类型约束必须和 zh 的 key 一一对应（少一个就编译不过）。
 * 只翻界面文案；AI 提示词、工具描述和 Core 的报错保持中文。
 */
import { useSyncExternalStore } from 'react'
import { sampleLanguage } from '../shared/palace.ts'
import * as app from './i18n/app.ts'
import * as common from './i18n/common.ts'
import * as notebook from './i18n/notebook.ts'
import * as palace from './i18n/palace.ts'
import * as reader from './i18n/reader.ts'
import * as share from './i18n/share.ts'

const zh = { ...common.zh, ...app.zh, ...palace.zh, ...notebook.zh, ...reader.zh, ...share.zh }
const en: Record<keyof typeof zh, string> = { ...common.en, ...app.en, ...palace.en, ...notebook.en, ...reader.en, ...share.en }

export type Key = keyof typeof zh
export type Lang = 'zh' | 'en'
export type LanguageChoice = 'auto' | Lang

const KEY = 'dsh-palace:lang'
/** 旧版只有示例语言；没选过全局语言时沿用它，老用户的选择不丢。 */
const OLD_KEY = 'dsh-palace:samples-lang'

function readChoice(): LanguageChoice {
  try {
    const saved = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY)
    return saved === 'zh' || saved === 'en' ? saved : 'auto'
  } catch { return 'auto' }
}

/** 「跟随系统」看浏览器语言，不看宿主进程。 */
const resolve = (choice: LanguageChoice): Lang => (choice === 'auto' ? sampleLanguage(navigator.language) : choice)

let choice = readChoice()
let current = resolve(choice)
const listeners = new Set<() => void>()

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  // 侧栏和全屏各开一座宫殿时，一边换了语言，另一边跟着换
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { choice = readChoice(); current = resolve(choice); fn() } }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage) }
}

export const languageChoice = (): LanguageChoice => choice
export const language = (): Lang => current
export const languageOf = resolve

export function setLanguageChoice(next: LanguageChoice): void {
  choice = next
  current = resolve(next)
  try { localStorage.setItem(KEY, next) } catch { /* 存不了就只换这一次 */ }
  for (const fn of listeners) fn()
}

/** 当前界面语言。在面板根部调用一次，换语言时整棵树重新渲染。 */
export function useLanguage(): Lang {
  return useSyncExternalStore(subscribe, () => current)
}

/** 取一条文案，{name} 换成 vars 里的值。 */
export function t(key: Key, vars?: Record<string, string | number>): string {
  const text = (current === 'en' ? en : zh)[key]
  return vars === undefined ? text : text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m))
}
