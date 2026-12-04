/**
 * 出配图：node demo/promo/shoot.mjs [场景…]，产物在 assets/readme/<场景>.<语言>.jpg。
 * 流程：构建并起演示站 → 每块 UI 截一张演示站 → 交给 frame.mjs 排版 → 截整张画布。
 * 用的是 Playwright 自带的 Chromium（playwright-core 不会自动下载，第一次跑：npx playwright@1.60.0 install chromium）。
 */
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { frameHtml, slot } from './frame.mjs'
import { SCENES } from './scenes.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const out = resolve(root, 'assets/readme')
const LANGS = ['zh']           // 界面双语（#189）做完再加 'en'
const FORMAT = 'wide'
const PORT = 4198
/** 固定「今天」：进度、目标日期都按今天算，不固定的话配图过几个月会自己变成「已逾期」 */
const TODAY = new Date('2026-12-01T10:00:00')
/** 演示站自己的引导（箭头、安装按钮）不进配图 */
const HIDE_DEMO_CHROME = '.dm-pointer,.dm-install{display:none!important}'

const names = process.argv.slice(2).length > 0 ? process.argv.slice(2) : Object.keys(SCENES)
const server = spawn(process.execPath, [resolve(root, 'demo/build.mjs'), '--serve'], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] })
await new Promise((ok, fail) => { server.stdout.on('data', d => { if (String(d).includes('http://')) ok() }); server.on('exit', fail) })
const base = `http://127.0.0.1:${PORT}/`
const fontsCss = readFileSync(resolve(root, 'vendor/fonts/fonts.css'), 'utf8').replaceAll('url(fonts/', `url(${base}assets/fonts/`)

const browser = await chromium.launch()
try {
  for (const name of names) {
    const scene = SCENES[name]
    if (scene === undefined) throw new Error(`没有场景 ${name}`)
    const s = slot(scene.layout, FORMAT)
    for (const lang of LANGS) {
      const shots = []
      for (const shot of scene.shots) {
        // 每张截图一个干净的浏览器上下文：皮肤、视图互不串
        const ctx = await browser.newContext({ viewport: { width: s.width * 2, height: s.height * 2 }, locale: lang === 'zh' ? 'zh-CN' : 'en-US' })
        await ctx.addInitScript(([theme, view]) => {
          localStorage.setItem('dsh-palace:theme', theme)
          localStorage.setItem('dsh-palace:view', view)
        }, [shot.theme, shot.view])
        const page = await ctx.newPage()
        await page.clock.setFixedTime(TODAY)
        await page.goto(base)
        await page.addStyleTag({ content: HIDE_DEMO_CHROME })
        await page.evaluate(() => document.fonts.ready)
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(1200) // 等镜头动画停下
        for (let i = 0; i < (shot.zoom ?? 0); i++) await page.locator('.mp-zoom button').last().click()
        if (shot.zoom) await page.waitForTimeout(800)
        const scale = Number((await page.locator('.mp-zoom-reset').textContent()).replace('%', '')) / 100
        shots.push({ ...shot, scale, src: `data:image/png;base64,${(await page.screenshot()).toString('base64')}` })
        await ctx.close()
      }
      const ctx = await browser.newContext({ viewport: { width: 1200, height: 600 }, deviceScaleFactor: 2 })
      const page = await ctx.newPage()
      // 画框放在演示站同一个源下打开，字体和皮肤资源不跨域
      writeFileSync(resolve(root, 'demo/dist/promo-frame.html'), frameHtml({ layout: scene.layout, format: FORMAT, tint: scene.tint, shots, fontsCss, base }))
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
