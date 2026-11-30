# dsh-palace

[![npm](https://img.shields.io/npm/v/dsh-palace)](https://www.npmjs.com/package/dsh-palace)
[![license](https://img.shields.io/github/license/feolhn/dsh-palace)](LICENSE)
[![DeepSeek Harness](https://img.shields.io/badge/DeepSeek%20Harness-0.2.x-4d6bfe)](https://github.com/deepseek-ai/deepseek-harness)
[![Awesome DSH Plugin](https://img.shields.io/badge/Awesome-DSH%20Plugin-fc60a8)](https://awesome-dsh-plugin.com/)

> Memory Palace：一个懂你在想什么的 AI。支持 DeepSeek Harness 和 Codex（Claude 版在开发中）。把书、课、剧和随手的念头放进一座宫殿，你只管记、只管聊，AI 帮你整理，也慢慢记住你。

<p align="center">
  <img src="assets/demo-1.gif" width="49%" alt="轴测视图：书与书之间的电弧">
  <img src="assets/demo-3.gif" width="49%" alt="阅览室：进度与灵感">
</p>
<p align="center">
  <img src="assets/demo-4.gif" width="49%" alt="卡片与和书对话">
  <img src="assets/demo-5.gif" width="49%" alt="在格子里读 EPUB、摘录成分享卡片">
</p>

它适合任何「边看边记」的人：读闲书、啃教材、看网课、备考刷题，追剧、听播客，或者只是记下一个念头。你不用操心怎么分类、怎么排计划，记下来、聊一聊就好，剩下的交给 AI。

## 目录

- [在哪里用](#在哪里用)
- [背景](#背景)
- [宫殿里有什么](#宫殿里有什么)
- [安装](#安装)
- [使用](#使用)
- [数据存在哪](#数据存在哪)
- [常见问题](#常见问题)
- [维护者](#维护者)
- [参与贡献](#参与贡献)
- [许可证](#许可证)

## 在哪里用

| | DeepSeek Harness（推荐） | ChatGPT 桌面端（测试版） | Claude |
|---|---|---|---|
| 看宫殿 | 就在 Harness 里 | 在浏览器里打开 | 开发中 |
| 和 AI 聊 | 在宫殿里直接聊 | 在 Codex 里聊 | 开发中 |
| 安装 | 在插件界面输入名字 | 让 Codex 帮你装 | 开发中 |

在 Harness 里体验最完整：宫殿和对话在同一个窗口，AI 一直带着记忆。两边用的是同一座宫殿、同一份数据，换着用也不会乱。下文没有特别说明的，都是 Harness 里的样子。

## 背景

「记忆宫殿」是一种古老的记忆方法：把要记的东西放进脑海里一座房子的各个房间。这个插件把它画成了一座真的宫殿，每样你在意的东西占一格。

和对着空白对话框聊天不同，你是带着一格具体的东西来聊的：一本书、一部剧、一个念头。这样更容易说出真实的想法。聊的过程中，AI 会把值得记住的部分整理成记忆：这一格对你意味着什么、你最近在想什么、哪两格之间有联系。下次你在宫殿里开口，它会接着上次的话题聊。

## 宫殿里有什么

- **格子**：一格可以是一条笔记（一个念头、一档播客），也可以是一本书、一部剧或一门视频课。拖动可以排位置；把一格拖到另一格上，就合成一个分组。
- **阅览室**：点开一格进入。每格都有两页：
  - **卡片**：摘录（原话）、想法（你自己的话）、错题（做错的题）。
  - **灵感**：和 AI 聊完，一键把这次对话总结成一篇短文存下来。

  书和视频课还多一页**进度**：目录、看到哪、目标完成日期。落后了会自动重算每天该看多少。
- **AI 对话**：宫殿和每一格都能和 AI 聊，用的就是 Harness 自己的对话。只有宫殿里的对话会带上记忆，你在 Harness 里的其他对话不受影响。
- **立体视图**：点右下角的层叠图标（或按键盘 `I`），宫殿会立起来。你和 AI 都认同有联系的两格之间会连上电弧，鼠标停在格子上能看到为什么。
- **读原文**：EPUB 电子书直接在格子里读，点一个词就能翻译；选中一段可以记为摘录，也可以「问问 AI」。PDF 用你电脑上的阅读器打开，视频用浏览器打开，看完回来打勾。
- **皮肤**：有水彩和像素两套，点右下角的调色盘图标就能换。像素皮肤另外多了 42 个运动和爱好图标（攀岩、滑雪、网球、咖啡……）。

## 安装

### DeepSeek Harness（推荐）

**你需要**：DeepSeek Harness 桌面版（0.2.x）。还没有的话，先到 [DeepSeek Harness 官网](https://www.deepseek.com/harness/) 下载安装。

1. 打开 Harness，进入插件安装界面。
2. 输入 `dsh-palace`，点安装。
3. 完全退出 Harness，再重新打开。
4. 左侧导航出现「Memory Palace」，就装好了。

### ChatGPT 桌面端（测试版）

**你需要**：ChatGPT 桌面端（Mac 或 Windows）。ChatGPT 的网页版和手机 App 暂时用不了。

1. 打开 ChatGPT 桌面端，进入 Codex，把下面这段话复制给它：

   ```text
   帮我安装 Memory Palace：运行 npm install -g dsh-palace && dsh-palace-mcp --install 。如果电脑上没有 Node.js 22 或更新的版本，先帮我装好。
   ```

   Codex 要运行命令时会先问你，点允许就行。
2. 它说装好以后，完全退出 ChatGPT，再重新打开。
3. 进入 Codex，说「打开我的宫殿」。点它给出的链接，宫殿就在浏览器里打开了。

已经在 Harness 里用过的话，打开的就是你原来那座宫殿；没用过的话，会新建一座。

**从当前源码安装到 Codex**（适合使用本仓库中的改造版）：在仓库目录执行：

```sh
pnpm install --frozen-lockfile
pnpm build
node lib/mcp.js --install
```

安装器会备份 Codex 的 `config.toml`，只替换 `dsh-palace` 配置段。退出并重新打开你正在使用的 Codex 桌面端（或 ChatGPT 桌面端的 Codex），在新对话中说「打开我的宫殿」。源码安装后请保留仓库目录，每次更新后重新构建；移动仓库后需重新运行安装命令。

如果安装器提示配置格式复杂，可用 Codex CLI 注册：首次运行安装器时，默认数据会在写配置前初始化；随后运行 `codex mcp add dsh-palace -- node /仓库绝对路径/lib/mcp.js`（路径含空格时加引号）。自定义数据目录需已有 `palace.json`，用 `--env DSH_PALACE_DATA_DIR=/数据目录` 传给 `codex mcp add`。不需要配置 DeepSeek API Key。

## 使用

### 打开宫殿

- **Harness**：有三个入口，打开的是同一座宫殿：
  - 左侧导航的「Memory Palace」：全屏打开，看得最清楚；
  - 对话标题栏右侧的书本按钮：一边聊天一边看；
  - 右侧栏的「Memory Palace」卡片。
- **ChatGPT**：在 Codex 里说「打开我的宫殿」，点链接在浏览器里打开。

### 第一次打开

宫殿里已经有一格「什么是 Memory Palace」。点开会在浏览器里打开一座演示宫殿，可以随便逛逛。看完觉得用不上，删掉这个格子就行。以后想重看，点右下角的「ⓘ」。

### 从一条想法开始

1. 点右下角的 **＋**，写下一个念头，点「交给 AI」。AI 会替你建好这一格。
2. 点开这一格，在「卡片」里写下一条想法。
3. 点阅览室左边的 **AI**，和它聊聊这个想法。
4. 聊完点「把这次对话存成灵感」。AI 会顺手把值得记住的部分写进记忆。

以后在宫殿里聊天时，AI 会记得你记过什么、想过什么，也会帮你发现格子之间的联系。

### 放进一本书、一部剧或一门课

1. 点 **＋**：
   - 本地的 PDF 或 EPUB：点「选本地 PDF / EPUB」，目录会从书签或书里读出来。插件只记住文件在哪，**不会复制、也不会改动你的文件**。
   - 其他的直接写，比如书名、一个视频链接、「我在追《漫长的季节》」，点「交给 AI」。视频会带上分集目录：B 站直接读出每一集；YouTube、Netflix、爱奇艺、芒果 TV 等，AI 先建好格子，再问你要不要上网查分集（要花一两分钟）。
2. 读完一节，在「进度」里打个勾；鼠标移到某一节点「学到这里」，前面的会一起勾上。

### 直接跟 AI 说也行

不想点按钮，可以在对话里直接说：

- 「新建一格，记下我在看的《漫长的季节》，我觉得它讲的是……」
- 「把 ~/Documents/反脆弱.epub 放进宫殿」
- 「这个视频课加进来：https://www.bilibili.com/video/BV…」
- 「这本书和《反脆弱》有什么联系？」
- 「我 2027 年 9 月考试，帮我把这几本书排一下目标日期」
- 记错题：把错题截图粘贴到这本书的对话里，说「记错题」。

### 在 ChatGPT 里有什么不同

- 聊天在 Codex 里进行，上面这些话都可以直接对 Codex 说。
- 浏览器里的宫殿能看、能挪格子、能记卡片，但不能在里面聊天。点 AI 光球会跳回 Codex，新开一个对话，里面已经写好你正在看的是哪一格，接着打字就行。
- Codex 已支持查看宫殿、读取 PDF、新建与删除格子、记卡片、整理目录、设置目标日期、保存灵感、读写记忆以及连接和剪断电弧。删除格子前会确认，联系经你认可后才建立。
- 开始宫殿话题或切换格子时，Codex 通过 `palace_context` 读取背景；它不会像 Harness 一样把记忆自动注入每轮对话。
- 浏览器跳转会带上格子信息和读取记忆的提示；如果无法跳转，展开「没有跳转？复制这段话到 Codex」，复制到对话中即可。

## 数据存在哪

所有数据都在你自己的电脑上，默认放在 `~/Documents/dsh-palace-data/`（「文稿」文件夹里的 `dsh-palace-data`）。都是普通文件，复制这个文件夹就是备份：

- `palace.json`：宫殿里每一格的位置
- `items/`：每一格的目录、进度、卡片和灵感
- `images/`：错题截图
- `memory/`：AI 的记忆（你读过什么、想过什么）

每天第一次改动前，会自动备份一份到这个文件夹里的隐藏文件夹 `.snapshots/`，保留最近 3 份。

想换个位置存放，可以在 Harness profile 的 `cordis.patch.yml` 里加上：

```yaml
- id: dsh-palace
  name: dsh-palace
  config:
    dataDir: /你想要的/目录
```

换了位置又想在 ChatGPT 里用，安装时多告诉 Codex 一句：「数据在 /你想要的/目录，安装时用 `DSH_PALACE_DATA_DIR` 指定它」。

用旧版插件打开新版数据时，仍能查看内容；要继续编辑，请先升级插件。

## 常见问题

**PDF 没有目录怎么办？**　扫描版 PDF 常常没有目录。进入这本书，在缩略图里勾选目录所在的几页，AI 只读这几页就能生成目录，不用把整本书交给 AI。

**目录或错题识别不出来？**　当前选用的 AI 模型要支持看图。也可以自己截图发给 AI，说「生成《某书》的目录」。

**错题截图没存上？**　截图要直接粘贴在对话里。截图没存上时，题目文字也照样会记下来。

**界面字体需要另外装吗？**　不用。插件自带思源宋体和 EB Garamond。

## 维护者

- [@feolhn](https://github.com/feolhn)：开发
- [@bbhh1226](https://github.com/bbhh1226)：界面与交互设计

## 参与贡献

欢迎提 [Issue](https://github.com/feolhn/dsh-palace/issues) 和 Pull Request，想法和讨论请到 [Discussions](https://github.com/feolhn/dsh-palace/discussions)。

想自己改代码的话：

```sh
pnpm install
pnpm run setup    # 启用提交前的个人信息检查（只需一次）
pnpm build        # 生成 lib/（Host）和 client/（前端）
pnpm test         # 测试（core / host / AI 工具）
pnpm verify       # 合并前跑：类型检查 + 测试 + 个人信息检查 + 构建
```

从源码安装：先 `pnpm build`，再在插件安装界面填仓库文件夹的完整路径。每次改完代码都要重新 `pnpm build`，再重启 Harness。开发说明见 [AGENTS.md](AGENTS.md)，接口约定见 [docs/CONTRACT.md](docs/CONTRACT.md)。

## 许可证

[MIT](LICENSE) © 2026 dsh-palace contributors

内置字体（思源宋体、EB Garamond）使用 [SIL OFL 1.1](vendor/fonts/OFL.txt)。
