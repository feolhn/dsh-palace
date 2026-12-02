/**
 * 宫殿数据：全局共享一份，有人在看时每 1.5 秒查一次 rev，变了就重新拉取（AI 改了数据，界面能跟上）。
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { sampleLanguage, type CellSummary, type Item, type Palace } from '../../shared/palace.ts'
import { apiUrl, post, readJson } from '../api.ts'

interface State {
  palace?: Palace
  summaries: Record<string, CellSummary>
  dataDir?: string
  error?: string
  rev: number
}

let state: State = { summaries: {}, rev: 0 }
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined
let loading: Promise<void> | undefined
/** 这次加载刚播过示例：宫殿拿去显示一次欢迎语。 */
let seededNow = false
export function takeSeeded(): boolean { const v = seededNow; seededNow = false; return v }

function loadPalace() {
  return fetch(apiUrl('palace'), { cache: 'no-store' })
    .then(r => readJson<{ rev: number; palace: Palace; summaries: Record<string, CellSummary>; dataDir: string; needsSeed?: boolean }>(r))
}

function emit(next: State): void {
  state = next
  for (const l of listeners) l()
}

export function refreshPalace(): Promise<void> {
  loading ??= loadPalace()
    .then(async r => {
      const seeded = 'dsh-palace:seeded:' + r.dataDir
      if (!r.needsSeed || localStorage.getItem(seeded)) return r
      // 等播种结束再发布数据，首屏不会短暂显示空画布。
      await post('op', { op: 'seedSamples', args: { lang: sampleLanguage(navigator.language) } })
      localStorage.setItem(seeded, '1')
      seededNow = true
      return loadPalace()
    })
    .then(r => emit({ palace: r.palace, summaries: r.summaries, dataDir: r.dataDir, rev: r.rev }))
    .catch((error: Error) => emit({ ...state, error: error.message }))
    .finally(() => { loading = undefined })
  return loading
}

async function poll(): Promise<void> {
  if (document.visibilityState !== 'visible') return
  try {
    const { rev } = await readJson<{ rev: number }>(await fetch(apiUrl('rev'), { cache: 'no-store' }))
    if (rev !== state.rev) await refreshPalace()
  } catch {
    // Host 重启中：下一轮再试
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) {
    void refreshPalace()
    timer = setInterval(() => void poll(), 1500)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && timer !== undefined) {
      clearInterval(timer)
      timer = undefined
    }
  }
}

export function usePalace(): State {
  return useSyncExternalStore(subscribe, () => state)
}

/** 执行一个写操作（白名单见 host/routes.ts），成功后刷新。 */
export async function palaceOp<T = unknown>(op: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(apiUrl('op'), {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ op, args }),
  })
  const { result } = await readJson<{ result: T }>(response)
  await refreshPalace()
  return result
}

export async function getItem(id: string): Promise<Item> {
  return (await readJson<{ item: Item }>(await fetch(apiUrl('item', { id }), { cache: 'no-store' }))).item
}

/** 一个格子的内容；宫殿数据变了（rev 变化）就重新拉取。 */
export function useItem(id: string | undefined): { item?: Item; error?: string } {
  const { rev } = usePalace()
  const [state, setState] = useState<{ id?: string; item?: Item; error?: string }>({})
  useEffect(() => {
    if (id === undefined) return
    let alive = true
    getItem(id).then(item => alive && setState({ id, item }), (e: Error) => alive && setState({ id, error: e.message }))
    return () => { alive = false }
  }, [id, rev])
  return state.id === id ? state : {}
}

/** 电弧（#8，由联想算出，见 CONTRACT §8）。 */
export interface Arc { from: string; to: string; strands: number; why: string; lastAt: string }

/** 电弧列表；宫殿数据变了就重新拉取。enabled 为 false 时不请求（平面视图用不到）。 */
export function useArcs(enabled: boolean): Arc[] {
  const { rev } = usePalace()
  const [arcs, setArcs] = useState<Arc[]>([])
  useEffect(() => {
    if (!enabled) return
    let alive = true
    fetch(apiUrl('arcs'), { cache: 'no-store' })
      .then(r => readJson<{ arcs: Arc[] }>(r))
      .then(r => alive && setArcs(r.arcs), () => undefined)
    return () => { alive = false }
  }, [enabled, rev])
  return arcs
}
