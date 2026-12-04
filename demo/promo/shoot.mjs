/**
 * 出配图：pnpm promo [场景…]，产物在 assets/readme/<场景>.<语言>.jpg。
 * 流程：构建并起演示站 → 每块像用户一样点出来截一张 → 交给 frame.mjs 排版 → 截整张画布。
 * 用的是 Playwright 自带的 Chromium（playwright-core 不会自动下载，第一次跑：npx playwright@1.60.0 install chromium）。
 */
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { FORMATS, frameHtml } from './frame.mjs'
import { SCENES } from './scenes.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const out = resolve(root, 'assets/readme')
const LANGS = ['zh']           // 界面双语（#189）做完再加 'en'
const FORMAT = 'wide'
const PORT = 4198
/** 截图的浏览器窗口（CSS 像素，按两倍清晰度拍） */
const VIEWPORT = { width: 1200, height: 900 }
/** 固定「今天」：进度、目标日期都按今天算，不固定的话配图过几个月会自己变成「已逾期」 */
const TODAY = new Date('2026-12-01T10:00:00')
/** 演示站自己的引导（箭头、安装按钮）不进配图 */
const HIDE_DEMO_CHROME = '.dm-pointer,.dm-install{display:none!important}'

/** 几个元素合起来的外框，四周留点边，给了 aspect 就撑成那个宽高比，用来只截一块 */
async function cropBox(page, selectors, pad, aspect) {
  const boxes = []
  for (const sel of selectors) for (const el of await page.locator(sel).all()) {
    const b = await el.boundingBox()
    if (b !== null && b.width > 0) boxes.push(b)
  }
  // pad 可以是一个数，也可以是 [上, 右, 下, 左]
  const [t, r, btm, l] = Array.isArray(pad) ? pad : [pad, pad, pad, pad]
  const x0 = Math.min(...boxes.map(b => b.x)) - l, y0 = Math.min(...boxes.map(b => b.y)) - t
  const x1 = Math.max(...boxes.map(b => b.x + b.width)) + r, y1 = Math.max(...boxes.map(b => b.y + b.height)) + btm
  if (aspect === undefined) return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
  const width = Math.max(x1 - x0, (y1 - y0) * aspect), height = width / aspect
  return { x: (x0 + x1 - width) / 2, y: (y0 + y1 - height) / 2, width, height }
}

/** 拍一块：返回 PNG 和它的宽高比、宫殿缩放（网格要跟着缩放画） */
async function shoot(browser, base, shot, lang) {
  // 每块一个干净的浏览器上下文：皮肤、视图互不串
  // 只截一小块的要放大贴进画框，拍得更清楚一些
  const ctx = await browser.newContext({ viewport: shot.viewport ?? VIEWPORT, deviceScaleFactor: shot.crop ? 3 : 2, locale: lang === 'zh' ? 'zh-CN' : 'en-US' })
  try {
    await ctx.addInitScript(([theme, view]) => {
      localStorage.setItem('dsh-palace:theme', theme)
      localStorage.setItem('dsh-palace:view', view)
    }, [shot.theme, shot.view])
    const page = await ctx.newPage()
    await page.clock.setFixedTime(TODAY)
    await page.goto(base)
    await page.addStyleTag({ content: HIDE_DEMO_CHROME })
    // 只截一块时，宫殿标题落在边上只露半截，藏掉
    if (shot.crop) await page.addStyleTag({ content: '.mp-wordmark{visibility:hidden}' })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1200) // 等镜头动画停下
    // 上方的小东西：只留这一样可见、背景透明，截下来就是一张去了底的图
    const above = []
    for (const sel of shot.above ?? []) {
      // 图标的进度百分比不要
      const tag = await page.addStyleTag({ content: `html,body{background:none!important}body *{visibility:hidden!important}${sel},${sel} *{visibility:visible!important}.mp-moon-pct{visibility:hidden!important}` })
      // 光球会轻轻浮动，不能等它「静止」，直接按外框截；图标的图会伸出按钮外，连子元素一起算
      const clip = await cropBox(page, [sel, `${sel} *`], 10)
      above.push(`data:image/png;base64,${(await page.screenshot({ clip, omitBackground: true })).toString('base64')}`)
      await tag.evaluate(el => el.remove())
    }
    // 正数点「＋」，负数点「−」
    const zoomBtn = page.locator('.mp-zoom button').nth((shot.zoom ?? 0) > 0 ? 2 : 0)
    for (let i = 0; i < Math.abs(shot.zoom ?? 0); i++) await zoomBtn.click()
    if (shot.zoom) await page.waitForTimeout(800)
    const scale = Number((await page.locator('.mp-zoom-reset').textContent()).replace('%', '')) / 100
    if (shot.hover) { await page.hover(`.mp-cell[data-cell-id="${shot.hover}"]`); await page.waitForTimeout(600) }
    for (const sel of shot.click ?? []) { await page.locator(sel).first().click(); await page.waitForTimeout(1000) }
    if (shot.fill) { await page.locator(shot.fill.sel).fill(shot.fill.text[lang]); await page.locator(shot.fill.sel).blur() }
    if (shot.chat) {
      await page.locator('.mp-room-ai').click()
      await page.waitForTimeout(800)
      await page.locator('.dm-lines').evaluate(el => { el.scrollTop = 0 }) // 从第一句问话开始
    }
    let png
    if (shot.capture) png = await page.locator(shot.capture).screenshot()
    else if (shot.crop) png = await page.screenshot({ clip: await cropBox(page, shot.crop, shot.pad ?? 40, shot.aspect) })
    else png = await page.screenshot()
    const size = await page.evaluate(src => new Promise(ok => { const im = new Image(); im.onload = () => ok([im.width, im.height]); im.src = src }), `data:image/png;base64,${png.toString('base64')}`)
    return { ...shot, scale, above, ratio: size[0] / size[1], src: `data:image/png;base64,${png.toString('base64')}` }
  } finally {
    await ctx.close()
  }
}

const names = process.argv.slice(2).length > 0 ? process.argv.slice(2) : Object.keys(SCENES)
const server = spawn(process.execPath, [resolve(root, 'demo/build.mjs'), '--serve'], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] })
const browser = await chromium.launch()
try {
  await new Promise((ok, fail) => { server.stdout.on('data', d => { if (String(d).includes('http://')) ok() }); server.on('exit', fail) })
  const base = `http://127.0.0.1:${PORT}/`
  const fontsCss = readFileSync(resolve(root, 'vendor/fonts/fonts.css'), 'utf8').replaceAll('url(fonts/', `url(${base}assets/fonts/`)
  for (const name of names) {
    const scene = SCENES[name]
    if (scene === undefined) throw new Error(`没有场景 ${name}`)
    for (const lang of LANGS) {
      const shots = []
      for (const shot of scene.shots) shots.push(await shoot(browser, base, shot, lang))
      const { width, height } = FORMATS[FORMAT]
      const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 })
      const page = await ctx.newPage()
      // 画框放在演示站同一个源下打开，字体和皮肤资源不跨域
      writeFileSync(resolve(root, 'demo/dist/promo-frame.html'), frameHtml({ format: FORMAT, shots, arcs: scene.arcs, stair: scene.stair, fontsCss, base }))
      await page.goto(`${base}promo-frame.html`, { waitUntil: 'networkidle' })
      // 标签用的字只在这一页出现，显式等它们加载完再截
      await page.evaluate(() => Promise.all([...document.querySelectorAll('figcaption span')].map(el => document.fonts.load(`16px ${getComputedStyle(el).fontFamily}`, el.textContent))))
      const file = resolve(out, `${name}.${lang}.jpg`)
      await page.screenshot({ path: file, type: 'jpeg', quality: 86 })
      await ctx.close()
      console.log(`✓ ${file.slice(root.length + 1)}`)
    }
  }
} finally {
  await browser.close()
  server.kill()
}
