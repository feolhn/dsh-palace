/** 版本和更新内容（#171）。宿主负责缓存，前端只管读。 */
import { apiUrl, post, readJson } from '../api.ts'

export interface UpdateStatus {
  currentVersion: string
  /** 当前版本的更新说明，中英各一份 */
  whatsNew: { zh: string[]; en: string[] }
  updateAvailable: boolean
  latestVersion: string | null
}

/** 读宿主已有的结果，不联网。 */
export function loadUpdateStatus(): Promise<UpdateStatus> {
  return fetch(apiUrl('update'), { cache: 'no-store' }).then(r => readJson<UpdateStatus>(r))
}

/** 每天最多真查一次，离线或失败都静默。 */
export function checkUpdate(): Promise<UpdateStatus> {
  return post<UpdateStatus>('check-update', {})
}

/** 浏览器宫殿（Codex）没有插件页，更新只能交给 Codex 去装；入口文件启动时声明一次。 */
let viaCodex = false
export function updateViaCodex(): void { viaCodex = true }
export const updatesViaCodex = (): boolean => viaCodex
