/**
 * 配图场景（#188）：一个功能一个场景，只写「拍什么」，不写像素坐标。
 * 尺寸、语言是 shoot.mjs 的参数；版式和背景在 frame.mjs。要摆出特殊状态就改 demo/data，不改组件。
 * 几张图靠网格种类、窗口组合和皮肤区分；光的颜色取自画面本身（皮肤的底色），不另配色。
 *
 * shots：每块是演示站的一张截图，像用户一样点出来：
 *   theme / view   皮肤和视图（写进 localStorage，和用户自己选的一样）
 *   zoom           点几下「＋」（每下放大 1.2 倍），负数就点「−」缩小
 *   hover          鼠标停在哪一格
 *   open / chat    点开哪一格、再点「AI」打开对话
 *   crop           只截这几样（CSS 选择器）周围一块，撑成 3:2
 *   capture        只截这个元素
 *   grid           这块身后的网格（iso-soft / iso-hard），不写就没有
 * arcs：背景里画两根大电弧，从窗口后面穿过去（只取意思，不和窗口里的电弧对齐）。label：只有皮肤图用，顺带展示两套皮肤的字体。
 */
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
      { theme: 'watercolor', view: 'iso', zoom: -1, hover: 'c_8c8eca78f8', crop: ['.mp-arc-why', '.mp-cell[data-cell-id="c_8c8eca78f8"]'] },
      // 在洪堡自述第 1 卷里问 AI，它和「创造自然」有什么关联
      { theme: 'watercolor', view: 'iso', open: 'c_660bd56cbe', chat: true, capture: '.mp-chat' },
    ],
  },
}
