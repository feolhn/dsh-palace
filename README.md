<!-- 头图（1280×640，不透明，也用作 GitHub 社交预览）：assets/readme/hero.png，出图后放在这里 -->

<p align="right"><b>简体中文</b> · <a href="README.en.md">English</a></p>

<h1 align="center">Memory Palace</h1>

<p align="center"><b>一个懂你在想什么的 AI</b></p>

<p align="center">把书、课、剧和随手的念头放进一座宫殿。<br>你只管记、只管聊，AI 帮你整理，也慢慢记住你。</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-palace"><img src="https://img.shields.io/npm/v/dsh-palace" alt="npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/feolhn/dsh-palace" alt="license"></a>
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.x-4d6bfe" alt="DeepSeek Harness"></a>
  <a href="https://awesome-dsh-plugin.com/"><img src="https://img.shields.io/badge/Awesome-DSH%20Plugin-fc60a8" alt="Awesome DSH Plugin"></a>
</p>

<p align="center">
  <a href="https://dsh-palace.pages.dev"><b>在线逛一逛</b></a> ·
  <a href="#安装"><b>安装</b></a> ·
  <a href="#反馈"><b>进群聊聊</b></a>
</p>

<br>

<h3 align="center">你只管记</h3>
<p align="center">书、课、剧、播客，或者一个突然冒出来的念头，都能放进一格。<br>不用先想怎么分类、怎么排计划，剩下的交给 AI。</p>
<p align="center"><img src="assets/readme/remember.zh.jpg" width="100%" alt="写一句，AI 建好一格，宫殿慢慢长出来"></p>

<h3 align="center">它记得你</h3>
<p align="center">带着一格具体的东西来聊，更容易说出真实的想法。<br>AI 把值得记住的部分记下来，下次开口，它接着上次的话题聊。</p>
<!-- 配图待出：assets/readme/memory.* -->

<h3 align="center">看见念头之间的联系</h3>
<p align="center">宫殿一键立起来，有联系的两格之间亮起电弧。<br>停在上面，看看它们为什么连在一起。</p>
<p align="center"><img src="assets/readme/links.zh.jpg" width="100%" alt="电弧上的备注，以及和 AI 聊这两本书的联系"></p>

<h3 align="center">边看边记</h3>
<p align="center">电子书在格子里打开就能读，划一句就成摘录；课和剧看完回来打个勾。<br>错题截图贴进对话，AI 帮你记下来。</p>
<!-- 配图待出：assets/readme/read.* -->

<h3 align="center">按自己的节奏来</h3>
<p align="center">书有目录，视频课自动带上分集，看到哪一目了然。<br>定一个看完的日子，落后了，每天该看多少会自己重算。</p>
<!-- 配图待出：assets/readme/plan.* -->

<h3 align="center">换一身皮肤</h3>
<p align="center">水彩、像素，一点就换。<br>每一格的图标也能换，把宫殿装扮成你喜欢的样子。</p>
<p align="center"><img src="assets/readme/skins.zh.jpg" width="100%" alt="水彩和像素两套皮肤"></p>

<br>

## 在哪里用

| | DeepSeek Harness（推荐） | ChatGPT 桌面端（测试版） | Claude |
|---|---|---|---|
| 看宫殿 | 就在 Harness 里 | 在浏览器里打开 | 开发中 |
| 和 AI 聊 | 在宫殿里直接聊 | 在 Codex 里聊 | 开发中 |

两边用的是同一座宫殿、同一份数据，换着用也不会乱。Harness 里体验最完整，下文没有特别说明的都是 Harness 里的样子。

## 安装

**DeepSeek Harness**（需要 0.2.x 桌面版，[去官网下载](https://www.deepseek.com/harness/)）

1. 打开插件安装界面，输入 `dsh-palace`，点安装。
2. 完全退出 Harness 再打开，左侧导航出现「Memory Palace」就装好了。

<details>
<summary><b>ChatGPT 桌面端（测试版）</b></summary>

<br>

只支持 Mac 和 Windows 的桌面端，网页版和手机 App 暂时用不了。

1. 进入 Codex，把这段话发给它，它要运行命令时点允许：

   ```text
   帮我安装 Memory Palace：运行 npm install -g dsh-palace && dsh-palace-mcp --install 。如果电脑上没有 Node.js 22 或更新的版本，先帮我装好。
   ```

2. 装好后完全退出 ChatGPT 再打开，在 Codex 里说「打开我的宫殿」，点链接就在浏览器里打开了。

和 Harness 的不同：聊天在 Codex 里进行；浏览器里的宫殿能看、能挪格子、能记卡片，点 AI 光球会跳回 Codex，接着聊你正在看的那一格。

</details>

## 试试这样说

装好后在左侧导航打开「Memory Palace」，第一次会看到几个示例格子，随便玩。想加点什么，直接跟 AI 说：

> 「新建一格，记下我在看的《漫长的季节》，我觉得它讲的是……」<br>
> 「这个视频课加进来：https://www.bilibili.com/video/BV…」<br>
> 「我 2027 年 9 月考试，帮我把这几本书排一下目标日期」

<details>
<summary><b>从 Obsidian 或微信读书导入</b></summary>

<br>

点 **＋**，选「从 Obsidian 导入」或「从微信读书导入」，按提示发送预填的消息。AI 会先告诉你将新增多少格子和卡片，你确认后才写入。

- **Obsidian**：每篇笔记成为一张想法卡片，跨格子的双链会连成电弧。原笔记库保持原样，再导入只补新增和改动的部分。
- **微信读书**：需要在官方页面登录后复制 `wrk-` 开头的 API Key，Key 只存在这台电脑上，不会发给 AI。以后说「同步一下微信读书」，会补上新划线和阅读进度。

</details>

## 数据存在哪

所有数据都是你电脑上的普通文件，默认在 `~/Documents/dsh-palace-data/`，复制这个文件夹就是备份。每天第一次改动前还会自动备份一份，保留最近 3 份。插件只记住你的 PDF、EPUB 在哪，不复制也不改动它们。

<details>
<summary>换个位置存放</summary>

<br>

在 Harness profile 的 `cordis.patch.yml` 里加上：

```yaml
- id: dsh-palace
  name: dsh-palace
  config:
    dataDir: /你想要的/目录
```

在 ChatGPT 里用的话，安装时多告诉 Codex 一句：「数据在 /你想要的/目录，安装时用 `DSH_PALACE_DATA_DIR` 指定它」。

</details>

## 常见问题

<details>
<summary>PDF 没有目录怎么办？</summary>

<br>

点书的图标就能在宫殿里连续阅读 PDF、缩放和按目录跳页，下次打开会回到上次读的那一页。「进度」里也可以用系统阅读器打开原文件。

PDF 里的文字如果可以选中，划选后就能问 AI 或记为摘录。点击摘录卡片上的页码，回到原文。纯图片扫描件需要先做 OCR 才能划选。

扫描版 PDF 常常没有目录。进入这本书，在缩略图里勾选目录所在的几页，AI 只读这几页就能生成目录。

</details>

<details>
<summary>目录或错题识别不出来？</summary>

<br>

当前选用的 AI 模型要支持看图。也可以自己截图发给 AI，说「生成《某书》的目录」。

</details>

<details>
<summary>旧版插件打不开新数据？</summary>

<br>

用旧版插件打开新版数据时只能查看；要继续编辑，请先升级插件。ⓘ 的「版本」里会告诉你怎么升级。

</details>

<details>
<summary>能换成英文界面吗？</summary>

<br>

能。在 ⓘ 的「语言」里选 English，界面和示例格子会一起换成英文。默认跟随系统语言。

</details>

## 反馈

小红书搜「瓦阿」或「memory palace」进群。也欢迎提 [Issue](https://github.com/feolhn/dsh-palace/issues)，想法和讨论请到 [Discussions](https://github.com/feolhn/dsh-palace/discussions)。

## 维护者

- [@feolhn](https://github.com/feolhn)：开发
- [@bbhh1226](https://github.com/bbhh1226)：界面与交互设计

<details>
<summary><b>参与开发</b></summary>

<br>

```sh
pnpm install
pnpm run setup    # 启用提交前的个人信息检查（只需一次）
pnpm build        # 生成 lib/（Host）和 client/（前端）
pnpm verify       # 合并前跑：类型检查 + 测试 + 个人信息检查 + 构建
```

从源码安装：先 `pnpm build`，再在插件安装界面填仓库文件夹的完整路径。开发说明见 [AGENTS.md](AGENTS.md)，接口约定见 [docs/CONTRACT.md](docs/CONTRACT.md)。

</details>

## 许可证

[MIT](LICENSE) © 2026 dsh-palace contributors。内置字体（思源宋体、EB Garamond）使用 [SIL OFL 1.1](vendor/fonts/OFL.txt)。
