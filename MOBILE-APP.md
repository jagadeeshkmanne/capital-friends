# Capital Friends phone app (branch `mobile-app`)

Work folder: `~/Desktop/capital-friends-mobile` (git worktree). This branch never deploys live:
`deploy.sh` and `deploy-all.sh` stop unless the branch is `main`.

## Decisions (Nov 2026)
- One React code base. Phones (< 1024 px) use the Ionic shell in `src/phone/` and the `*Phone.jsx` pages.
- Bottom tabs are the web sidebar, built from the same list (`NAV_GROUPS` in `SideNav.jsx`), so names, pages and order
  always match: Dashboard · Family (Family & accounts) · Investments · Planning · More. A group's pages are the top
  tabs: Family Members / Bank Accounts / Investment Accounts / Insurance / Liabilities; Mutual Funds / Stocks / Other
  Investments; Goals / Reminders / Health Check. More holds the rest (Reports, Import, All Funds, Settings, About, Help).
- Store apps: Capacitor shell for Android (Play Store) and iOS (App Store), with native Google sign-in.
- Nothing the web app does may be missing on the phone.

## Phases
1. Navigation shell: done. Tabs = web sidebar, top tabs (pills), each tab remembers its top tab, tapping the open tab goes to its top.
2. Page parity: compare every web page with its phone page and add anything missing (list below).
3. Capacitor shell: `@capacitor/core`, `cli`, `android`, `ios`, plus `app`, `status-bar`, `splash-screen`, `haptics`,
   `keyboard`, `browser`, `filesystem`, `share`. App id `in.capitalfriends.app`, `webDir: dist`. Android back button =
   go back, leave the app from Home. Outside links open in the system browser. Downloads use Filesystem + Share.
   Safe areas for notches. App icon and splash from the logo.
4. Google sign-in in the app: the web sign-in (Google's browser token popup) is blocked inside app WebViews. On
   native, get the token with a sign-in plugin and the same scopes. You create an Android client (package name +
   SHA-1) and an iOS client in Google Cloud.
5. Stores: Play Console closed test (12 testers for 14 days), then production. Apple Developer Program ($99/year),
   TestFlight, then review.

## Page parity checklist (web page → phone page)
Pass 1 done (Nov 2026): every page was compared with its web page and anything missing was added.
- [x] Home (Dashboard): net worth with returns / invested / EMI, "fastest way to start" card for a new app, signals,
      action required, where the money is, goals, gainers / losers, portfolio performance, below / near their high, coming up.
- [x] Mutual funds: same tabs as web (Portfolios / All Funds / Fund breakdown; under the summary Portfolios /
      Portfolio breakdown / Investment journey; a portfolio: Holdings / Transactions / Fund Breakdown / Portfolio
      breakdown / Investment journey). Buy-dip and rebalance alerts as lines at the top. All Funds › Transactions.
- [x] Stocks: portfolio picker (All Portfolios or one) like the web dropdown, Holdings (n) | Transactions (n), Platform /
      Client ID, Buy / Sell / Import / New portfolio / Edit / Delete all stocks, net amount, brokerage, P&L, notes.
- [x] Other investments: Current value / Invested / Returns / Linked loans / Holdings, live gold and silver rates,
      invested on every row, each linked loan, "Mark as received" for EPF / PPF / NPS.
- [x] Goals: same data as the web page (summary, to do this month, goal cards, buckets, Money for goals, closed goals),
      plus goals on track, equity / debt against plan and the EPF / PPF / NPS note. Look at it on a phone with real goals.
- [x] Family members (mobile, PAN, Aadhaar, extra fields)  - [x] Bank accounts (account no., branch)  - [x] Investment
      accounts (client ID, linked bank)  - [x] Insurance (total cover, premium, policy no.)  - [x] Liabilities (interest,
      avg. interest, active loans, notes, linked asset)
- [x] Reminders (due date, status, priority, description)  - [x] Health check  - [x] Reports  - [x] Import statement
- [x] Settings: same sections and words as the web (Account, Preferences, Data & Sync, Email Reports, Send report to,
      Alerts & Reminders), Check again, email schedule notice.
- [x] About / Privacy / Terms / Donate  - [x] Admin pages (Fund rule, Stock rule, Found us, Feedback)
- Checked in the test harness: all 28 routes load on a Pixel 5 with no errors and no sideways scroll.

## Try it on the Mac
`cd ~/Desktop/capital-friends-mobile/react-app && npm run dev`, then Chrome DevTools device mode (Pixel or iPhone).
