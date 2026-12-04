/**
 * 格子图标（#29）：16 个基础物体，每套皮肤各画一份（vendor/themes/<皮肤>/icons/）；皮肤还可以在 theme.json 的 icons.more 里多画一些，
 * 别的皮肤没有时借它的图显示。图片地址见 theme.ts 的 iconImage。
 * 图片在 77×77 图标框里的位置由皮肤的 icons.inset 决定（水彩往外扩 10，像素往里缩 6.5）。
 * 格子没选图标时按 id 固定挑一个：分组默认彩虹，书默认月亮以外的物体随机分配，但同一个格子永远是同一个。
 * 以后：让 AI 用代码画水彩 SVG，一句话生成新图标。
 */
import type { Cell } from '../../shared/palace.ts'
import { t, type Key } from '../i18n.ts'
import { knownIcon } from './theme.ts'

export const ICONS = [
  'moon', 'sun', 'rainbow', 'orange', 'open-book', 'shell', 'black-swan', 'snow-mountain',
  'earth', 'pufferfish', 'lotus-leaf', 'gold-coin', 'teardrop', 'mercury', 'venus', 'mars',
] as const

const POOL = ICONS.filter(k => k !== 'rainbow')

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export function iconOf(cell: Pick<Cell, 'id' | 'kind' | 'icon'>): string {
  if (cell.icon !== undefined && knownIcon(cell.icon)) return cell.icon
  if (cell.kind === 'group') return 'rainbow'
  return POOL[hash(cell.id) % POOL.length]
}

/** 选择器里每个图标下面的名字（词典 key，渲染时再 t()）。 */
export const ICON_NAMES: Record<string, Key> = {
  moon: 'palace.icon.moon', sun: 'palace.icon.sun', rainbow: 'palace.icon.rainbow', orange: 'palace.icon.orange',
  'open-book': 'palace.icon.open-book', shell: 'palace.icon.shell', 'black-swan': 'palace.icon.black-swan', 'snow-mountain': 'palace.icon.snow-mountain',
  earth: 'palace.icon.earth', pufferfish: 'palace.icon.pufferfish', 'lotus-leaf': 'palace.icon.lotus-leaf', 'gold-coin': 'palace.icon.gold-coin',
  teardrop: 'palace.icon.teardrop', mercury: 'palace.icon.mercury', venus: 'palace.icon.venus', mars: 'palace.icon.mars',
  'tennis-racket': 'palace.icon.tennis-racket', 'tennis-ball': 'palace.icon.tennis-ball', 'rock-climber': 'palace.icon.rock-climber', carabiner: 'palace.icon.carabiner',
  'climbing-shoe': 'palace.icon.climbing-shoe', 'chalk-bag': 'palace.icon.chalk-bag', badminton: 'palace.icon.badminton', 'running-shoe': 'palace.icon.running-shoe',
  cycling: 'palace.icon.cycling', 'swim-goggles': 'palace.icon.swim-goggles', surfing: 'palace.icon.surfing', skiing: 'palace.icon.skiing',
  'hiking-pack': 'palace.icon.hiking-pack', camping: 'palace.icon.camping', kayaking: 'palace.icon.kayaking', 'yoga-mat': 'palace.icon.yoga-mat',
  camera: 'palace.icon.camera', painting: 'palace.icon.painting', headphones: 'palace.icon.headphones', pottery: 'palace.icon.pottery',
  cooking: 'palace.icon.cooking', coffee: 'palace.icon.coffee', gardening: 'palace.icon.gardening', stargazing: 'palace.icon.stargazing',
  'hold-jug': 'palace.icon.hold-jug', 'hold-sloper': 'palace.icon.hold-sloper', 'hold-crimp': 'palace.icon.hold-crimp', 'hold-pinch': 'palace.icon.hold-pinch',
  'hold-pocket-one': 'palace.icon.hold-pocket-one', 'hold-pocket-two': 'palace.icon.hold-pocket-two', 'hold-horn': 'palace.icon.hold-horn', 'hold-rail': 'palace.icon.hold-rail',
  'hold-foot-chip': 'palace.icon.hold-foot-chip', 'hold-volume-triangle': 'palace.icon.hold-volume-triangle', 'hold-volume-diamond': 'palace.icon.hold-volume-diamond', 'hold-cluster': 'palace.icon.hold-cluster',
  door: 'palace.icon.door', fire: 'palace.icon.fire', snowboard: 'palace.icon.snowboard', 'alpine-skis': 'palace.icon.alpine-skis',
  gta6: 'palace.icon.gta6', motorcycle: 'palace.icon.motorcycle',
}

/** 选择器分组：岩点单独一组，门和火这类通用物体归「常用」，其余运动和爱好归「活动」。只有一组时不显示标题。 */
export function iconGroups(keys: string[]): { name: string; keys: string[] }[] {
  const base: readonly string[] = ICONS
  const groupOf = (k: string): Key => k.startsWith('hold-') ? 'palace.groupHolds' : base.includes(k) || k === 'door' || k === 'fire' ? 'palace.groupCommon' : 'palace.groupActivity'
  const order: Key[] = ['palace.groupCommon', 'palace.groupActivity', 'palace.groupHolds']
  return order.map(name => ({ name: t(name), keys: keys.filter(k => groupOf(k) === name) })).filter(g => g.keys.length > 0)
}
