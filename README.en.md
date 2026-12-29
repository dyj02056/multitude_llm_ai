# Multitude LLM

[한국어](README.md) · **English**

[![release](https://github.com/dyj02056/multitude_llm_ai/actions/workflows/release.yml/badge.svg)](https://github.com/dyj02056/multitude_llm_ai/actions/workflows/release.yml)
![version](https://img.shields.io/badge/version-0.46.1-8db3e2)
![Windows](https://img.shields.io/badge/Windows-Electron-47848F)
![Chrome](https://img.shields.io/badge/Chrome-Extension%20MV3-4285F4)
![API key](https://img.shields.io/badge/API%20key-not%20needed-3fb950)

**Ask several AI web chats the same question at once, then compare and merge their answers.** Open up to 6 of 11 services (Gemini, ChatGPT, Claude and more) side by side. Open a local project folder to send code context, compare each AI's code changes, and apply or undo them. It uses each service's own web chat as-is, so **no API keys are needed**.

**[Install](#quick-start)** · **[Features](#features)** · **[User guide](docs/en/guide.md)** · **[Privacy](PRIVACY.md)**

<img src="docs/screenshots/en/02-ask-all.png" width="100%" alt="Four AI chats answering the same question side by side">

> **Interface language (v0.30.0):** the app's screens are available in **English and Korean**. It follows your Windows (or Chrome) language automatically — Korean on a Korean system, English otherwise — and you can switch any time in **?** (Settings) › **Language**. Since v0.31.0 the requests the app writes for the AIs (synthesis, analysis, debate, project mode) and the built-in templates follow the same language; your own questions, templates and skills are sent as written.

## At a glance

| | |
|---|---|
| **AI services** | Gemini · ChatGPT · Claude · DeepSeek · Perplexity · Grok · Mistral · Qwen · Z.ai · Genspark · Duck.ai (11) + an optional local LLM on your PC |
| **Side by side** | Up to 6 panels, 4 layouts (grid · row · main · 2col), focus one panel |
| **Ask** | One input box sends to every panel; file attachments; prompt templates with variables; skills (SKILL.md) |
| **Work with answers** | Compare view (highlight differences, disagreement table), ask one AI to merge the others, history and search, export to Markdown / HTML (→ PDF), rate answers `[+1]` / `[-1]` |
| **Code work** | Send a local project folder → compare each AI's changes → preview, run tests, apply, undo; protects against cut-off answers; sends only changed files on follow-ups |
| **Run & check** (v0.41–0.46) | Check this PC's dev tools → **▶ Run app** → in-app **preview window** with automatic error checks → **ask an AI about a screen capture**, compare before/after → **Run and look · Looked at it** on the roadmap card — see with your own eyes that the work really runs (Windows app) |
| **In the browser** | Chrome extension: the same app in one tab, right-click to ask about a page, and a **side panel** with 2 AIs next to the page you are reading |
| **Runs as** | Windows app (Electron, sign in once with Google, auto-update) · Chrome extension (uses the accounts already signed in to Chrome) |

## How it works

- Each AI opens in a panel **exactly as its own website**. The app only types your question, presses send, and reads the answer.
- There is **no Multitude LLM server**. Your questions go only to the AI services you open. History stays on your PC (encrypted on Windows). → [Privacy](PRIVACY.md)
- The Windows app and the Chrome extension share the same screens and logic.

## Features

| Area | Feature | What it does |
|---|---|---|
| **Ask** | Ask all | Sends to every enabled panel; each shows `answering… → done · N chars` |
| | Attachments | Drag & drop, Ctrl+V (screenshots), or `[+] 파일`; adapts to what each service accepts |
| | Templates & skills | `{{variable}}` templates, up to 3 SKILL.md skills, AI-assisted compression |
| **Answers** | Synthesis | Collects the other answers and asks one AI for errors, gaps and a final answer |
| | Compare & analysis | Answers in columns, highlight sentences that differ, agreements / disagreement table / weak claims / final answer |
| | Hand-offs & debate | Hand one AI's answer to another for review, counter-argument or continuation; let 2–3 AIs debate and a judge AI conclude (v0.26.0) |
| | History & export | Saves the last 500 questions with answers (100–2000 in settings); search with filters (period, AI, rating, tags, star), group by conversation thread, export MD / HTML, several records in one document (v0.27.0) |
| | Stats & self-check | Completion rate, response time, usage-limit detection and satisfaction per AI; suggested AIs per question kind (v0.27.0); warns when a site's layout changes |
| **Code** | Project mode | Sends folder structure and chosen files (3-level ignore rules, secret scan); handles `NEED_FILES` requests |
| | Presets & skill versions | Save template · skills · panels · layout · synthesis · debate settings as a work preset and switch in one click; skills keep their previous versions with diff and restore (v0.29.0) |
| | Move settings | Export settings, templates, skills and presets as one `.mla.json` file, optionally password-encrypted; history, projects and cookies are never included (v0.29.0). Picked history records go in a separate `.mla-history.json` file (v0.35.0); a single template, skill or preset can be shared on its own |
| | Apply changes | Apply from the bar under each panel, compare across AIs, apply by hunk, undo; a failed multi-file apply rolls back; mix changes from several AIs per file and pick up work after a restart (v0.28.0) |
| | Cut-off protection | Blocks truncated or abbreviated code, find/replace blocks for long files, continue automatically, plan-first mode |
| | Test run, git console & commit | Compare `npm test` and lint / typecheck / build before/after (v0.28.0); commit only the applied files, never pushed (v0.28.0); run git commands in that folder (Windows app) |
| | **Run & check** | The sidebar shows whether **the tools this project needs** (node, npm, python, JDK, gcc, cmake, dotnet, cargo, go, docker and ~50 more) are on this PC with the right version — green ready, yellow needs a look, red missing — plus missing `node_modules`, `.venv`, `.env`, busy ports and a stopped Docker engine; copy the install command or open the official guide (nothing is installed, v0.41.0); one line about this PC is added to project questions, each roadmap task lists the tools it needs and the card warns when one is missing, and test runs stop early with the reason (v0.42.0); **▶ Run app** starts `npm run dev` (or start, serve, preview) from the sidebar, shows the address it found (`http://localhost:5173`) as a big button, with a log window and ■ Stop (v0.43.0); a **preview window** opens the app inside Multitude and checks for console errors, failed requests and a blank screen (v0.44.0); **capture the screen and ask an AI** (picture, AI and text shown before you press Send) and **compare the screen before and after** a change (v0.45.0); the roadmap card offers **▶ Run and look** and **✓ Looked at it** (optionally required before Done), and programs that are not servers can be **run once** with arguments (v0.46.0) |
| | Roadmap | Split a plan into milestones and tasks with an AI, track each task's status (dependencies lock later tasks), see a progress ring, milestone bars, dependency map and burndown, and write `docs/procedure.md` and `README.md` into the project without touching text you wrote (v0.38.0); a sidebar card tracks the current task without opening the window, moves it to verifying when you apply and asks to mark it done when tests pass (v0.40.0) |
| **Extension** | Side panel | Two AIs in Chrome's side panel; the page you are reading is sent along |
| | Ask about a page | Right-click › selected text or the whole page goes into the app |
| | Local LLM | Ollama / LM Studio / any OpenAI-compatible server on localhost as a panel; nothing leaves your PC; can judge synthesis/debate and compress skills without a panel, with a context limit (v0.29.0); up to 3 local panels with their own models, text-file attachments and semantic history search (v0.36.0) |

## Quick start

**Chrome extension**

- From the [Chrome Web Store](https://chromewebstore.google.com/detail/multitude-llm/hbcmngnjbheghjbcpfhlbjmdmpfmchel)
- Or load it yourself: download this repository (**Code → Download ZIP**) → open `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → choose the `extension` folder.
- Pin **Multitude LLM** in the toolbar and click it to open the app tab. For services that are not signed in, click **Login tab** in the panel header and sign in — the panel reconnects by itself.
- Side panel: `Alt+Shift+S`.

**Windows app** — run `MultitudeLLM-Setup-<version>.exe` from [Releases](https://github.com/dyj02056/multitude_llm_ai/releases). The installer is not code-signed yet, so SmartScreen may warn: choose **More info → Run anyway**. The app tells you when a new version is out.

**Development**

```bash
git clone https://github.com/dyj02056/multitude_llm_ai.git
cd multitude_llm_ai
npm install
npm start          # Windows app
npm test           # unit tests
npm run build:ext  # rebuild extension/ from src/
```

## Known limitations

- **When a site changes its layout**, typing or reading answers can break. The panel shows `⚠`; selectors are fixed remotely through a signed `remote/selectors.json` without a new release.
- Each service's **own usage limits and terms** apply. When a limit is hit the panel shows `[limit]`.
- The interface is English or Korean (v0.30.0), and since v0.31.0 so are the **requests the app writes for the AIs** (synthesis, analysis, debate, project mode) and the built-in templates. Your own questions, templates and skills are sent exactly as you wrote them. Sample text in screenshots is Korean.
- Accessibility: keyboard focus, dialog focus handling, labels, text and control-border contrast, a keyboard-navigable file tree and app zoom were reviewed against WCAG AA (v0.30.0 – v0.31.0), but not tested with a real screen reader — see [docs/accessibility.md](docs/accessibility.md) (Korean).
- The extension must be re-granted folder access each time the app tab opens a project, and has no git console or test run.
- History and settings stay **on this PC only**. The Windows app encrypts them with Windows DPAPI; the extension stores them unencrypted in Chrome's extension storage.

## Documentation

| | |
|---|---|
| English user guide | [docs/en/guide.md](docs/en/guide.md) |
| Privacy policy | [PRIVACY.md](PRIVACY.md) |
| Korean docs (full) | [README.md](README.md) · [사용 안내](docs/guide.md) · [프로젝트 모드](docs/project-mode.md) · [크롬 확장](docs/chrome-extension.md) · [보안](docs/security.md) |
| Changes | [docs/changelog.md](docs/changelog.md) (Korean) · [Releases](https://github.com/dyj02056/multitude_llm_ai/releases) |
