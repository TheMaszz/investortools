# InvestorTools

A personal stock-analysis dashboard for a Webull portfolio. It combines prices, SEC fundamentals, company news, and management guidance into one transparent **Buy / Hold / Trim / Sell** signal with reasons, an ATR-based buy zone, a target, and a stop.

> Decision support, not investment advice. InvestorTools is **read-only**: it has no brokerage credentials and never sends orders.
>
> The interface copy is currently in Thai. This README is in English.

---

## What works today

- **Portfolio** — add, edit, and delete holdings with symbol, asset type, shares, average cost, sector, account, opened date, and notes. Supports stocks, broad-market ETFs, and sector ETFs.
- **Dashboard** — market value, cost basis, unrealized P/L, day change, a 180-day portfolio-value chart with 1M / 3M / All ranges, a decision queue, price levels, allocation versus caps, news, morning brief, event calendar, and USD→THB conversion.
- **Ticker page** — interactive price chart with SMA50, buy zone, target, stop, and your average cost; signal summary; entry and risk reasons; four-layer score breakdown; past signals with 1/3-month outcomes; news; and earnings/dividend events.
- **Morning brief** — a brief generated from signals, an AI-written Thai news digest, the latest signals, and analyzed news.
- **Risk** — position and sector concentration against configurable caps, per-asset ETF caps, and the event calendar.
- **Signal journal** — every signal is stored with the data date it used. Outcomes are tracked at 30 and 90 days against **SPY**, with win rate, average excess return, breakdowns by confidence band and action, and a small-sample warning below 20 observations.
- **Settings** — a live connection dashboard for every provider, editable AI/data keys, scoring weights, action thresholds, risk caps, ATR multiples, demo mode, and the cron secret. You can also run the daily job and inspect the database path from here.
- **Daily job** — Tiingo price backfill, Finnhub quotes/news/earnings calendar, AI news classification and digest, SEC fundamentals, rule-based signals, outcome tracking, and the morning brief. Available from the UI, the CLI, or an HTTP endpoint.
- **Windows desktop build** — Electron packaging with installer and portable builds.

### Not in this version

- Watchlist (the `/watchlist` page is a roadmap placeholder)
- Telegram notifications
- CSV import or Webull sync
- Automatic re-tuning of scoring weights from outcomes

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16.5.1 (App Router, Turbopack, Cache Components) |
| Desktop | Electron 45 + electron-builder 26 (Windows 11 x64) |
| UI | React 19.3.1, Tailwind CSS 4.3.3, Base UI, shadcn-style components, Phosphor Icons |
| Language | TypeScript 5 |
| Database | SQLite via `better-sqlite3` 13 (local file) |
| AI | Gemini ↔ Groq ↔ Ollama with automatic fallback |
| Market data | Finnhub (quotes, news, earnings calendar), Tiingo (adjusted end-of-day bars), SEC EDGAR (10-K/10-Q/8-K and XBRL) |
| FX | `open.er-api.com` for USD→THB (no key required) |
| Fonts | Geist for Latin text, Anuphan for Thai glyphs, Geist Mono for code |

---

## Getting started

Requirements: Node.js 20 or newer. Windows 11 is the primary target; development also works on macOS/Linux.

```bash
npm install
copy .env.example .env      # macOS/Linux: cp .env.example .env
npm run dev
```

Open <http://localhost:3000>, then add holdings on the **Portfolio** page. API keys, models, scoring weights, and risk limits are configured in **Settings** — you do not need to edit `.env`.

Want to explore the UI before entering a real portfolio?

```bash
npm run db:seed             # 6 demo stocks with prices, news, and signals
npm run db:demo             # reset, then seed
npm run db:reset            # clear every table
```

`db:seed` marks the database as sample data (`data_mode=demo`) and the dashboard shows a warning banner. You can also toggle demo mode from **Settings**.

> Seeded prices and news are synthetic (`Demo Wire`). Never use them for real decisions.

---

## Configuration

### Resolution order

Every runtime setting is resolved in this order:

1. **SQLite** — values saved from the `/settings` page (`app_settings` table)
2. **`.env`** — optional fallback for existing installations
3. **Built-in defaults** — `src/lib/settings/app-config.ts` and `src/config/scoring.ts`

`DATABASE_PATH` is the one exception: the app must locate the database before it can read stored settings, so it only comes from `.env` (or the default `data/investortools.db`). The desktop app sets it automatically.

### What you can edit in Settings

| Group | Settings |
| --- | --- |
| AI | Primary and fallback provider, Gemini API key/model/thinking budget, Groq API key/model, Ollama host/model, news per symbol, AI call cap per run |
| Data | Finnhub API key, Tiingo API key, SEC EDGAR User-Agent, cron secret, demo mode |
| Scoring | Weights for fundamentals, valuation, news, and technical layers; buy/hold/trim thresholds |
| Risk | Single-stock cap, single-sector cap, broad ETF cap, sector ETF cap, ATR stop and target multiples |

Saving is all-or-nothing: every numeric field is validated on the server before anything is written.

### Connection dashboard

The top of `/settings` checks each service in parallel with a small real request:

| Service | Check |
| --- | --- |
| Gemini | Lists models with your key |
| Groq | Lists models and verifies the configured model exists |
| Ollama | Reads `/api/tags` and verifies the configured model is pulled |
| Finnhub | Fetches a test quote |
| Tiingo | Fetches a short window of daily bars |
| SEC EDGAR | Downloads the ticker file with your User-Agent |
| SQLite | Runs `SELECT 1` |
| Cron secret | Confirms a secret is configured |

Each row shows connected / not configured / failed with a short detail and latency. **API keys never reach the browser** — the page only receives status strings.

### Secrets

Keys are stored in SQLite on your machine. The settings form only shows whether a key is configured, never the value. Leaving a secret field blank keeps the stored value; saving a new value replaces it.

### Optional `.env` fallback

`.env.example` intentionally contains only `DATABASE_PATH`. The variables below still work as fallbacks if you prefer environment configuration or are upgrading an existing installation.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_PATH` | `data/investortools.db` | SQLite file location. The desktop app sets `%APPDATA%\InvestorTools\data` automatically |
| `AI_PROVIDER` | `gemini` | `gemini`, `groq`, or `ollama` |
| `AI_FALLBACK_PROVIDER` | `ollama` | Provider tried when the primary fails or is not configured |
| `GEMINI_API_KEY` | — | Key from Google AI Studio |
| `GEMINI_MODEL` | `gemini-flash-lite-latest` | Model used for Gemini |
| `GEMINI_THINKING_BUDGET` | `0` | `0` disables thinking for faster responses |
| `AI_NEWS_PER_SYMBOL` | `2` | News items sent to AI per symbol (max 5) |
| `AI_MAX_CALLS_PER_RUN` | `20` | AI call cap per daily run |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` | Local Ollama server |
| `OLLAMA_MODEL` | `qwen3:4b` | Local model name |
| `GROQ_API_KEY` | — | Key from Groq Console |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | Model used for Groq |
| `FINNHUB_API_KEY` | — | Finnhub free tier (US market quotes and news) |
| `TIINGO_API_KEY` | — | Tiingo free tier (adjusted daily bars) |
| `SEC_USER_AGENT` | — | A real name and contact email, e.g. `Somchai somchai@example.com` |
| `CRON_SECRET` | — | When set, `/api/cron/daily` requires `Authorization: Bearer <secret>` |
| `DEMO_DATA` | `false` | Fallback demo flag when `data_mode` is not stored |

Ollama counts as configured whenever a host is set, because it runs locally without a key.

---

## How signals are calculated

Signals are deterministic and auditable: code computes every number. AI only reads news and filing text, then returns classifications and reasons.

### Layers and default weights

| Layer | Default weight | What it measures |
| --- | --- | --- |
| Fundamentals | 30% | Revenue/EPS growth, margins, debt, free cash flow |
| Valuation | 25% | P/E, PEG, EV/Sales (when available), P/E versus its own history |
| News & plans | 25% | Guidance, deals, litigation, insider activity, classified news impact |
| Technical | 20% | MA50/MA200, RSI, ATR, support/resistance, price trend |

For ETFs, fundamentals and valuation are skipped (weight 0); news and technical weights are normalized. When a layer lacks data, its weight is reduced: complete = 100%, partial = 50%, missing/skipped = 0%. Weights are renormalized. If less than **40%** of the weight has usable data, no signal is produced.

### Action thresholds

| Total score | Action |
| --- | --- |
| ≥ 70 | Buy |
| ≥ 50 | Hold |
| ≥ 35 | Trim |
| < 35 | Sell |

Overrides:

- Fundamentals < 30 → **Sell** immediately (confidence 88), even if short-term news is good.
- Fundamentals < 40 and total ≥ 50 → **Trim** (confidence 72).
- Confidence starts at `50 + |score − 50|`, clamped to 55–95, then reduced when data coverage is low.

### ATR price levels

ATR levels are decision ranges, not price forecasts.

| Level | Default |
| --- | --- |
| Buy zone | `price − 0.75×ATR` to `price − 0.15×ATR` |
| Target | `price + 4×ATR` (`+2×ATR` when the valuation score is below 35) |
| Stop | `price − 2×ATR` |

### Portfolio risk caps

| Limit | Default |
| --- | --- |
| Single stock | 15% of portfolio value |
| Broad-market ETF | 75% |
| Sector ETF | 25% |
| Single sector | 40% |

These are warnings, not forced sells. When a position exceeds its cap, a portfolio guard can subtract up to 20 points from the total score (linear from the cap to 1.5× the cap).

All defaults live in `src/config/scoring.ts`; change them in **Settings** to apply immediately.

---

## Daily job and scheduling

Run from the **Settings** page, the CLI, or HTTP:

```powershell
curl.exe -X POST http://localhost:3000/api/cron/daily -H "authorization: Bearer YOUR_SECRET"

npm run job:daily
```

`POST` and `GET` are both accepted. If `CRON_SECRET` is configured (in Settings or `.env`), the request must include the Bearer token; otherwise the endpoint is open on localhost.

Steps, in order:

1. **Prices** — backfill adjusted daily bars for holdings plus `SPY` (Tiingo)
2. **Quotes** — latest quote per symbol (Finnhub), throttled to about 1.1 seconds per symbol
3. **News** — company news from the last 3 days, up to 5 items per symbol (Finnhub)
4. **Analyze** — AI classifies pending news with caching and the configured call cap
5. **Digest** — AI writes a Thai digest of the most important news
6. **Fundamentals** — refresh SEC XBRL metrics for holdings
7. **Signals** — generate rule-based signals from stored bars, fundamentals, and classified news
8. **Outcomes** — record 30/90-day outcomes versus SPY when due
9. **Brief** — build the morning brief from today's signals

Every step reports `ok`, `skipped`, or `failed`. Results are stored in `job_runs` and shown in the UI.

### Windows Task Scheduler

The simplest single-user setup does not need the app to stay open and does not need a cron secret. Point Task Scheduler at `scripts/run-daily.ps1`, which runs `npm run job:daily` and appends output to `data/job-daily.log`.

```powershell
$root = "C:\path\to\investortools"
$action = New-ScheduledTaskAction -Execute powershell.exe -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$root\scripts\run-daily.ps1`"" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Tuesday,Wednesday,Thursday,Friday,Saturday -At 7:00AM
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName investortools-daily -Action $action -Trigger $trigger -Settings $settings
```

The Tuesday–Saturday 07:00 Asia/Bangkok schedule follows the US close (Monday–Friday US time). If the machine is off, the task runs when it next starts. Test with `Start-ScheduledTask investortools-daily`; remove it with `Unregister-ScheduledTask investortools-daily`.

To call the HTTP endpoint from Task Scheduler instead, keep the app running and use:

```powershell
powershell.exe -NoProfile -Command "Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/cron/daily -Headers @{ Authorization = 'Bearer YOUR_SECRET' }"
```

On macOS/Linux:

```cron
0 7 * * 1-5 curl -s -X POST http://localhost:3000/api/cron/daily -H "authorization: Bearer YOUR_SECRET"
```

---

## Pages and API

| Route | Page |
| --- | --- |
| `/` | Portfolio overview and decisions |
| `/portfolio` | Holdings, allocation, and risk rules |
| `/tickers/[symbol]` | Four-layer analysis for one symbol |
| `/morning` | Morning brief and AI news digest |
| `/risk` | Concentration, caps, and event calendar |
| `/journal` | Signal journal and benchmark outcomes |
| `/watchlist` | Roadmap placeholder |
| `/settings` | Connection status, all settings, daily job |

| API | Capability |
| --- | --- |
| `GET /api/health` | Database status and non-secret config flags |
| `GET/POST /api/holdings` | List holdings with summary / create a holding (Zod validated) |
| `GET/DELETE /api/holdings/[id]` | Read or delete one holding |
| `GET /api/tickers/[symbol]` | Position, latest signal, total score, and recent news |
| `GET/POST /api/cron/daily` | Run the daily job (Bearer token when a secret is configured) |

---

## Project structure

```text
src/
  app/
    (app)/                  # Main screens sharing the app shell
      page.tsx              # Dashboard
      portfolio/            # Holdings + server actions
      tickers/[symbol]/     # Ticker analysis
      morning/ risk/ journal/ watchlist/ settings/
    api/                    # Route handlers
    layout.tsx              # Fonts, metadata, dark theme
    globals.css             # Design tokens and named text styles
  components/
    charts/ common/ dashboard/ layout/ morning/ portfolio/ settings/ ticker/ ui/
  config/
    scoring.ts              # Default weights, thresholds, price rules, risk caps
    settings-keys.ts        # Canonical SQLite setting keys
    nav.ts                  # Navigation
  lib/
    ai/                     # Gemini / Groq / Ollama + fallback + JSON validation
    analysis/               # Fundamentals, valuation, news, technicals, signals
    db/                     # Client, schema, migrations, repositories
    domain/types.ts         # Shared domain types
    jobs/                   # Daily job, news analysis, backfill, outcomes, brief
    portfolio/service.ts    # Portfolio calculations
    providers/              # Finnhub, Tiingo, SEC EDGAR
    scoring/                # Score rules + unit tests
    settings/               # Runtime config + connection checks
scripts/                    # seed, reset, daily, backfill, PowerShell runner
electron/                   # Electron main process + splash + icon
electron-builder.yml        # Windows installer/portable packaging
docs/ARCHITECTURE.md
data/                       # SQLite database (gitignored)
```

---

## Data, backup, and portability

- The database is a single SQLite file at `data/investortools.db`. WAL mode may create `-wal` and `-shm` while the app is running.
- Back up by closing the app and copying the whole `data/` folder.
- The database is gitignored because it contains your real portfolio.
- To move a portfolio into the desktop app, close it first, copy the project's `data/` folder over `%APPDATA%\InvestorTools\data\`, then reopen the app.

---

## Windows desktop app (Electron)

The desktop app runs the same Next.js server locally on `127.0.0.1` inside an Electron window. Users do not need Node.js installed.

```bash
npm run electron:dev      # next dev + Electron window with hot reload
npm run electron:start    # build, then open the desktop window
npm run electron:pack     # build an unpacked folder in release/win-unpacked
npm run electron:build    # build installer + portable in release/
```

Artifacts from `electron:build`:

- `release/InvestorTools-Setup-0.1.0.exe` — per-user installer, no admin required
- `release/InvestorTools-0.1.0-portable.exe` — run without installing

Installed data locations:

| Item | Location |
| --- | --- |
| SQLite database | `%APPDATA%\InvestorTools\data\investortools.db` |
| Settings file | `%APPDATA%\InvestorTools\.env` (created from `.env.example` on first run) |
| Server log | `%APPDATA%\InvestorTools\logs\server.log` |

Use the **File** menu (press `Alt` to reveal it) to open the data folder or `.env`, then choose **Restart app** for changes to take effect.

Notes:

- The project's `.env` is never bundled into the installer; secrets stay on your machine.
- The installer is not code-signed, so Windows SmartScreen may warn you. Choose **More info → Run anyway**.
- Install in the default per-user location so Next.js can write its cache. Installing under `Program Files` requires administrator rights.
- To use your own icon, replace `build/icon.png` / `build/icon.ico` and rebuild, or run `npm run electron:icon`.
- If electron-builder stalls while downloading tools, use a mirror:

  ```powershell
  $env:ELECTRON_BUILDER_BINARIES_MIRROR = "https://npmmirror.com/mirrors/electron-builder-binaries/"
  npm run electron:build
  ```

---

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server (Turbopack) |
| `npm run build` | Production build |
| `npm run start` | Run the production build |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests for scoring, signals, jobs, DB, and settings |
| `npm run lint` | ESLint |
| `npm run db:seed` | Insert demo data without replacing an existing portfolio |
| `npm run db:demo` | Reset, then seed |
| `npm run db:reset` | Clear every table |
| `npm run job:daily` | Run the daily job from the CLI |
| `npm run backfill` | Backfill adjusted daily bars (holdings + SPY, 2 years by default) |
| `npm run electron:dev` | Desktop app in development (Electron + next dev) |
| `npm run electron:start` | Build and open the desktop app |
| `npm run electron:build` | Build the Windows installer and portable app |

Backfill options:

```bash
npm run backfill -- --years=5
npm run backfill -- --symbols=AAPL,MSFT,SPY
npm run backfill -- --full        # refetch the full range even if stored bars exist
```

---

## Troubleshooting

| Symptom | Check |
| --- | --- |
| 500 error about the database | The `data/` folder is writable and the file is not open in another program |
| `better-sqlite3` fails after changing Node | `npm rebuild better-sqlite3` |
| No quotes or news | Set Finnhub (and Tiingo for history) in **Settings**, then run `npm run job:daily` |
| Chart shows no history | `npm run backfill` (needs a Tiingo key) or add the symbol with more bars |
| No signals | Run the daily job; signals need enough price bars, fundamentals, and classified news (at least 40% data coverage) |
| AI not working | Configure a provider key or open Ollama; raw news is still stored if AI fails |
| AI returns 429 | Free-tier quota exhausted; switch to `gemini-flash-lite-latest` or lower news per symbol |
| SEC returns 403 | Set a real `SEC_USER_AGENT` with a contact email in **Settings** |
| Ollama not connected | Start Ollama and run `ollama pull <model>` for the configured model |
| Demo banner will not go away | Run `npm run db:reset` or turn off demo mode in **Settings** |
| Desktop app blocked by SmartScreen | Choose **More info → Run anyway** (the installer is unsigned) |

---

## Limitations and safety

- Finnhub's free tier is rate limited; the daily job waits about 1.1 seconds between symbols.
- Tiingo's free tier has hourly and daily limits; the backfill command respects request delays.
- SEC requires a real User-Agent and limits traffic to 10 requests per second.
- ATR levels are ranges derived from volatility, not forecasts.
- The US market chip models regular weekday sessions only; exchange holidays are not included.
- There is no login. Run the app on your own machine. If you expose it to a LAN, put it behind a reverse proxy with authentication.
- Numbers and signals are decision-support tools. They do not guarantee returns; verify source data before acting.

---

