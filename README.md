# Capital Friends: free family net worth tracker for India

**Track every family member's mutual funds, stocks, FDs, EPF, PPF, NPS, gold, insurance and loans in one place, plan goals and retirement, and keep all of it in a Google Sheet in your own Google Drive. Free and open source.**

🌐 Live app: **[capitalfriends.in](https://capitalfriends.in)** · Second address: **[jagadeeshkmanne.github.io](https://jagadeeshkmanne.github.io)** ([why two?](#two-addresses-one-app)) · [Guides](https://capitalfriends.in/guides/) · [Demo videos](https://www.youtube.com/@capitalfriendsin)

> [!IMPORTANT]
> **If capitalfriends.in does not open one day, use [jagadeeshkmanne.github.io](https://jagadeeshkmanne.github.io).** It is the same website and the same app with your same data, made by the same person. Please note it down. [Why two addresses?](#two-addresses-one-app)

Capital Friends tracks everything an Indian family owns and owes — mutual funds, stocks, fixed deposits, PPF, EPF, NPS, gold and silver, property, insurance and loans — for every family member, with one combined family view. Import a CAMS + KFintech consolidated account statement (CAS) and every purchase, SIP, switch and redemption comes in with its real date, so invested amount, XIRR and CAGR are right. There is no server database and no bank or broker login: the app works on one Google Sheet in **your** Drive, as you, and the developer has no access to it.

> Sign in with Google → a private spreadsheet is created in your Drive → the app reads and writes only that sheet, as you.

**Free forever, no ads, no paid tier.** Built by an investor for his own family, and shared for families like his.

<p align="center">
  <img src="react-app/public/landing/app/home.webp" width="190" alt="Family net worth: every member's money as one number">
  <img src="react-app/public/landing/app/mf-summary.webp" width="190" alt="Mutual funds: invested, profit, XIRR and the Nifty indexes">
  <img src="react-app/public/landing/app/rebalance.webp" width="190" alt="Rebalance: the exact units to switch">
  <img src="react-app/public/landing/app/goals.webp" width="190" alt="Goals: what each goal needs today and has">
</p>
<p align="center"><sub>Screens from the app, with a made-up sample family.</sub></p>

> [!TIP]
> **Open data for everyone.** The mutual fund holdings behind Capital Friends are published as a free, open API: what every Indian mutual fund holds, month by month. No key, no sign-up.
> **[capital-friends-india-mf-data](https://github.com/jagadeeshkmanne/capital-friends-india-mf-data)** · [Try the API in your browser](https://jagadeeshkmanne.github.io/capital-friends-india-mf-data/api/) · [Look a fund up](https://jagadeeshkmanne.github.io/capital-friends-india-mf-data/)

---

## Table of contents

- [Who it's for](#who-its-for)
- [Features](#features)
- [How it compares](#how-it-compares)
- [Trade-offs](#trade-offs)
- [Get started](#get-started)
- [Two addresses, one app](#two-addresses-one-app)
- [Free calculators and guides](#free-calculators-and-guides)
- [FAQ](#faq)
- [How it works](#how-it-works)
- [Repository layout](#repository-layout)
  - [react-app — the frontend](#react-app--the-frontend)
  - [gas-webapp — the per-user API](#gas-webapp--the-per-user-api)
  - [master-mf-db — the shared market-data database](#master-mf-db--the-shared-market-data-database)
  - [Open data — India mutual fund holdings](#open-data--india-mutual-fund-holdings)
- [Data flow, step by step](#data-flow-step-by-step)
- [Privacy model](#privacy-model)
- [Running it yourself](#running-it-yourself)
- [Deployment](#deployment)
- [Known limitations](#known-limitations)
- [License](#license)
- [Support the project](#support-the-project)
- [Author](#author)

---

## Who it's for

- Families who want every member's investments — parents, spouse, children — in one place: each person on their own, and the family together.
- People who want a tracker and planner, not another app that sells them funds.
- Anyone who would rather keep their financial data in their own Google Drive than on someone else's server.

## Features

| Area | What you get |
|---|---|
| Mutual funds | Import each member's CAMS + KFintech CAS PDF: every purchase, SIP, switch, STP and redemption with its date. Real money-in (switches are not new money), XIRR and CAGR per fund, portfolio, member and family. NAVs update daily from AMFI. |
| Stocks | Holdings from a broker Excel file or a CDSL/NSDL statement, per demat account; prices update daily. |
| Everything else | Fixed deposits, PPF, EPF, NPS, bonds, gold and silver by weight at today's rate, property. Loans with EMI and months left. Insurance with nominees and a coverage check. |
| Family | Add spouse, parents and children; see each person on their own or the whole family together. Add a family member's Google account so they can sign in with their own account and see the family view. |
| Fund insights | What your funds really hold, from each fund house's monthly holdings: asset mix, market cap, sectors, top stocks, and the overlap between your funds. |
| Performance | Your own NAV for the family, each portfolio and fund, against Nifty 50, Nifty 500, Midcap 150 and Smallcap 250 index funds over the same dates, plus rolling returns from 1 to 10 years. |
| Family net worth | One dashboard: net worth, allocation, funds below their own all-time high, portfolios that need a rebalance, goals on track. |
| Rebalancing | A target allocation per portfolio; fix drift by splitting the SIP, adding a lump sum, or buy-and-sell. |
| Goals | Each goal shows its amount, what it needs today and what is allocated to it, so you see at a glance if it is on track. Your money and SIPs are one pot for all goals (safe money to the goals due in the next 5 years, then the emergency fund, which refills slowly and never by selling equity); when goals are short, one amount, once or as a SIP a month, covers all of them. A glide path moves equity to safety as the date comes near, with a de-risk alert in each person's own name; education can be paid over several years; every goal has a year-by-year plan. |
| Need money | Type an amount and see what to take out first: cash and liquid funds, then a share of each equity fund in profit, with the tax and when it reaches your bank. FDs and funds in a loss come last. |
| Income and expenses | A monthly family budget: what comes in, where it goes, and the EMIs. |
| Retirement buckets | Income (2 years of expenses), Stability (the next 5 years), Growth (the rest). Filled quarterly from five years before retirement, with refill rules for good, bad and recovery years, so you never have to sell equity in a crash. |
| Financial health check | Seven yes/no questions most families miss (term and health cover, emergency fund, nominees, a will…) turned into action items. |
| Family email | A daily or monthly email to the family members you choose, with where everything is. |
| In an emergency | A page for the family with who to call, where the papers are and plain claim steps for health and term insurance. |
| Privacy | No passwords, no server database, and a mask that hides names and numbers on screen. |

Every feature has a plain-English guide at [capitalfriends.in/guides](https://capitalfriends.in/guides/). The app shows facts about your own money; it is not investment advice.

## How it compares

Capital Friends does tracking and planning only. It does not sell or recommend funds, and you cannot invest through it.

| | Capital Friends | Investing apps that also track (e.g. INDmoney, Kuvera) | Research sites with a tracker (e.g. Value Research Online) |
|---|---|---|---|
| Main job | Track and plan for the whole family | Invest, and track what you hold | Fund research and ratings |
| Where your data lives | A Google Sheet in your own Drive | Your account with the company | Your account with the company |
| Open source | Yes | No | No |
| Cost | Free, no ads, no paid tier | See their sites | Free tracker; some tools paid |

Many families use it alongside the app they invest with. A longer comparison: [Free portfolio trackers in India, compared](https://capitalfriends.in/best-free-portfolio-tracker-india/).

## Trade-offs

- **No account linking.** Holdings come from statements and files you import, or what you type in. A fresh CAS each month keeps everything current; NAVs and prices update daily on their own.
- **A web app, not a store app.** It works in the phone browser and can be added to the home screen; there is no Play Store or App Store app yet.
- **India only.** Rupees, AMFI NAVs and NSE prices.

## Get started

1. Open [capitalfriends.in](https://capitalfriends.in) and sign in with Google. A private Google Sheet is created in your Drive.
2. Add family members and their bank and investment accounts.
3. Import each member's CAMS + KFintech CAS ([how to get it](https://capitalfriends.in/cams-cas-import/)) and stock statements, then add FDs, EPF, gold, insurance and loans.

## Two addresses, one app

| | Address | Repository |
|---|---|---|
| Main | **[capitalfriends.in](https://capitalfriends.in)** | This one: all the code |
| Second | **[jagadeeshkmanne.github.io](https://jagadeeshkmanne.github.io)**, the app is at [/app](https://jagadeeshkmanne.github.io/app/) | **[jagadeeshkmanne.github.io](https://github.com/jagadeeshkmanne/jagadeeshkmanne.github.io)**: only a copy of the finished website |

capitalfriends.in has to be renewed and paid for. The second address is free and never has to be renewed. So even if capitalfriends.in does not open one day, every family can still open the app and their data.

Both are made by the same person, [Jagadeesh Manne](https://github.com/jagadeeshkmanne), and both open the same Google Sheet in your own Google Drive. The second repository is filled by the same script that updates the website ([deploy.sh](deploy.sh)). Nothing is changed there by hand.

## Free calculators and guides

No sign-in needed:

- **Calculators:** [SIP (with step-up)](https://capitalfriends.in/sip-calculator/) · [Lumpsum](https://capitalfriends.in/lumpsum-calculator/) · [SWP](https://capitalfriends.in/swp-calculator/) · [XIRR](https://capitalfriends.in/xirr-calculator/) · [CAGR](https://capitalfriends.in/cagr-calculator/) · [Retirement corpus](https://capitalfriends.in/retirement-corpus-calculator/) · [FIRE](https://capitalfriends.in/fire-calculator/) · [Emergency fund](https://capitalfriends.in/emergency-fund-calculator/) · [Net worth](https://capitalfriends.in/net-worth-calculator/)
- **[Goal planner](https://capitalfriends.in/goal-planner/):** plan any goal year by year.
- **Guides, step by step with real app screens:** [Start here](https://capitalfriends.in/family-net-worth-tracker/) · [Import your CAMS statement](https://capitalfriends.in/cams-cas-import/) · [Mutual fund tracker](https://capitalfriends.in/mutual-fund-portfolio-tracker/) · [Fund insights and overlap](https://capitalfriends.in/mutual-fund-overlap/) · [Performance vs index](https://capitalfriends.in/mutual-fund-nav/) · [Goals and glide path](https://capitalfriends.in/goal-based-investing/) · [Need money](https://capitalfriends.in/which-investment-to-sell-first/) · [Retirement buckets](https://capitalfriends.in/retirement-bucket-strategy/) · [Insurance and emergency note](https://capitalfriends.in/insurance-tracker/) · [Income and expenses](https://capitalfriends.in/family-income-expense-tracker/)
- **For spreadsheet users:** [Mutual fund tracker in Google Sheets](https://capitalfriends.in/mutual-fund-tracker-google-sheet/) · [Net worth tracker spreadsheet](https://capitalfriends.in/net-worth-tracker-spreadsheet/) · [Free portfolio trackers in India, compared](https://capitalfriends.in/best-free-portfolio-tracker-india/)

## FAQ

**Is it really free?** Yes. No ads and no paid tier; you can support it with a voluntary donation.

**Can the developer see my data?** No. The data is in a Google Sheet in your Drive, and the app reads and writes it as you. There is no server database.

**Does it need my bank or broker password?** No. It never asks for passwords and does not link accounts.

**Can I export my data?** It is already a Google Sheet in your Drive; download it as Excel any time.

**Does it work on a phone?** Yes, in the phone's browser.

---

## How it works

```
┌──────────────────────────┐        OAuth 2.0 access token          ┌──────────────────────────────┐
│  react-app               │ ─────────────────────────────────────▶ │  gas-webapp                  │
│  React 19 + Vite         │   Apps Script Execution API            │  Google Apps Script          │
│  hosted on GitHub Pages  │ ◀───────────────────────────────────── │  runs AS THE SIGNED-IN USER  │
│  capitalfriends.in       │            JSON responses              │  (Execution API)             │
└──────────────────────────┘                                        └──────────────┬───────────────┘
                                                                                   │ SpreadsheetApp / DriveApp
                                                                                   ▼
                                                                    ┌──────────────────────────────┐
                                                                    │  Your Google Sheet           │
                                                                    │  (in YOUR Drive)             │
                                                                    │  members, portfolios, MF &   │
                                                                    │  stock txns, insurance,      │
                                                                    │  loans, goals, reminders,    │
                                                                    │  settings + a snapshot of    │
                                                                    │  MF_Data / MF_ATH / Stocks   │
                                                                    └──────────────▲───────────────┘
                                                                                   │ daily snapshot / refresh (read-only)
                                                                    ┌──────────────┴───────────────┐
                                                                    │  master-mf-db                │
                                                                    │  Developer-owned Google Sheet│
                                                                    │  + Apps Script               │
                                                                    │  ~8,500 MF NAVs (mfapi.in),  │
                                                                    │  ATH tracking, ~5,300 NSE    │
                                                                    │  stocks, market data         │
                                                                    │  shared "anyone can view"    │
                                                                    └──────────────────────────────┘
```

Three moving parts, one repository:

1. **react-app** is what you see in the browser. It never talks to a database of ours — it calls Apps Script functions with your Google OAuth token.
2. **gas-webapp** is a Google Apps Script project deployed as an *API executable*. Because it is called through the Execution API, every function runs under the caller's own Google account, reading and writing the caller's own spreadsheet.
3. **master-mf-db** is a second Apps Script project bound to a spreadsheet the developer owns. It collects *public* market data (NAVs, all-time highs, stock lists, prices) once, so that thousands of users don't each hammer the same public APIs. User sheets take a read-only snapshot from it.

---

## Repository layout

```
capital-friends/
├── react-app/       Frontend (React 19, Vite, Tailwind) → capitalfriends.in
├── gas-webapp/      Per-user API (Google Apps Script) — all user data operations
├── master-mf-db/    Shared market-data DB (Google Apps Script) — NAVs, ATH, stocks, signals
├── script-app/      The same app on a Google link: it works without the website and its domain
├── deploy.sh        Build react-app and publish it to the gh-pages branch
├── deploy-all.sh    Push and deploy both Apps Script projects (clasp) and/or the React app
├── deploy-script.sh Build and deploy script-app (deploy-all.sh runs it too)
└── CNAME            Custom domain for GitHub Pages
```

### react-app — the frontend

| | |
|---|---|
| Stack | React 19, React Router 7, Vite 7, Tailwind CSS 4, Recharts (charts), AG Grid (tables), Fuse.js (fuzzy fund/stock search), jsPDF + html2canvas (PDF export), lucide-react (icons) |
| Hosting | Static build on GitHub Pages (`gh-pages` branch) behind the `capitalfriends.in` custom domain |
| Auth | Google Identity Services → OAuth 2.0 access token, stored in `localStorage` and refreshed silently |
| API layer | `src/services/api.js` — one `callAPI('domain:action', payload)` helper that invokes `gas-webapp` through the Apps Script Execution API |
| State | `src/context/DataContext.jsx` loads everything once (`data:load-all`) and keeps it in memory; pages read from context and call the API for writes |

Main routes:

| Route | Page |
|---|---|
| `/dashboard` | Family-wide net worth, allocation and per-member breakdown |
| `/family` | Family members and sharing / invitations |
| `/accounts/bank`, `/accounts/investment` | Bank, demat, broker and MF-platform accounts |
| `/investments/mutual-funds` | Portfolios, transactions (invest / redeem / switch), allocations, rebalancing plans |
| `/investments/funds` | "All Funds" view across portfolios and members with how far each fund is below its own high, XIRR and CAGR |
| `/investments/stocks` | Stock portfolios, buy/sell, holdings, live prices |
| `/investments/other` | FDs, gold, real estate, PPF/EPF/NPS, crypto |
| `/insurance` | Policies per member |
| `/liabilities` | Loans and credit cards |
| `/goals` | Goals, portfolio-to-goal mapping, glide path, retirement buckets |
| `/reports` | Scheduled and on-demand e-mail reports |
| `/reminders` | Date-driven reminders |
| `/health-check` | Financial health questionnaire |
| `/settings` | Email schedule, master-data refresh, preferences |

### gas-webapp — the per-user API

A standalone Google Apps Script project deployed as an API executable. `Code.js` is the router: it receives `domain:action` calls from the frontend and dispatches to the module for that domain. Every module reads and writes **the calling user's** spreadsheet.

| File | Role |
|---|---|
| `Code.js` | Entry point and action router for the Execution API |
| `WebApp.js`, `WebAppAdapters.js` | Request/response plumbing and adapters between sheet rows and JSON |
| `UserRegistry.js` | User registry and family sharing, stored in Script Properties (`user:{email}` → spreadsheet id, role, invitedBy…) — no shared sheet, invisible to users |
| `Setup.js` | One-click setup: creates the user's spreadsheet and all required sheets on first sign-in |
| `FamilyMembers.js`, `BankAccounts.js`, `InvestmentAccounts.js` | CRUD for members and accounts |
| `Portfolios.js`, `MutualFunds.js` | MF portfolios; add-existing, SIP/lumpsum invest, redeem, switch; holdings and P&L |
| `AssetAllocation.js` | Fund-level asset-allocation and market-cap classification, target allocations, rebalancing |
| `Stocks.js` | Stock portfolios, transactions, holdings and price lookups |
| `OtherInvestments.js`, `Insurance.js`, `Liabilities.js` | Dynamic-field modules for other assets, policies and loans |
| `Goals.js` | Goal planning, portfolio mapping, glide path, bucket plans and switch recording |
| `DashboardData.js` | Aggregates the family-wide and per-member dashboard numbers |
| `EmailReports.js`, `EmailTemplate.js` | Scheduled and on-demand dashboard e-mails (HTML / PDF) |
| `GoalsEngine.js` | Generated (do not edit): `npm run build:gas` in `react-app` bundles the app's own goals code (`src/server/goalsForEmail.js`), so the family e-mail works out the goal split, statuses and the amounts to add exactly as the Goals page does, even when nobody has opened the app. `./deploy-all.sh webapp` rebuilds it before each push |
| `Reminders.js`, `ReminderNotifications.js` | Reminder CRUD and the daily notification trigger |
| `MFIntegration.js`, `MasterDataSync.js`, `FundCache.js` | Copy a snapshot of NAV / ATH / stock reference data from `master-mf-db` into the user sheet, refresh it when older than 24 h, and cache fund lists for fast search |
| `Triggers.js` | Time-driven triggers (daily sync, scheduled e-mails, reminder checks) |
| `DEPLOYMENT_GUIDE.md` | Step-by-step GCP / OAuth / Apps Script setup for self-hosting |

### master-mf-db — the shared market-data database

A second Apps Script project bound to a developer-owned Google Sheet that is shared as *anyone with the link can view*. It holds only public market data — never user data.

| File | Role |
|---|---|
| `Code.js` | Builds the `MF_Data` sheet: ~8,500 mutual-fund schemes with names, categories and daily NAVs from [mfapi.in](https://www.mfapi.in/); daily refresh trigger |
| `ATH.js` | Tracks each fund's all-time-high NAV in `MF_ATH`; pulls history for new funds, and every day raises the ATH when NAV makes a new high. This powers the below-high markers in the app |
| `MasterDB_StockImport.js` | Imports the NSE stock master list (~5,300 scrips) into `Stock_Data` |
| `MarketData.js` | Prices, RSI, DMA and returns via `GOOGLEFINANCE` formulas in a hidden helper sheet, processed in chunks to stay within Apps Script limits |
| `AdminWebApp.js` | A small admin endpoint (shared-secret POST) so `gas-webapp` can ask the master DB to refresh on demand |
| `ScreenerConfig.js`, `ScreenerFetch.js`, `ScreenerSheets.js`, `ScreenerTriggers.js`, `TrendlyneData.js`, `BSEParser.js` | **Experimental, admin-side** stock screener: fundamentals from Screener.in / Trendlyne, daily / weekly / quarterly checks, corporate-announcement scanning on BSE, and signal generation into a watchlist sheet. Not yet surfaced in the React app |

### Open data — India mutual fund holdings

What each mutual fund holds is gathered in a separate, public repository: **[capital-friends-india-mf-data](https://github.com/jagadeeshkmanne/capital-friends-india-mf-data)**. Every month it reads each fund house's own portfolio disclosure and publishes, for every scheme, its full holdings, its split across equity, debt, gold and company sizes, and for a fund of funds the look-through split of the funds inside it.

| | |
|---|---|
| Try it | [API explorer (Swagger)](https://jagadeeshkmanne.github.io/capital-friends-india-mf-data/api/) · [fund lookup](https://jagadeeshkmanne.github.io/capital-friends-india-mf-data/) · [OpenAPI file](https://jagadeeshkmanne.github.io/capital-friends-india-mf-data/openapi.json) |
| Use it | Plain JSON and CSV files on GitHub Pages: no key, no sign-up, readable from any site |
| Licence | Data CC BY 4.0 (credit Capital Friends), code MIT |
| Keep it going | No server and no database: anyone can fork it and run the monthly update |

---

## Data flow, step by step

1. **Sign in.** The landing page uses Google Identity Services to obtain an OAuth access token with the Drive/Sheets scopes. No registration form, no bank linking.
2. **First-time setup.** `data:init` runs `Setup.js` *as you*: it creates a spreadsheet in your Drive with all the required tabs, records `user:{your-email} → spreadsheetId` in the app's Script Properties, and copies a snapshot of `MF_Data`, `MF_ATH` and `Stock_Data` from the master DB.
3. **Every app load.** `data:load-all` reads all tabs in one call and hydrates the React context. `data:check-freshness` compares the snapshot timestamp with the master DB; if it is older than 24 hours the reference data is refreshed automatically (you can also refresh manually from Settings).
4. **Every action** — adding a SIP, recording a redemption, editing a policy — is one `domain:action` call that writes a row (or updates one) in your sheet and returns the updated data.
5. **Family sharing.** `auth:invite` lets you add a family member's Google account; they sign in with their own account and see the shared family view through the registry.
6. **In the background.** Time-driven triggers in `gas-webapp` sync master data daily, send scheduled dashboard e-mails and check reminders. Triggers in `master-mf-db` refresh NAVs, ATHs and market data every day.

---

## Privacy model

- Your financial data lives in **one Google Spreadsheet in your own Drive**. You can open it, edit it, export it or delete it at any time — the app is just a nicer front end for it.
- API calls run through the Apps Script **Execution API as the signed-in user**, so `SpreadsheetApp` / `DriveApp` operate on *your* account. The developer cannot open your sheet.
- The only thing stored on the app side is the registry entry mapping your e-mail to your spreadsheet id (plus family-sharing links), kept in Script Properties.
- The master database contains public market data only.
- No analytics, no ads, no third-party servers.

---

## Running it yourself

You need a Google account, Node.js and [clasp](https://github.com/google/clasp) (`npm i -g @google/clasp`).

**1. Google Cloud project** — create one, enable the Sheets and Drive APIs, configure the OAuth consent screen and create a Web OAuth client. `gas-webapp/DEPLOYMENT_GUIDE.md` walks through every click.

**2. Master database**

```bash
cd master-mf-db
clasp login && clasp create --type sheets --title "Capital Friends Master DB"
clasp push
# In the Apps Script editor: run setupMasterMFDatabase() once, install the daily triggers,
# then share the sheet as "Anyone with the link – Viewer" and note its spreadsheet id.
```

**3. Per-user API**

```bash
cd gas-webapp
clasp create --type standalone --title "Capital Friends WebApp"
(cd ../react-app && npm install && npm run build:gas)   # GoalsEngine.js: the app's goals code, for the e-mail
clasp push
# Set Script Properties: MASTER_DB_ADMIN_URL, MASTER_DB_ADMIN_SECRET (and the master sheet id).
# Deploy → New deployment → API executable. Note the Script ID (dev) and Deployment ID (prod).
```

**4. Frontend**

```bash
cd react-app
cp .env.example .env          # then fill in:
# VITE_GOOGLE_CLIENT_ID=<your OAuth client id>
# VITE_GAS_SCRIPT_ID=<gas-webapp script id>          (dev mode)
# VITE_GAS_DEPLOYMENT_ID=<gas-webapp deployment id>  (production)
npm install
npm run dev
```

---

## Deployment

The scripts at the repository root do everything. Deployment IDs are pinned, so each deploy updates the existing deployment in place.

| Command | What it does |
|---|---|
| `./deploy-all.sh master` | `clasp push` + deploy `master-mf-db` |
| `./deploy-all.sh webapp` | `npm run build:gas` (the app's goals code for the e-mail), then `clasp push` + deploy `gas-webapp` |
| `./deploy-all.sh gas` | Both Apps Script projects |
| `./deploy-all.sh react` (or `./deploy.sh`) | `vite build`, then copy `dist/` (plus `CNAME`) onto the `gh-pages` branch and push |
| `./deploy-all.sh webapp react` | Several at once, the server first |
| `./deploy-all.sh script` (or `./deploy-script.sh`) | Only the app on the Google link, see `script-app/README.md` |
| `./deploy-all.sh` | Everything |

Every deploy of the app or the server also updates the Google link at the end.

Every deploy of the app also copies the whole site to the [second address](#two-addresses-one-app) (the public repo `jagadeeshkmanne.github.io`). Nothing is edited there: it is the same build, replaced each time. Only two files are its own, and they are kept here in `github-copy/`: the README of that repo, and `/app`, the page its sign-in button opens. That page shows the app of the Google link inside it.

Backend changes never require a React redeploy — the frontend calls the pinned deployment live. Redeploy `react-app` only when its source or `.env` changes.

---

## Known limitations

- **Apps Script quotas.** Long jobs (market-data updates, screener checks) are chunked and auto-continued to stay inside the 6-minute execution limit, but very large portfolios will feel it.
- **India-first.** Fund data comes from AMFI via mfapi.in and stock data from NSE; amounts are in ₹.
- The stock screener in `master-mf-db` is experimental and admin-only for now.

---

## License

Capital Friends is free software, licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0). You can use, study, change and share it. If you run a changed version for other people, for example as a website, you must publish your changed source code under the same licence.

Copyright © 2025–2026 Jagadeesh Manne

---

## Support the project

Capital Friends is free and has no ads. If it saves you time, you can buy the developer a coffee from the **Donate** page at [capitalfriends.in/donate](https://capitalfriends.in/donate). Bug reports and pull requests are welcome — please open an issue first for anything larger than a small fix.

---

## Author

**Jagadeesh Manne** — [LinkedIn](https://www.linkedin.com/in/jagadeesh-manne/) · jagadeesh.k.manne@gmail.com

Built as a side project by an investor who wanted his own family to know where everything is.
