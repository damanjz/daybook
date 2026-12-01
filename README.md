<img src="docs/screens/logo.png" width="72" alt="Daybook logo: a 3 by 3 calendar grid with the centre day lit">

# Daybook

**[Website](https://damanjz.github.io/daybook/)** · **[Try it in your browser](https://damanjz.github.io/daybook/app/)** · **[Download](../../releases/latest)**

<a href="https://damanjz.github.io/daybook/"><img src="docs/screens/preview.gif" width="760" alt="Building a KPI with conditions and a target, then logging work and watching the dashboard update. Click for the full one-minute video."></a>

*A short clip from the [one-minute video](https://damanjz.github.io/daybook/).*

A private work dashboard you set up for your own job. It covers:
- Logging your work in your own words: your work types, your fields, your statuses.
- Tracking your own KPIs, with targets, for any date range, plus a day-by-day calendar.
- Recording productivity screenshots with the figures you confirm.
- Cleaning up meeting notes.

Everything stays on your computer: no account, no server, no internet.

**Download:** see [Releases](../../releases).
- `Daybook-2.1.0-setup.exe` (7.0 MB; Windows shows 6.6 MB) installs for your user, no admin needed.
- `Daybook.exe` (9.0 MB; Windows shows 8.6 MB) runs without installing.
- `Daybook-2.1.0-mac.dmg` is the Mac app, for Apple Silicon and Intel Macs.
- Or download the source and open `index.html` in Chrome or Edge.

![The overview: your own KPIs with targets, a daily chart, breakdowns and recent entries](docs/screens/overview.png)

| Set up for your job | Build your own KPIs |
|---|---|
| ![Setup, step 1: pick a starting template](docs/screens/setup.png) | ![The KPI editor with conditions, a target and a live preview](docs/screens/kpi-editor.png) |
| **Every day on a calendar** | **Meeting notes, sorted** |
| ![The calendar with a day open](docs/screens/calendar.png) | ![Rough notes sorted into decisions, actions and questions](docs/screens/meeting-notes.png) |

## Setup
1. Install it, or unzip the source anywhere, for example `Documents\Daybook`.
2. Double-click `index.html`. It opens in Chrome or Edge.
3. The setup takes about a minute:

   | Step | What you do |
   |---|---|
   | 1. Your role | Pick a starting template: Designer, Developer, Support, Sales, Finance, General or Blank |
   | 2. What you log | Rename, recolour, remove or add work types |
   | 3. Fields | Name the details you record (a client, a count, a yes/no, a list of choices) and pick which types use them |
   | 4. KPIs | Choose what to measure: count entries or add up a field, only for some entries, with an optional target |
   | 5. Review | Optionally add sample data to look around first |

4. Bookmark the page.

- **No install needed:** no admin rights and no internet connection.
- **Already have a backup?** Choose **Restore a backup** on the first setup screen.

## Desktop app (Windows)
The same app in its own window, offline, in two forms:
- **Installer:** `Daybook-2.1.0-setup.exe`, 7.0 MB (Windows shows 6.6 MB).
  - It installs for you only, with no admin rights, and adds Start menu and desktop shortcuts.
  - It appears in **Settings > Apps** with a full uninstaller.
  - **To uninstall:** in Daybook, **Settings > Data > Uninstall Daybook…**, or Windows **Settings > Apps**. Daybook offers a backup first and keeps your data unless you tick **Also delete my data**.
- **Portable:** `Daybook.exe`, 9.0 MB (Windows shows 8.6 MB). Double-click it from any folder, a USB stick, or your Desktop.
- **Needs:** Windows 10 or 11, which already include the WebView2 runtime it uses.
- **Your data:** it keeps its own data, separate from the browser version, in `%LOCALAPPDATA%\app.daybook.desktop`.
  - To move your data between the two versions: **Settings > Data > Download backup** in one, then in the other use **Settings > Data > Choose backup…** (or **Restore a backup** on its first setup screen).
- **Automatic backups:** each day you use it, the app saves a backup by itself to `Downloads\Daybook backups` and keeps the last 14. Restore one with **Settings > Data > Choose backup…**.
- **Files you save:** backups, CSV and Markdown exports go straight to your Downloads folder. A file never overwrites another with the same name.
- **Work laptops:** a locked-down laptop may block running a new `.exe`. The browser version (`index.html`) still works there.

## Mac app
- **Install:** open `Daybook-2.1.0-mac.dmg` and drag Daybook to Applications. It runs on macOS 10.15 or later, on Apple Silicon and Intel.
- **First open:** the app is not signed by Apple, so the Mac blocks it once. Open **System Settings > Privacy & Security**, scroll down, and click **Open Anyway** next to Daybook. On macOS 14 or earlier you can instead right-click Daybook in Applications and choose **Open**.
- **Your data:** kept in your user Library, separate from the browser version. Move it with a backup, as above.
- **To uninstall:** **Settings > Data > Uninstall Daybook…** moves it to the Trash, or drag it to the Trash yourself.
- **Building it:** GitHub builds it on its Mac machines (Actions tab > **Build Mac app** > Run workflow), or on a Mac run `sh desktop/build-mac.sh`.

## Daily use
| Task | Where |
|---|---|
| Log work | **Add entry** in the sidebar, or press `N` on any screen |
| Your KPIs for today, this week, this month or custom dates | **Overview**. Each card shows the change from the previous period and progress to its target |
| See or fix what happened on a date | **Calendar**: click a day, or use the arrow keys and Enter |
| Search, filter, edit, delete, export CSV | **Work log** |
| Productivity screenshot | **Snapshots > New snapshot**: upload a PNG or JPG, optionally click *Suggest from image (OCR)*, check the values, **Confirm and save** |
| Meeting notes | **Meeting notes > New note**: paste or upload `.txt`/`.md`, fix the text, **Format offline**, edit, then **Approve**, copy or download `.md`, and link it to an entry |
| Change what you track | **Settings**: Work types, Fields, KPIs, Dashboard (breakdowns), Templates |
| Rename Date, Work type, Title, Status or Notes | **Settings > Fields**, under *On every entry*. The new names show on the entry form, work log, KPI conditions and CSV |
| Share your setup with a colleague | **Settings > Templates > Export setup**. They use **Import setup**; no entries are shared |

## How KPIs are counted
- A KPI either **counts** the matching entries or adds up a number or duration field: **sum, average, lowest or highest**.
- **Conditions** limit which entries count, for example "Status is done" or "Client is Acme". All conditions must match, or any one of them.
- Each entry counts once per KPI.
- **Targets** scale to the range you are looking at. A target of 40 per week shows as about 171 for a 30-day month.
- **Screenshot figures** are shown as reported, with their own dates, and never added to your KPIs.
  - Only a snapshot whose period is a single day appears on the calendar. It shows as a hatched day.

## Your data
- **Saved in:** this browser's local storage (IndexedDB).
- **Lost if:** you clear browser data, or use another browser or computer. It will not be there.
- **Backup:** use **Settings > Data > Download backup** regularly. It is one JSON file with your setup and screenshots. **Restore** brings it back.
- **OCR:** bundled in `vendor/ocr` and runs on this computer, in English. Images are never uploaded.

## AI rewrite for notes (optional, off by default)
**Offline formatting:** always available.
- It sorts your own lines into Discussion, Decisions, Action Items, Open Questions and Follow-ups.
- It keeps owners and due dates only when you wrote them.
- It flags unclear lines and actions with no owner or due date as **[Review]**.
- It does not rewrite.

**Full AI rewrite:** set it up in **Settings > AI**.

| Option | What you need | Where the key lives |
|---|---|---|
| Ollama on this computer | Ollama running, started with `OLLAMA_ORIGINS=*` | No key; nothing leaves the computer |
| AI API subscription, **direct** | An API key from OpenAI, Anthropic (Claude), Google Gemini or OpenRouter | Only in this browser. Never in backups or exports. Use **Forget saved key** to remove it |
| AI API subscription, **through the local proxy** | Node 18+ and the key | In the proxy's environment, never in the browser |

- **API keys:** a ChatGPT Plus or Claude Pro subscription does not include API access. Create an API key on the provider's developer site; it is billed per use. Set a spending limit there.
- **Model:** each provider comes with a suggested model. Type any other model your plan includes.
- **Test connection:** lists models only and uses no credits.
- **Proxy:**
  ```powershell
  $env:PROVIDER="anthropic"; $env:UPSTREAM_KEY="<your key>"; node proxy\ai-proxy.mjs
  ```
  - `PROVIDER` can be `openai`, `anthropic`, `gemini`, `openrouter` or `custom` (any OpenAI-compatible address, set in `UPSTREAM_URL`).
  - Then choose *Through the local proxy*, address `http://localhost:8787`.

Each AI request asks you first and names exactly what is sent and where. Check your employer's policy before sending work notes to any outside AI service.

## Files
- `index.html`, `css/`, `js/`: the app. Plain HTML, CSS and JavaScript, no build step.
- `vendor/ocr/`: offline Tesseract OCR (Apache-2.0, see `LICENSES/`).
- `proxy/ai-proxy.mjs`: optional AI proxy.
- `desktop/`: the Windows app (Rust, Tauri 2). `desktop\build.ps1` builds both the portable exe and the installer. It needs Rust (rustup.rs) and the Tauri CLI (`cargo install tauri-cli --version "^2" --locked`).
- `brand/`: the logo (`logo-mark.svg`, `logo-mark-reverse.svg` for dark backgrounds) and the anti-slop audit results.
- `site/`, `tools/site/build.mjs`: the website (damanjz.github.io/daybook), published by `.github/workflows/pages.yml` with the browser version of the app at `/app/`.
- `promo/`: the promo videos (raea compositions). To rebuild them, run `node tools/promo/capture.mjs`, `prep.mjs` and `make-fonts.mjs` first: footage and the local Windows fonts are not in the repository.
- `tests/`, `package.json`: automated checks, for anyone changing the code.

## Changing it with AI
Open this folder in your AI coding tool (Claude Code, Cursor, Codex, Copilot) and ask for the change.
- **The guide:** `AGENTS.md` tells the AI how the app is built and which rules it must keep. `CLAUDE.md` points Claude to it. Most tools read these automatically; if one doesn't, tell it "read AGENTS.md first".
- **Checking changes:** after a change, ask the AI to run the checks. This needs Node 18+: run `npm install` once, then `npm test`.
- **Before big changes:** download a backup (**Settings > Data**).
