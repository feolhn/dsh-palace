/**
 * 画框：把几张截图排成一行，配上深色底、窗边的光和（可选的）网格、电弧，返回一页 HTML。
 * 只管排版，不知道截的是什么。格式（format）决定画布大小；目前只有 wide（README 配图），
 * 以后加 9:16、16:9、社交预览就在 FORMATS 里加一项。
 */
import { readFileSync } from 'node:fs'

export const FORMATS = {
  wide: { width: 1200, height: 600 },
}

const GAP = 64
/** 皮肤的底色：窗边透出的光就用它，光像是从画面里溢出来的 */
const glowOf = theme => JSON.parse(readFileSync(new URL(`../../vendor/themes/${theme}/theme.json`, import.meta.url), 'utf8')).background.color

/** 每套皮肤的字：英文用皮肤自己的拉丁字体，中文用这套皮肤显示中文时的字体（和 theme.ts 一致） */
const FONTS = {
  watercolor: { en: "'Palace EB Garamond'", zh: "'Palace Source Han Serif'" },
  pixel: { en: "'Palace Pixel'", zh: "'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif" },
}

/** 一行里每块的显示大小：等高，宽度按截图比例，整体塞进画布留边 */
export function layoutRow(aspects, format, reserve, side = 120) {
  const { width, height } = FORMATS[format]
  const h = Math.min(height - reserve, (width - side - GAP * (aspects.length - 1)) / aspects.reduce((a, b) => a + b, 0))
  return aspects.map(a => ({ width: Math.round(h * a), height: Math.round(h) }))
}

/**
 * 网格：和宫殿里同一种格子。轴测格子的边长跟着截图里的缩放走，窗外的网格和窗里的一样大。
 * soft 是水彩那种细线圆点，hard 是像素那种实线方点。
 */
function grid(kind, scale) {
  const B = 268 * scale / 2 // 截图按两倍拍，贴进来缩一半
  const u = B / Math.SQRT2, v = B / Math.sqrt(6)
  const hard = kind.endsWith('hard')
  const line = hard ? 'stroke="#ffffff" stroke-opacity=".26" stroke-width="1" shape-rendering="crispEdges"' : 'stroke="#ffffff" stroke-opacity=".2" stroke-width=".9"'
  const dot = hard ? `<rect x="-1.5" y="-1.5" width="3" height="3" fill="#fff" fill-opacity=".5"/>` : `<circle r="1.6" fill="#fff" fill-opacity=".45"/>`
  const w = 2 * u, h = 2 * v
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`
    + `<path d="M0 ${v}L${u} 0L${w} ${v}L${u} ${h}Z" fill="none" ${line}/>`
    + [[0, v], [u, 0], [w, v], [u, h]].map(([x, y]) => `<g transform="translate(${x} ${y})">${dot}</g>`).join('')
    + '</svg>'
  return `url('data:image/svg+xml,${encodeURIComponent(svg)}') center / ${w}px ${h}px`
}

export function frameHtml({ format, shots, arcs, fontsCss, base }) {
  const { width, height } = FORMATS[format]
  const labelled = shots.some(x => x.label !== undefined)
  // 有标签的话下面留出地方
  // 有背景电弧的图四周多留空，电弧才露得出来
  const sizes = layoutRow(shots.map(x => x.aspect), format, labelled ? 170 : arcs ? 190 : 110, arcs ? 300 : 120)
  const halves = shots.map((x, i) => x.grid === undefined ? ''
    : `<div class="half" style="left:${(i * 100) / shots.length}%;width:${100 / shots.length}%;background:${grid(x.grid, x.scale)}"></div>`).join('')
  const blocks = shots.map((x, i) => {
    const f = FONTS[x.theme]
    const label = x.label === undefined ? '' : `<figcaption><span style="font-family:${f.en}">${x.label.en}</span><span class="zh" style="font-family:${f.zh}">${x.label.zh}</span></figcaption>`
    // 窗口外一圈这块画面自己的光：截图把正中盖住了，光只能从窗边透出来
    return `<figure><img src="${x.src}" width="${sizes[i].width}" height="${sizes[i].height}" style="box-shadow:0 0 0 1px #ffffff24,0 0 70px ${glowOf(x.theme)}38">${label}</figure>`
  }).join('')
  // 背景的两根电弧：一根从左边画布外弯进来、穿过左窗从底下出去，一根从右窗顶上落下、往右下角去。
  // 画在窗口后面，画法照水彩皮肤的电弧（白色细线、一点晕光）；按窗口位置算，场景里不写坐标
  const arcSvg = arcs ? `<svg class="arcs" width="${width}" height="${height}"><defs><filter id="blur"><feGaussianBlur stdDeviation="4"/></filter></defs><g id="arcs"></g></svg>` : ''
  // 电弧按窗口位置算，脚本要放在窗口后面
  const arcScript = arcs ? `<script>
  const W = ${width}, H = ${height}
  const [a, b] = [...document.querySelectorAll('img')].map(el => el.getBoundingClientRect())
  const ax = a.left + a.width * .16, bx = b.left + b.width * .62
  const paths = [
    'M-80 ' + H * .7 + ' C40 ' + H * .2 + ' ' + ax + ' ' + H * .12 + ' ' + ax + ' ' + (H + 80),
    'M' + bx + ' -80 C' + bx + ' ' + H * .5 + ' ' + (W - 60) + ' ' + H * .45 + ' ' + (W + 80) + ' ' + H * .95,
  ]
  document.getElementById('arcs').innerHTML = paths.map(d =>
    '<path d="' + d + '" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="7" filter="url(#blur)"/>'
    + '<path d="' + d + '" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.3"/>').join('')
</script>` : ''
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${fontsCss}
@font-face{font-family:'Palace Pixel';src:url(${base}assets/themes/pixel/fonts/PixelifySans.ttf)}
html,body{margin:0}
body{position:relative;width:${width}px;height:${height}px;overflow:hidden;background:#101317;color:#eef0f2}
.half{position:absolute;top:0;bottom:0;-webkit-mask:radial-gradient(75% 85% at 50% 45%,#000 30%,transparent 90%)}
main{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:${GAP}px;z-index:1}
figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:20px}
img{display:block;border-radius:12px}
figcaption{display:flex;align-items:baseline;gap:12px}
figcaption span{font-size:24px;letter-spacing:.02em}
figcaption .zh{font-size:15px;opacity:.7;letter-spacing:.1em}
.arcs{position:absolute;inset:0}
</style></head><body>${halves}${arcSvg}<main>${blocks}</main>${arcScript}</body></html>`
}
