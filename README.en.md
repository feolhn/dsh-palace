<!-- Hero image (1280×640, opaque, also used as the GitHub social preview): assets/readme/hero.png, to be placed here once rendered -->

<p align="right"><a href="README.md">简体中文</a> · <b>English</b></p>

<h1 align="center">Memory Palace</h1>

<p align="center"><b>An AI that understands what you're thinking</b></p>

<p align="center">Put books, courses, shows, and stray thoughts into one palace.<br>Just record and chat. The AI organizes everything and gradually gets to know you.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-palace"><img src="https://img.shields.io/npm/v/dsh-palace" alt="npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/feolhn/dsh-palace" alt="license"></a>
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.x-4d6bfe" alt="DeepSeek Harness"></a>
  <a href="https://awesome-dsh-plugin.com/"><img src="https://img.shields.io/badge/Awesome-DSH%20Plugin-fc60a8" alt="Awesome DSH Plugin"></a>
</p>

<p align="center">
  <a href="https://dsh-palace.pages.dev"><b>Explore online</b></a> ·
  <a href="#install"><b>Install</b></a> ·
  <a href="#feedback"><b>Join the chat</b></a>
</p>

<br>

<h3 align="center">Just write it down</h3>
<p align="center">Books, courses, shows, podcasts, or a sudden thought can all go into a cell.<br>No need to plan how to categorize or schedule. The AI takes care of the rest.</p>
<p align="center"><img src="assets/readme/remember.zh.jpg" width="100%" alt="Write a line, the AI builds a cell, and the palace grows over time"></p>

<h3 align="center">It remembers you</h3>
<p align="center">Bring a concrete cell into the conversation, and it's easier to say what you really think.<br>The AI keeps what's worth remembering, and next time it picks up where you left off.</p>
<!-- Illustration coming soon: assets/readme/memory.* -->

<h3 align="center">See how ideas connect</h3>
<p align="center">The palace arranges itself with one click, and related cells light up with arcs between them.<br>Hover over an arc to see why the two cells are connected.</p>
<p align="center"><img src="assets/readme/links.zh.jpg" width="100%" alt="Notes on an arc, and a chat with the AI about the connection between two books"></p>

<h3 align="center">Read and note as you go</h3>
<p align="center">Open an ebook right in its cell to read it, and highlight a sentence to save it as an excerpt. Finish a course or show and check it off.<br>Paste a screenshot of a mistake into the chat, and the AI records it for you.</p>
<!-- Illustration coming soon: assets/readme/read.* -->

<h3 align="center">Go at your own pace</h3>
<p align="center">Books have a table of contents, and video courses automatically include their episodes, so you can see at a glance where you are.<br>Set a finish date, and if you fall behind, the daily target recalculates on its own.</p>
<!-- Illustration coming soon: assets/readme/plan.* -->

<h3 align="center">Change the look</h3>
<p align="center">Watercolor or Pixel, switch with one tap.<br>You can change each cell's icon too, so the palace looks the way you like.</p>
<p align="center"><img src="assets/readme/skins.zh.jpg" width="100%" alt="Watercolor and Pixel skins"></p>

<br>

## Where to use

| | DeepSeek Harness (recommended) | ChatGPT desktop (beta) | Claude |
|---|---|---|---|
| View the palace | Inside Harness | In your browser | In development |
| Chat with AI | Right in the palace | In Codex | In development |

Both use the same palace and the same data, so switching between them is safe. Harness offers the fullest experience. Unless noted otherwise, the rest of this page describes Harness.

## Install

**DeepSeek Harness** (requires the 0.2.x desktop app, [download it from the official site](https://www.deepseek.com/harness/))

1. Open the plugin install screen, enter `dsh-palace`, and click Install.
2. Quit Harness completely and reopen it. When "Memory Palace" appears in the left navigation, you're all set.

<details>
<summary><b>ChatGPT desktop (beta)</b></summary>

<br>

Only the Mac and Windows desktop apps are supported. The web version and mobile app aren't supported yet.

1. Open Codex, send it the message below, and click Allow when it asks to run commands:

   ```text
   Please install Memory Palace for me by running: npm install -g dsh-palace && dsh-palace-mcp --install . If Node.js 22 or newer isn't installed on this computer, install it first.
   ```

2. After installing, quit ChatGPT completely and reopen it. In Codex, say "Open my palace," then click the link to open it in your browser.

How it differs from Harness: chatting happens in Codex. In the browser you can view the palace, move cells around, and add cards. Clicking the AI orb jumps back to Codex and picks up the conversation about the cell you're looking at.

</details>

## Try saying

After installing, open "Memory Palace" from the left navigation. The first time, you'll see a few sample cells, so feel free to explore. To add something, just tell the AI:

> "Create a cell for *Sapiens*, which I'm reading. I think it's about..."<br>
> "Add this video course: https://www.bilibili.com/video/BV…"<br>
> "I have an exam in September 2027. Help me set target dates for these books"

<details>
<summary><b>Import from Obsidian or WeRead</b></summary>

<br>

Click **+**, choose "Import from Obsidian" or "Import from WeRead," and send the pre-filled message as prompted. The AI first tells you how many cells and cards will be added, and nothing is written until you confirm.

- **Obsidian**: Each note becomes a thought card, and wiki-links across cells turn into arcs. Your vault stays as it is. Re-importing only adds new and changed notes.
- **WeRead**: Log in on the official page, then copy your API key starting with `wrk-`. The key is stored only on this computer and is never sent to the AI. Later, say "sync WeRead" to pick up new highlights and reading progress.

</details>

## Where your data lives

All data is ordinary files on your computer, by default in `~/Documents/dsh-palace-data/`. Copying that folder is your backup. A backup is also made automatically before the first change each day, and the latest 3 are kept. The plugin only remembers where your PDFs and EPUBs are. It doesn't copy or modify them.

<details>
<summary>Store data somewhere else</summary>

<br>

Add the following to `cordis.patch.yml` in your Harness profile:

```yaml
- id: dsh-palace
  name: dsh-palace
  config:
    dataDir: /your/folder
```

If you use ChatGPT, add one more line when you tell Codex to install: "Store data in /your/folder, and set it with `DSH_PALACE_DATA_DIR` during install."

</details>

## FAQ

<details>
<summary>My PDF has no table of contents. What do I do?</summary>

<br>

Click the book icon to scroll through a PDF, zoom, or jump to a chapter. The palace remembers your last page. You can also open the original file in your system reader from Progress.

Select text in a PDF to ask AI or save an excerpt. Click the page number on the excerpt card to return to the original page. Image-only scans need OCR before you can select text.

Scanned PDFs often lack a table of contents. Open the book, select the thumbnails of the pages that contain the contents, and the AI will read only those pages to generate one.

</details>

<details>
<summary>The table of contents or mistakes aren't being recognized?</summary>

<br>

The AI model you're using must support image input. You can also take a screenshot and send it to the AI, saying "Generate a table of contents for *Book Title*."

</details>

<details>
<summary>An old plugin won't open new data?</summary>

<br>

Opening new-version data with an old plugin is read-only. To keep editing, upgrade the plugin first. The "Version" section under ⓘ explains how to upgrade.

</details>

<details>
<summary>Can I switch to English?</summary>

<br>

Yes. Choose English in ⓘ → Language, and the interface and sample cells will switch to English too. It follows your system language by default.

</details>

## Feedback

Search for "瓦阿" or "memory palace" on Xiaohongshu (RED) to join the group. Issues are welcome at [Issues](https://github.com/feolhn/dsh-palace/issues). For ideas and discussion, head to [Discussions](https://github.com/feolhn/dsh-palace/discussions).

## Maintainers

- [@feolhn](https://github.com/feolhn): development
- [@bbhh1226](https://github.com/bbhh1226): UI and interaction design

<details>
<summary><b>Contributing</b></summary>

<br>

```sh
pnpm install
pnpm run setup    # enable the pre-commit privacy check (only needed once)
pnpm build        # build lib/ (Host) and client/ (frontend)
pnpm verify       # run before merging: type check + tests + privacy check + build
```

To install from source, run `pnpm build` first, then enter the full path of the repository folder on the plugin install screen. Development notes are in [AGENTS.md](AGENTS.md), and interface conventions are in [docs/CONTRACT.md](docs/CONTRACT.md).

</details>

## License

[MIT](LICENSE) © 2026 dsh-palace contributors. Bundled fonts (Source Han Serif, EB Garamond) are licensed under the [SIL OFL 1.1](vendor/fonts/OFL.txt).
