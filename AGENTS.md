# Memory Palace（dsh-palace）· AGENTS

写给写代码的人和 AI。只写「现在是什么」和「必须遵守的规矩」，保持在 100 行以内。

- **为什么**（决策、争论）在 GitHub Discussions，入口是置顶的目录帖。
- **下一步做什么**在 Issues。
- 这里的规矩后面括号里的编号，指向对应的 Discussion，理由写在那里。

## 一句话

**懂你在想什么的 AI**：一张格子画布，书、课、剧、笔记都放在格子里。用户边记边和 AI 聊，AI 在后台把这些整理成记忆（#82）。

## 总原则

- **结构由我们和 AI 来维护，用户只管记。** 任何让用户先想好放哪、怎么分类的设计都要警惕。
- **less is more。** 不为小概率问题增加复杂度，不为「一切」预先设计（#79）。
- **代码规定形式，AI 决定内容。** 代码只规定「说有关系就要拿出证据」这类形式；判断交给 AI，用提示词里的判断标准来约束，不用人设，也不用 few-shot（#84）。

## 规矩

**个人信息**
- 提交前、发布前会自动运行 `scripts/check-privacy.mjs`。不要绕过它。
- `privacy.local.txt` 和 `*.local.md` 永远不提交。
- 提交邮箱使用 GitHub 的 noreply 地址。
- 截图里不能出现本机路径、头像或真名。设计负责人一律写作 `@bbhh1226`。

**宿主**
- 不改 DeepSeek Harness 和官方插件的代码。
- 官方的 AI 聊天控件只允许有限的样式套壳，不碰它的底层。

**界面**
- 界面字号复用 `palace.css` 的五档变量（如 `var(--mp-size-12)`）。30px 用于宫殿名称和书名，22px 用于设置和弹窗标题，16px 用于对话标题和原文摘录，12px 用于错题题干、答案、说明、输入框和按钮，9px 用于装饰性小标题。阅读器正文、宿主聊天和图标保留各自的尺寸。
- 面板和弹窗复用三种按钮。主要操作和确认用描边胶囊 `.nb-btn`。辅助操作、取消、删除、展开收起用纯文字 `.nb-link`，继承文字颜色，悬停只改变透明度，不加下划线。`.nb-danger` 只用于错误或异常提示，不用于删除按钮。三个以上选项单选用 `.nb-seg`，二选一用一个 `.nb-btn` 切换。
- 界面文案只写进 `src/client/i18n/` 的中文词典，代码里用 `t()`；英文词典用类型约束和中文一一对应。AI 提示词、工具描述和 Core 报错保持中文（#189）。
- 配图和宣传图由 `demo/promo/` 用演示站截真实界面：`src/client` 里不为截图加分支或 props；假数据只放 `demo/data/`；一个特点一个场景，尺寸和语言只作参数。

**流程**
- 每个改动都开短分支和 PR。GPT 审查后，Claude 逐条核实：真问题就修，概率很小的问题不修，避免堆出屎山。
- PR 由作者合并（建议 squash）。合并后从最新的 main 开新分支，不往已经合并的分支上推。
- 合并前跑 `pnpm verify`。改完代码就跑 `pnpm build`，因为作者本机的 Harness 直接读取仓库里的构建产物。
- `npm publish` 由作者自己执行。

**架构底线**（#79、#84）
- Core 只依赖 Node，不引用任何宿主的东西。
- 会话的概念不进 Core，处理函数一律显式接收格子 id。

- 工具只在 Core 里定义一次，各宿主从这里注册。
- 读到更高 `schema` 版本的数据时，只读不写，提示升级插件。
- localhost 只监听 127.0.0.1。浏览器入口通过 `setChatSlot` 提供聊天内容，组件无需判断宿主。

以下约束目前待实现：
- 待实现：用户设置放在数据目录的 `settings.json` 里。现在配置写在 `cordis.patch.yml`。

**记忆**（#80、#81）
- 优先改提示词，不加数据结构。不加 `topic` 字段，也不建主题词库。
- 电弧的 why 是图上的题词：从两端证据的原话，或用户自己说过的话里摘，不自己造句。
- AI 发现有证据的联系时可以直接连电弧。用户不认可时剪断，剪断后只有用户明确要求才重连。
- 「一直带着的」背景保持精简，细节交给工具按需去查，不加大注入量。

**文档**
- 改了数据格式、接口或工具，就在同一个 PR 里改 `docs/CONTRACT.md`。
- 改了用户能看到的功能或定位，就在同一个 PR 里改 `README.md` 和 `README.en.md`；改界面文案或 `whats-new.json` 也是中英一起改。发版打 tag 前，再通读一遍 README，确认和现状一致。
- 新概念加进 `docs/GLOSSARY.md`，讨论和代码都按那里的叫法。
- 想新增文档或根目录条目时，先问它属于「为什么」还是「是什么」：前者发 Discussion，后者并进现有文档。

## 当前架构

```
src/core          业务逻辑和数据读写（store、ops、memory），只依赖 Node
src/host          宿主共用的 Node 服务（routes、books、pdf、bilibili、dictionary）
src/host/harness  注册工具、注入记忆并挂载 HTTP 路由
src/host/mcp      本地 stdio 和宫殿网页
src/client        React 界面：宫殿、阅览室、阅读器、分享卡片；只通过 src/client/api.ts 调后端
src/shared        前后端共用的数据类型
```

- **数据目录**默认在 `~/Documents/dsh-palace-data/`，包含 `palace.json`、`items/`、`images/`、`memory/`（me.md 和格子页）、`links.jsonl`（联想）。详见 `docs/CONTRACT.md`。
- **宿主**：现在支持 DeepSeek Harness、ChatGPT 桌面端 Codex（本地 MCP 和浏览器宫殿）和演示站（`demo/`：一座只读的宫殿，访客自己逛，可以试着挪格子、换图标（Core 的 ops 在内存里跑，刷新复原）；宫殿和阅览室用插件的真实组件，数据在 `demo/data/`，格式和真实数据目录一样，另加 `chats.json` 放聊天记录，#107）。Claude 在规划中。

## 地图

| 位置 | 内容 |
|---|---|
| `README.md` | 给用户：怎么装、怎么用 |
| `docs/CONTRACT.md` | 数据格式、HTTP 接口、AI 工具 |
| `docs/GLOSSARY.md` | 术语的中英文对照 |
| `src/` `test/` `scripts/` | 代码、测试、构建和检查脚本 |
| `vendor/` | 随包发布的字体、阅读器脚本和皮肤（`vendor/themes/<id>/`：theme.json、图标、背景） |
| `assets/` | README 和插件市场用的演示动图（路径写在 `screenshots.json` 里，不要挪动） |
| `cordis.patch.yml` `screenshots.json` | 宿主和插件市场从根目录读取，必须留在根目录 |
| Discussions 置顶目录帖 | 所有设计讨论和决策存档 |

## 语言

用简体中文回复，代码注释写中文，必要时加英文术语。
