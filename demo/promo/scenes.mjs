/**
 * 配图场景（#188）：一个功能一个场景，只写「拍什么」，不写像素坐标。
 * 尺寸、语言是 shoot.mjs 的参数；版式和背景在 frame.mjs。要摆出特殊状态就改 demo/data，不改组件。
 * 几张图靠网格种类、窗口组合和皮肤区分；光的颜色取自画面本身（皮肤的底色），不另配色。
 *
 * shots：每块是演示站的一张截图，像用户一样点出来：
 *   theme / view   皮肤和视图（写进 localStorage，和用户自己选的一样）
 *   zoom           点几下「＋」（每下放大 1.2 倍），负数就点「−」缩小
 *   hover          鼠标停在哪一格
 *   click          依次点这几样（CSS 选择器），比如点开一格、点「＋」
 *   fill           往输入框里打一句话：{ sel, text: { zh, en } }
 *   chat           再点「AI」打开对话，从第一句看起
 *   crop           只截这几样（CSS 选择器）合起来的一块；pad 是四周留边（默认 40，或 [上, 右, 下, 左]），aspect 是撑成的宽高比（不写就不撑）
 *   weight         这块显示得多大（相对高度，默认 1）；内容多的块给大一点
 *   viewport       这块用多大的浏览器窗口拍（默认 1200×900）；面板会随窗口变宽，窄一点字显得大
 *   capture        只截这个元素
 *   above          先截这几样小东西（光球、图标），去掉背景，错落摆在这块上方；在其他动作之前截
 *   grid           这块身后的网格（iso-soft / iso-hard / flat-hard），不写就没有
 * stair：几块按阶梯错开，左高右低，数字是相邻两块错开多少像素。
 * arcs：背景里画两根大电弧，从窗口后面穿过去（只取意思，不和窗口里的电弧对齐）。label：只有皮肤图用，顺带展示两套皮肤的字体。
 */
const CELL = id => `.mp-cell[data-cell-id="${id}"]`

export const SCENES = {
  skins: {
    shots: [
      { theme: 'watercolor', view: 'iso', zoom: 3, grid: 'iso-soft', label: { en: 'Watercolor', zh: '水彩' } },
      { theme: 'pixel', view: 'iso', zoom: 3, grid: 'iso-hard', label: { en: 'Pixel', zh: '像素' } },
    ],
  },
  links: {
    arcs: true,
    shots: [
      // 停在「创造自然」上，连到它的几根电弧亮起来，弧顶是备注（书里的原话）；缩到三成多，备注字不变，显得满
      { theme: 'watercolor', view: 'iso', zoom: -1, hover: 'c_8c8eca78f8', crop: ['.mp-arc-why', CELL('c_8c8eca78f8')], aspect: 3 / 2 },
      // 在洪堡自述第 1 卷里问 AI，它和「创造自然」有什么关联
      { theme: 'watercolor', view: 'iso', click: [CELL('c_660bd56cbe')], chat: true, capture: '.mp-chat' },
    ],
  },
  // 你只管记：交给 AI → 长出一格 → 长成一片。上方是光球、一个图标、一群图标，下方是弹窗、阅览室、宫殿一角
  remember: {
    stair: 44,
    shots: [
      { theme: 'watercolor', view: 'flat', above: ['.mp-orb'], click: ['.mp-footer .mp-round:not(.mp-ai-orb)'],
        fill: { sel: '.mp-add-text', text: { zh: '最近在读《创造自然》，讲洪堡的那本', en: 'Reading The Invention of Nature, the one about Humboldt' } },
        capture: '.mp-dialog', weight: .72 },
      { theme: 'watercolor', view: 'iso', above: [`${CELL('c_8c8eca78f8')} .mp-moon`], click: [CELL('c_8c8eca78f8')],
        viewport: { width: 760, height: 900 }, crop: ['.mp-room-heading', '.nb-journey', ':nth-match(.nb-chapter, 3)'], pad: [18, 30, 6, 18], weight: 1.15 },
      { theme: 'watercolor', view: 'iso', zoom: 2,
        above: ['c_4ea93ef7a2', 'c_c67169f547', 'c_91f7cf89f9', 'c_a0186b35c7'].map(id => `${CELL(id)} .mp-moon`),
        crop: ['c_8c8eca78f8', 'c_91f7cf89f9', 'c_ce187ab20e'].map(CELL), aspect: 4 / 3, weight: 1.1 },
    ],
  },
}
