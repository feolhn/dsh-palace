/**
 * 配图场景（#188）：一个功能一个场景，只写「拍什么、什么底色和网格」，不写像素坐标。
 * 尺寸、语言是 shoot.mjs 的参数；版式和背景在 frame.mjs。要摆出特殊状态就改 demo/data，不改组件。
 *
 * tint：这张图的色相（深底上的一团光），几张图明度一致、色相不同；某块要不同的光就在 shot 里单写 tint。
 * shots：每块 UI 是演示站的一张截图。theme / view 写进 localStorage（和用户自己点出来的一样），
 *        zoom 是拍之前点几下「＋」（每下放大 1.2 倍），grid 是这块身后的网格。
 * label：一般的图不放字；只有皮肤图用标签顺带展示两套皮肤的字体，中英都写。
 */
export const SCENES = {
  skins: {
    layout: 'pair',
    tint: '#6f8fb8',
    shots: [
      { theme: 'watercolor', view: 'iso', zoom: 3, grid: 'iso-soft', tint: '#6f8fb8', label: { en: 'Watercolor', zh: '水彩' } },
      { theme: 'pixel', view: 'iso', zoom: 3, grid: 'iso-hard', tint: '#b9bdc6', label: { en: 'Pixel', zh: '像素' } },
    ],
  },
}
