# 契约：数据结构与模块接口（v0.2）

> v0.2 实现中（存储、宫殿、笔记本已完成）。类型定义最终以 `src/shared/` 为准，这里是设计说明；改契约要先改这里，再改代码。
> v0.1 的 `library.json` 不迁移（见决策存档 #83），v0.2 起用下面的新格式。

## 1. 数据目录

默认 `~/Documents/dsh-palace-data/`，可以在 profile 的 `cordis.patch.yml` 里用 `config.dataDir` 改。

```
dsh-palace-data/
├─ palace.json        宫殿布局（原始数据）
├─ items/<id>.json    每个书 / 笔记格子的内容（原始数据），文件名就是格子 id
├─ images/            卡片原图
├─ links.jsonl        电弧的「联想」记录（原始数据，只追加，见 §8）
├─ memory/            AI 维护的记忆：me.md、cells/<id>.md（见 §8）。删掉不丢用户的卡片和灵感，只丢 AI 的总结
├─ .snapshots/        本地每日快照，保留最近 3 份
└─ library.json       v0.1 遗留，v0.2 不读不写
```

通用规则：
- 所有写入都是原子的（先写临时文件再改名），同一进程内串行。
- 用户可能手动改文件：读之前看修改时间和大小，变了就重新读；解析失败就继续用内存里的版本，并拒绝写入，不覆盖用户的文件。
- **每日快照**：每天第一次写入前，把数据目录复制到隐藏的 `.snapshots/YYYY-MM-DD/`。快照目录不参与复制，保留最近 3 份。失败只记警告，继续写入。
- **高版本只读**：`palace.json` 或任一已登记的 item 的 `schema` 高于插件支持的版本时，仍可读取兼容内容，数据目录的写操作返回「请升级插件」，不修改任何文件。
- **认不出的字段原样保留**，不能在读写一遍后丢掉。
- 时间：`createdAt` 等用 ISO 时间戳；日期用本地 `YYYY-MM-DD`。
- id：`<前缀>_<10 位十六进制>`，前缀见下文。

**跨文件的修改**（新建 / 删除格子同时动 `palace.json`、`items/<id>.json` 和图片）没有事务，靠固定顺序保证「最坏情况也不坏」：
1. 先写所有要新建或修改的 `items/<id>.json`；
2. 再写 `palace.json`；
3. 最后删除要删的 item 文件和图片。

任何一步失败或进程退出，可能出现的只有两种情况，都按下面处理：
- **有 item 文件、但 palace 里没有这个格子**（第 2 步前失败）：孤儿文件，忽略；以后可以清理。
- **palace 里有书 / 笔记格子、但没有 item 文件**（用户手删，或旧版本数据）：当作空内容读出（没有原文、目录、卡片），下次修改时再写出文件。不报错。
- 图片没删掉只会多占空间，不影响数据。

## 2. palace.json

```jsonc
{
  "schema": 3,
  "cells": [
    { "id": "c_…", "kind": "group", "parentId": null, "col": 0, "row": 0, "title": "2027 法考", "createdAt": "ISO" },
    { "id": "c_…", "kind": "book",  "parentId": "c_…", "col": 0, "row": 0, "title": "刑法讲义", "subtitle": "张明楷", "createdAt": "ISO" },
    { "id": "c_…", "kind": "note",  "parentId": null, "col": -1, "row": 2, "title": "十一月的心情", "createdAt": "ISO" }
  ]
}
```

| 字段 | 说明 |
|---|---|
| `kind` | `book`：有原文（PDF、EPUB、视频课……）；`note`：没有原文；`group`：分组 |
| `parentId` | `null` 表示在宫殿最外层；否则是所在分组的 id |
| `col`, `row` | 整数坐标。最外层可以是负数；分组里从 0 开始 |
| `title`, `subtitle` | 格子上显示的文字。subtitle 是「备注」，可选：标题上方一行小字，用户想填什么都行（作者、另一种语言的书名……） |
| `icon` | 可选：图标名。16 个基础图标（`src/client/palace/icons.ts`）每套皮肤各画一份；皮肤还可以在 §4.5 的 `icons.more` 里多画一些。图片按 `icons.file` 找，当前皮肤没有这个图标时借画了它的皮肤的图。不填时前端按 id 固定挑一个，分组默认彩虹 |
| `href` | 可选：点开直接用浏览器打开的网址（http / https），兼容旧版介绍格。HTTP 和 AI 工具都不能设置 |
| `sample` | 可选，只写 `true`。示例是普通格子，包含常规 item 和原文；Core 的 AI 列表和记忆省略带标记的格子；用户打开示例时，背景里注明它是示例，AI 只能用 `palace_overview`、`palace_read` 读它，其余工具都当它不存在。转化仅删除标记，保留 id、位置和内容 |

规则：
- 同一层里 `(parentId, col, row)` 不能重复。移动到有格子的位置 = 两个格子互换，一次写入完成。
- `parentId` 必须指向一个 `group`。**v0.2 分组只能在最外层**，不能套娃。
- 非空的分组不能删除，要先把里面的格子移出去或删掉。
- 删除 book / note 格子会同时删掉 `items/<id>.json` 和它的卡片原图；不会删除 PDF 等原文件。
- 前端首次加载且还没有 `palace.json` 时，按浏览器语言拷入七个主画布示例（其中一个分组有两个子格），已存在的画布不会自动播种。EPUB 和 PDF 拷到数据目录 `assets/samples/`，按普通格子登记绝对路径。旧版插件遇到 schema 3 只读。

## 3. items/&lt;id&gt;.json

book 和 note 格子各有一个；group 没有。

```jsonc
{
  "schema": 3,
  "id": "c_…",
  "source": { "type": "pdf", "path": "/abs/a.pdf", "pageCount": 254 },  // note 格子为 null
  "targetDate": "2026-12-31",
  "finishedAt": "2026-12-20",                // 标记读完的日期，可选
  "outlineSource": "bookmarks",              // bookmarks（PDF 书签）| toc（EPUB 自带目录）| ai | video | manual
  "chapters": [{ "id": "ch_…", "title": "第一讲", "sections": [
    { "id": "s_…", "title": "刑法的解释", "loc": "12", "done": true, "doneAt": "ISO" }
  ]}],
  "position": { "loc": "…", "percent": 0.42 },   // 上次位置和百分比，可选；微信读书可存 weread:<章节 UID>
  "cards": [ /* Card */ ],
  "inspirations": [ /* Inspiration */ ]
}
```

### source（原文）

| `type` | 字段 | 说明 |
|---|---|---|
| `pdf` | `path`, `pageCount` | 只引用路径，不复制 |
| `epub` | `path` | 只引用路径，不复制 |
| `video` | `url` | 视频（课、剧、综艺）的作品链接。B 站由插件读接口带出分集；其他平台只存链接，分集由 AI 查好后用 `palace_set_outline` 写入 |

`loc`（位置）是一个字符串，**只有对应的 source 和 reader 认识它**，core 不解析：
- pdf：页码，如 `"12"`
- epub：CFI 或章节 href
- video：这一集的链接（http / https）；没有时打开作品链接

### 进度
- 每章至少一节（没有分节的章自动生成同名节），进度按节计数。
- 重新生成目录时，章、节标题都相同的节保留完成状态；被删掉的节上挂的卡片 `sectionId` 清空。
- `percent` 是 0–1 的小数，只是阅读器的位置，和「读完」无关。

### Card（卡片），id 前缀 `k_`

```jsonc
{
  "id": "k_…",
  "type": "excerpt",          // excerpt 摘录 | thought 想法 | mistake 错题
  "sectionId": "s_…",         // 挂在哪一节，可选
  "loc": "…",                 // 原文位置（摘录时阅读器给的），可选
  "quote": "原文 / 题目",       // thought 没有
  "note": "我的想法 / 批注 / 错因",
  "answer": "正确答案",         // 只有 mistake
  "status": "todo",           // 只有 mistake：todo 待重做 | mastered 已掌握
  "image": "k_….png",         // 原图，相对 images/，可选。一张图只属于一张卡片，删卡片时一起删
  "createdAt": "ISO",
  "share": { }                // 分享卡片的排版草稿，由 share 模块定义，core 原样保存
}
```

导入的卡片可带 `importSource`。其中 `source` 标识来源（Obsidian 使用笔记库真实路径的哈希），`key` 是来源内的笔记路径，`digest` 用来识别正文和 frontmatter 的变更，`frontmatter` 保存原始文字。正文放在 `note`，保留原始换行和 Markdown。开头没有标题时加一行 `# 文件名`。同一来源、同一路径的卡片复用原 id，留在原格子；来源内容没变时保留宫殿里的人工编辑。

### Inspiration（灵感），id 前缀 `i_`

```jsonc
{
  "id": "i_…",
  "title": "洪堡为什么要同时做三件事",
  "body": "Markdown 正文：AI 对这次对话的总结",
  "sessionId": "…",           // 来自哪个 Harness 对话，可选
  "cardIds": ["k_…"],         // 关联的卡片，可选
  "createdAt": "ISO"
}
```

## 4. 模块接口

### 4.1 source（host 端，每种原文一个）

```ts
interface Source {
  type: 'pdf' | 'epub' | 'video'
  /** 校验并补全用户给的原文信息（如读 PDF 页数）。 */
  inspect(input: unknown, opts?: { signal?: AbortSignal }): Promise<SourceRef>
  /** 读目录。没有（如扫描版 PDF 没书签）返回 null，交给 AI 生成。 */
  outline(src: SourceRef, opts?: { signal?: AbortSignal }): Promise<OutlineInput[] | null>
  /** 给 AI 读原文。locs 由各 source 自己解释；扫描页等读不出文字的单独列出。 */
  readText?(src: SourceRef, locs: string[], opts?: { signal?: AbortSignal }): Promise<{ texts: { loc: string; text: string }[]; unreadable: string[] }>
}
```

**取消**：三个方法都接收调用方的 `signal`（来自 AI 工具或 HTTP 请求）。实现必须把它继续传给网络请求（`fetch`）、PDF 解析等内部任务；收到取消后尽快以 `AbortError` 结束，不写入任何数据。Harness 取消工具时只会等工具自己结束，不会强制中断，所以不传 signal 的实现会在用户点「停止」后继续跑完。

### 4.2 reader（前端，每种原文一个，用到时才加载）

阅读器模块只管渲染和事件，存位置、记卡片由外层界面负责。第一个实现是 EPUB（`src/client/readers/epub.ts`）：

```ts
function mountEpub(el: HTMLElement, opts: {
  data: ArrayBuffer               // 原文字节，来自 GET file?id=
  initialLoc?: string             // item.position.loc（CFI）
  highlights: string[]            // 已有摘录卡片的 loc（CFI），在书里显示高亮
  fontSize: number
  onPosition(loc: string, percent: number, href: string): void  // 翻页后回报；外层停 1 秒再 setPosition
  onSelect(sel: { quote: string; loc: string }): void            // 用户选中一段 → 外层问要不要记成摘录
  onToc(outline: OutlineInput[]): void                          // 书自带的目录；item 还没有目录时外层 setOutline(source: 'toc')
}): Promise<{ prev(); next(); goTo(loc); highlight(cfi); clearSelection(); setFontSize(px); destroy() }>
```

- 书里的脚本一律不执行（`allowScriptedContent: false`）。
- EPUB 摘录卡片的 `loc` 是选区 CFI，`sectionId` 是当前所在文件对应的节。
- PDF 在阅览室原位连续滚动，目录和 `position.loc` 都用从 1 开始的页码字符串，`position.percent` 为当前页除以总页数。有文字层时，摘录的 `card.loc` 记录选区起始页码，点卡片页码跳回原页。保留系统阅读器入口。video 只负责「打开链接」。

PDF 页面标注只保存在格子的可选 `marks` 数组，沿用现有 schema。标注不写回原件，不生成卡片，不参与记忆。通过 POST `op` 操作：

- `addCard` 的 PDF 摘录可带 `rects`，每项与下方 `rect` 格式相同，仅记录起始页（`loc`）的选区。删卡片同步移除摘录高亮，独立标注不受影响。
- `addPdfMark({ id, page, kind, rect })` 返回新增标注 `{ id, page, kind, rect, createdAt }`。页码从 1 开始，`kind` 为 `highlight`（高亮）、`underline`（划线）或 `box`（框）。`rect` 是 PDF 原生坐标的两个对角点 `[x1, y1, x2, y2]`，允许负值，宽高非零。
- `deletePdfMark({ id, markId })` 只删除该格子的指定标注，删完最后一个后省略 `marks`。

### 4.3 memory（host 端）

`src/core/memory.ts` 的 `Memory`：读写记忆页、联想和电弧，拼对话背景。不调模型，内容都由对话里的 AI 用工具写。详见 §8。

### 4.4 share（前端）

`card.share` 的结构由 share 模块自己定义并做版本兼容，core 只校验它是对象、不超过 64 KB，然后原样保存。导出的 PNG 在浏览器里生成，不经过 host。

当前草稿（`src/client/share/model.ts`，`v: 1`）：

```jsonc
{
  "v": 1,
  "color": "#efe8d2",            // 纸色
  "font": "song",                // song / kai / fang / hei（系统字体，字体包以后加）
  "size": 50, "noteSize": 36,    // 原文 / 想法字号，纸张像素
  "align": "center",             // left / center
  "showQuote": true, "showNote": true, "showSource": true,
  "source": "— 《书名》 · 作者",  // 用户改写过才有，否则按标题和备注生成
  "ranges": { "quote": [[0, 12]], "note": [] },   // 选段，UTF-16 偏移 [start, end)
  "basis": { "quote": "长度:哈希", "note": "…" }  // 选段时原文的指纹，原文改了选段就作废、重新全选
}
```

纸张固定 1080×1440。认不出的字段保存时原样保留。

### 4.5 皮肤 theme.json（前端，#102）

一套皮肤是 `vendor/themes/<id>/` 下的一份 `theme.json` 加它用到的图片和字体，只放颜色和图片，没有 CSS 和脚本。现在有两套官方皮肤：`watercolor`（水彩，默认）、`pixel`（像素）。选了哪套记在本机（`localStorage` 的 `dsh-palace:theme`）。

```jsonc
{
  "schema": 1,
  "name": "像素",                         // 底栏按钮上显示的名字
  "edges": "hard",                        // soft：圆角、毛玻璃、柔和阴影；hard：直角、实心投影、方形网格交点
  "background": { "color": "#f8f8f8", "image": "paper.svg" },  // image 可选，铺满画布
  "font": { "file": "fonts/PixelifySans.ttf", "latinOnly": true }, // 可选；latinOnly 时中文用系统黑体
  "icons": { "file": "icons/{key}.png", "inset": 6.5, "pixelated": true,  // 图片放进 77×77 图标框，四周内缩 inset（负数往外扩）
             "more": ["rock-climber", "door"] },                           // 可选：16 个基础图标以外，这套皮肤多画的图标
  "colors": { "ink": "#252329" }          // 槽位见下；没写的用水彩的默认值
}
```

颜色槽位（`src/client/palace/theme.ts` 的 `COLOR_SLOTS`，对应 CSS 变量 `--mp-<槽位>`）：`ink` 正文、`quiet` 次要文字、`grid` 网格线、`dot` 网格交点、`edge` 按钮和面板的细边、`fill` 按钮底色、`hover` 悬停和选中、`panel` 对话和弹窗底色、`group` 分组底色、`shadow` 实心投影、`ring` / `ringTrack` 进度环、`arc` / `arcOutline` / `arcCurrent` 电弧、`mark` 阅读器里划线和摘录高亮的底色、`page` 阅读器纸面和分享卡片新草稿的默认纸色（要写成 `#rrggbb`，没写时阅读器用水彩的纸面渐变，分享卡片用第一种纸色）。

用户自己换图片、颜色（#95）以后在这套槽位上做。

## 5. HTTP 接口（前端 ↔ host）

都挂在 Harness 的 `/api` 通道上（由 Harness 负责鉴权），前缀 `/api/dsh-palace/`。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `palace` | `{ rev, palace, summaries, dataDir, needsSeed }`。没有 `palace.json` 时 `needsSeed` 为真。summaries 是每个格子的进度摘要（`{done,total,perDay?,cards,finished,source?,period?,percent?}`，percent 给格子上的月亮用） |
| GET | `item?id=` | `{ rev, item }` |
| GET | `samples?lang=zh` | 新手引导的召回目录 `{ cells: [{ id, title }] }`，支持 `zh`、`en` |
| GET | `update` | 读取缓存与当前版本的本地更新说明，返回 `{ currentVersion, whatsNew, updateAvailable, latestVersion }`；没有可用更新时 `latestVersion` 是 `null` |
| POST | `check-update` | 打开信息面板时调用，返回同 `update`。每天最多向 npm 的 `latest` 查询一次，跳过预发布版本。离线或查询失败仍返回本地说明 |
| GET | `rev` | `{ rev }`，前端轮询，变了就重新拉取 |
| POST | `op` | `{ op, args }` → `{ rev, result }`，白名单见 `src/host/routes.ts`。示例操作见下文 |
| GET | `file?id=` | 原文字节（pdf、epub），只给登记过的路径。PDF 支持单段 `Range: bytes=…`，返回 206 和 Content-Range，越界返回 416；普通请求返回 200 |
| GET | `image?name=` | 卡片原图 |
| GET | `page-text?id=&pages=1,2` | `{ pages: [{page,text}], scanned: [页码] }`，PDF 选目录页用 |
| GET | `asset?f=` | 前端需要的静态资源：`reader/epub.min.js`、`reader/jszip.min.js`（白名单），pdf.js 的 CMap 等，界面字体 `fonts/*.woff2`，皮肤的图片和字体 `themes/<id>/[子目录/]<名字>`（webp、png、svg、ttf、woff2；`theme.json` 打包在前端里，不从这里读） |
| POST | `pick-file` | macOS 弹出文件选择框 |
| POST | `open` | 用系统程序打开原文或数据目录；格子带 `href` 时打开这个网址；`{ target: "welcome" }` 打开演示网页（底栏「ⓘ」） |
| POST | `active` | `{ sessionId, itemId \| null }`：某个对话当前打开的格子 |
| GET | `arcs` | `{ rev, arcs }`：电弧，`[{ from, to, strands, why, lastAt, links }]`，按股数排序（见 §8） |
| POST | `cut-arc` | `{ from, to }`：用户剪断两格之间的电弧 |
| GET | `lookup?word=` | `{ supported, definition, lemma? }`：查词（#43），用 macOS 自带词典（Dictionary Services，经 osascript JXA，单词作参数传入）；`lemma` 是变形词的原形和释义；非 macOS `supported: false` |
| POST | `weread-key` | 查询 `{}`、保存 `{ key: string }` 或删除 `{ key: null }`，只返回 `{ saved }`，文件是数据目录外的 `~/.dsh-palace/weread.json`（权限 `0600`） |
| POST | `open-dictionary` | `{ word }`：在系统「词典」App 里打开完整词条 |
| GET | `chat-workspace` | `{ cwd }`：数据目录的绝对路径，前端把它登记成工作区「Memory Palace」，宫殿里的 AI 对话建在这里（见 §7） |

业务错误返回 HTTP 400 和 `{ ok: false, error: "中文说明" }`。

- `seedSamples({ lang })` 仅初始化新宫殿。`recallAll({ lang })` 仅在画布没有示例时放回整套，`dismissAll({})` 收起全部，`convertSample({ id })` 转化一格。画布从格子的 `sample` 标记决定显示哪个批量操作。
- `reseedSamples({ lang })` 一次替换全部示例，返回 `{ undoToken }`。用 `undoReseedSamples({ undoToken })` 恢复切换前的示例和进度。撤销限同一宿主进程内最后一次切换，并且宫殿在切换后未被改动。
- `recallSample({ lang, id })`、`dismissSamples({})` 和 `GET samples` 仅供现有前端临时兼容。界面迁移完成后删除这三个接口。
- 更新说明来自随包发布的 `whats-new.json`，格式为 `{ "版本": { "zh": [...], "en": [...] } }`，两种语言行数相同，前端按界面语言取一份；缓存存放于数据目录的 `.update-check/`。更早的版本说明见 GitHub Releases。

## 6. AI 工具

工具定义和处理函数共用 `src/core/tools.ts`。各入口提供必要的提示和输入说明，由 Core 组装工具定义及扫描页提示。需要格子 id 的处理函数由调用方显式传入，Harness 在注册时补上当前打开的格子。MCP 注册的 `palace_context` 与 Harness 注入都直接使用 `Memory.context`，共用同一份背景正文。下面列出的 16 个工具由 Harness 和 MCP 共用。

| 工具 | 作用 |
|---|---|
| `palace_overview` | 列出宫殿里的格子和进度；传 `item_id` 时返回完整目录和卡片 |
| `palace_add` | 新建分组、书（pdf / epub / 视频）、笔记格子。视频按平台处理的清单写在工具说明里：B 站读接口；其他平台 `title` 必填，建好后 AI 先问用户要不要上网查分集（要花时间的补全一律先问） |
| `palace_read` | 读 PDF 指定页的文字，并说明哪些读不出（扫描页） |
| `palace_set_outline` | 写入两级目录。节可带 `page`（PDF 页序号）或 `url`（视频这一集的链接，只收 http / https） |
| `palace_set_target_dates` | 批量设置目标日期 |
| `palace_add_card` | 记一张卡片（摘录 / 想法 / 错题）。格子默认取当前对话打开的那个，节默认取当前节；`image` 填图片路径或 `sha256:` 附件 id |
| `palace_add_inspiration` | 把这次对话总结成一条灵感，存到当前格子 |
| `palace_remove` | 删除格子（书 / 笔记 / 空分组），连同卡片和灵感，不删原文件；调用前必须得到用户明确同意 |
| `palace_wiki_read` | 读一页记忆：格子 id 或 `me` |
| `palace_wiki_write` | 整页重写一页记忆（正文 ≤500 字，超了拒绝）；格子页带一句话 `summary` 和 3–5 个 `topics` |
| `palace_link` | 在两格之间连一条联想：`why` 一句话 + 两端各至少一条证据（卡片 / 灵感 id）；传 `update_why: true` 时只改已有电弧的题词，可省略 `evidence` |
| `palace_unlink` | 剪断两格之间的电弧 |
| `palace_scan_obsidian` | 给定本机笔记库 `path`，只读扫描文件夹、篇数、标签和双链；用 `nextOffset` 分页查看笔记 |
| `palace_import_obsidian` | 按 `path` 导入。省略 `plan` 时按文件夹分格。方案中的每个目标用 `title` 或 `item_id` 指定格子，用 `paths` 或 `tags` 二选一选笔记。标签匹配任意一个即选入，多个目标选中同一篇会报错。首次调用返回预览，用户确认后把预览 token 作为 `confirmation` 传回 |
| `palace_scan_weread` | 查询微信读书书架及笔记概况，返回 `bookId`、阅读范围线索和是否已导入（`imported`） |
| `palace_import_weread` | `plan` 是要导入的 `bookId` 列表，省略时同步已导入的书。预览给出新增和更新的卡片数、进度和待标记为已读的节数（`markRead`），用户确认后用同一方案和 token 作为 `confirmation` 写入 |

微信读书用 `bookId` 推导书格 id，跳转地址存 `href`。导入的卡片沿用 `importSource`，来源是 `weread`，`key` 使用书籍 id、内容类型和划线或想法 id。导入目录的节 `loc` 保存微信读书章节 UID，匹配的卡片使用本地节 id。划线与想法的章节 UID 和范围相同时，想法并入划线卡片的 `note`。同步按来源 id 去重，仅写新增或内容发生变化的卡片。来源删掉的划线、未变的卡片和已有目录保留。对本次方案里的书，`/book/getprogress` 的 0–100 百分数换成 0–1 存在 `position.percent`，能在目录对上章节 UID 时，`position.loc` 存 `weread:<章节 UID>`，并补勾该章之前尚未完成的节。对不上时位置留空，只同步百分比。只有 100 且有读完时间时写 `finishedAt`，其余情况保留已有的读完标记。

### 6.1 本地 MCP 和浏览器宫殿

`node lib/mcp.js` 通过 stdio 暴露上表全部 16 个工具，另加 `palace_context` 和 `palace_open`，共 18 个。`palace_context` 接收可选的 `item_id`，直接返回 `Memory.context` 正文。记卡片和存灵感必须显式传非空 `item_id`，不会从浏览器或其他对话推断。添加视频只保存链接，需给出 `title`；分集可随后用 `palace_set_outline` 写入。

MCP 初始化的 `instructions` 提示 Codex 在开始宫殿话题或切换格子时先读 `palace_context`，更新记忆前读旧页，只记用户事实。它不是 Harness 的逐轮背景注入。浏览器跳转使用 `codex://new?prompt=…`，预填格子信息及读取背景的提示，由用户发送。

Core 字段上的 `required: true` 递归转换成 MCP 对象的 `required` 数组，包括目录和批量日期参数。只读工具标记 `readOnlyHint`；删除格子和剪断电弧标记 `destructiveHint`。这些标记供客户端参考，不替代工具说明中的用户确认要求。

默认读取和 Harness 相同的 `~/Documents/dsh-palace-data/`，自定义目录用 `DSH_PALACE_DATA_DIR` 传绝对路径。打不开已有的 `palace.json` 会报错退出。写入通过 Core 的写前核对，发现冲突时提示「数据刚被别处改过，请重试」。

MCP 同时启动只监听 `127.0.0.1` 的 HTTP 服务，默认使用 4196，端口占用时改用空闲端口。`palace_open` 返回当前网页地址；网页复用 §5 的路径、同一数据目录和 `rev` 轮询。请求的 `Host` 必须是服务自身的本机地址，非 GET 请求还须带同源的 `Origin`。

`dsh-palace-mcp --install`（源码构建后也可用 `node lib/mcp.js --install`）会整段替换 Codex `config.toml` 中的 `dsh-palace` 条目及其环境变量，已有文件备份为 `config.toml.bak`。从 npm 全局安装时，配置指向全局目录中的实际入口。首次使用可建立默认宫殿，自定义目录须已有可读取的 `palace.json`。

## 7. 宫殿里的 AI 对话

全屏宫殿右侧的「与宫殿对话」、打开书 / 笔记后的「与书对话」，嵌入的是 Harness **原生对话界面**，背后是真实的 Harness 会话（用户配好的模型、上面的工具、左侧会话列表里能接着聊）。

- 做法照 Harness 自带的 subagent 侧栏：`main` slot 声明 session 作用域的子 slot `dsh-palace.chat` → 面板拿到 `SessionProvider` / `renderSlot` → `sessions.retain(id)` 包住子 slot → 子 slot 渲染 `conversation.content`（`variant: 'embedded'`，不显示首页大标题）。代码在 `src/client/chat/`。
- 会话：宫殿一个、每个书 / 笔记格子各一个，映射记在本机 localStorage（`dsh-palace:chat-sessions`）；会话被删或归档后自动新建；「新对话」换一个新的，旧的留在会话列表里。新建时用 `workspaces.create({ path: 数据目录 })` 登记工作区再 `sessions.create({ workspaceId })`，不切换主界面。
- 打开对话时上报 `active`，AI 记卡片、存灵感默认记到这本书。
- 「＋」写的内容会打开「与宫殿对话」，以 `放进宫殿：…` 替用户发出去，由 AI 建格子；聊天不可用时直接报「未连接 AI」。选本地 PDF / EPUB 不经过 AI，直接走 `addBook`。
- 都是 Harness 的非公开接口：拿不到时面板显示提示，宫殿其他功能不受影响。同一个会话不要同时在两处挂输入框（每个会话只有一个编辑器）。

## 8. 记忆与电弧（#8）

原则：不用向量检索、不跑后台任务，只靠对话里的 AI 调工具；内容越多、模型越强，效果越好。以后的玩法见 Discussion #47。

**记忆页**（`memory/`，Markdown，frontmatter 里有 `summary`、`topics`、`writtenAt`）：
- `me.md`：关于用户的长期记忆，「长期」「最近」两段，只记用户说过或做过的事实。
- `cells/<id>.md`：每格一页 wiki，只写卡片和灵感里没有的（意味着什么、卡在哪、反复的主题、未解的疑问），句末 `[^卡片或灵感 id]` 标依据。
- 正文上限 500 字：超了工具直接拒绝，让 AI 当场合并、精简后整页重写。不做自动压缩（原始的卡片和灵感都在）。
- 欠账：页面 `writtenAt` 之后新增的卡片 / 灵感数。记卡片、存灵感时欠账 ≥3 就在工具结果里提示 AI 顺手更新（每个对话每格只提示一次）。

**联想与电弧**（`links.jsonl`，一行一条，只追加）：
```jsonc
{ "type": "link", "id": "l_…", "from": "c_…", "to": "c_…", "why": "≤40 字", "evidence": ["k_…", "i_…"], "sessionId": "…", "createdAt": "ISO" }
{ "type": "cut", "from": "c_…", "to": "c_…", "createdAt": "ISO" }
{ "type": "retitle", "from": "c_…", "to": "c_…", "why": "≤40 字" }
```
- 存「联想」不存「弧」。电弧由有效联想按格子对聚合：股数 = 有效联想条数。题词默认取最新联想的 `why`，`retitle` 可覆盖，剪断时清除覆盖。
- 有效：两端格子都在、晚于这对格子最近一次剪断、两端各还剩至少一条证据（证据卡片删了就失效）。
- 同一对格子，每条新联想至少要带一条这对格子还没用过的证据（旧证据换组合不算）；有新证据再连一条，电弧变粗。剪断后 AI 不能自己重连，用户明确要求（`user_asked`）才行。
- Obsidian 跨格双链每处增加一股，按来源标识 `sourceKey` 去重。源笔记删掉双链后，重新导入会保留已有电弧。剪断过的格子对不再自动导入双链。
- 手改坏的行跳过。

**对话背景**：宫殿的对话（会话建在数据目录下，或前端上报了打开的格子）每次请求附上一段背景（`systemPrompt.context`，约 6000 字以内）：使用说明、`me.md`、宫殿索引（每格一行：标题 · 一句话 · 主题词 · 最近活跃月份；当前格、它的电弧邻居和最近活跃的 30 格写整行，其余只列标题）、当前格的 wiki 和电弧。用户别的对话不附。

