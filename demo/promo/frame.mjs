/**
 * 画框：把几张截图按版式摆好，配上深色底和网格，返回一页 HTML。只管排版，不知道截的是什么。
 * 格式（format）决定画布大小；目前只有 wide（README 配图）。以后加 9:16、16:9、社交预览就在 FORMATS 里加一项。
 */
export const FORMATS = {
  wide: { width: 1200, height: 600 },
}

/** 每块截图在画布里的大小（CSS 像素），截图时按两倍拍，贴进来正好清晰 */
export function slot(layout, format) {
  const { width, height } = FORMATS[format]
  if (layout === 'pair') {
    const w = Math.floor((width - 3 * 48) / 2)
    return { width: w, height: Math.min(Math.round(w * 3 / 4), height - 150) }
  }
  throw new Error(`未知版式 ${layout}`)
}

/** 每套皮肤的字：英文用皮肤自己的拉丁字体，中文用这套皮肤显示中文时的字体（和 theme.ts 一致） */
const FONTS = {
  watercolor: { en: "'Palace EB Garamond'", zh: "'Palace Source Han Serif'" },
  pixel: { en: "'Palace Pixel'", zh: "'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif" },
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

export function frameHtml({ layout, format, tint, shots, fontsCss, base }) {
  const { width, height } = FORMATS[format]
  const s = slot(layout, format)
    // 每块身后一半画布：自己的网格加自己的光（没单独给色就用整张图的色）
  const halves = shots.map((x, i) => `<div class="half" style="left:${(i * 100) / shots.length}%;width:${100 / shots.length}%;background:radial-gradient(70% 70% at 50% 45%,${x.tint ?? tint}60,transparent 75%),${grid(x.grid, x.scale)}"></div>`).join('')
  const blocks = shots.map(x => {
    const f = FONTS[x.theme]
    const label = x.label === undefined ? '' : `<figcaption><span style="font-family:${f.en}">${x.label.en}</span><span class="zh" style="font-family:${f.zh}">${x.label.zh}</span></figcaption>`
    return `<figure><img src="${x.src}" width="${s.width}" height="${s.height}">${label}</figure>`
  }).join('')
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${fontsCss}
@font-face{font-family:'Palace Pixel';src:url(${base}assets/themes/pixel/fonts/PixelifySans.ttf)}
html,body{margin:0}
body{position:relative;width:${width}px;height:${height}px;overflow:hidden;background:#101317;color:#eef0f2}
.half{position:absolute;top:0;bottom:0;-webkit-mask:radial-gradient(75% 85% at 50% 45%,#000 30%,transparent 90%)}
main{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:48px}
figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:20px}
img{display:block;border-radius:12px;box-shadow:0 0 0 1px #ffffff24,0 20px 40px #0008}
figcaption{display:flex;align-items:baseline;gap:12px}
figcaption span{font-size:24px;letter-spacing:.02em}
figcaption .zh{font-size:15px;opacity:.7;letter-spacing:.1em}
</style></head><body>${halves}<main>${blocks}</main></body></html>`
}
