/** 示例语言：用户选过一次就记住，只影响以后放回的示例。 */
import { sampleLanguage } from '../../shared/palace.ts'

const LANG_KEY = 'dsh-palace:samples-lang'

export type LanguageChoice = 'auto' | 'zh' | 'en'

export function preferredLanguage(): LanguageChoice {
  const saved = localStorage.getItem(LANG_KEY)
  return saved === 'zh' || saved === 'en' ? saved : 'auto'
}

export function rememberLanguage(choice: LanguageChoice): void {
  localStorage.setItem(LANG_KEY, choice)
}

/** 实际用哪一套；「跟随系统」看浏览器语言，不看宿主进程。 */
export function languageOf(choice: LanguageChoice): 'zh' | 'en' {
  return choice === 'auto' ? sampleLanguage(navigator.language) : choice
}

export const languageName = (choice: LanguageChoice): string => (languageOf(choice) === 'en' ? '英文' : '中文')
