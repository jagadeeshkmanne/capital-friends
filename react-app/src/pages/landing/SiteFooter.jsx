// The home page footer: the brand with one line on what the app is, then Get started, Calculators and Plan & learn,
// and a bottom line (made by, privacy, terms). Same columns as the guide and calculator pages' footer (seo/gen.py).
const LOGO = `${import.meta.env.BASE_URL}logo-new.png`
const YOUTUBE = 'https://www.youtube.com/@capitalfriendsin'
const INSTAGRAM = 'https://www.instagram.com/capitalfriends.in/'   // where people message us (replaced Donate, 21 Dec 2026)
const LINKEDIN = 'https://www.linkedin.com/in/jagadeesh-manne/'
const GITHUB = 'https://github.com/jagadeeshkmanne/capital-friends'

const COLS = [
  ['Get started', [['/family-net-worth-tracker/', 'Family net worth tracker'], ['/cams-cas-import/', 'CAMS CAS import'], ['/mutual-fund-portfolio-tracker/', 'Mutual fund tracker'],
    ['/mutual-fund-overlap/', 'Fund insights and overlap'], ['/goal-based-investing/', 'Goals and glide path'], ['/which-investment-to-sell-first/', 'Need money'],
    ['/mutual-fund-nav/', 'Performance vs index']], ['/guides/', 'All guides']],
  ['Calculators', [['/sip-calculator/', 'SIP calculator'], ['/lumpsum-calculator/', 'Lumpsum calculator'], ['/swp-calculator/', 'SWP calculator'],
    ['/retirement-corpus-calculator/', 'Retirement corpus'], ['/fire-calculator/', 'FIRE calculator'], ['/xirr-calculator/', 'XIRR calculator']], ['/tools/', 'All calculators']],
  ['Plan and learn', [['/goal-planner/', 'Goal planner (free)'], ['/retirement-bucket-strategy/', 'Retirement bucket strategy'], ['/portfolio-rebalancing/', 'Portfolio rebalancing'],
    ['/best-free-portfolio-tracker-india/', 'Free portfolio trackers compared']]],
  ['About', [['/about-me/', 'About me'], ['/privacy/', 'Privacy policy'], ['/terms/', 'Terms'], ['/llms.txt', 'For AI assistants']]],
]

const ICONS = {
  YouTube: <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.2 3.6-6.2 3.6z" /></svg>,
  Instagram: <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.6" cy="6.4" r="0.6" fill="currentColor" /></svg>,
  LinkedIn: <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM9.5 9h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.6c0-1.34-.02-3.06-1.86-3.06-1.87 0-2.15 1.46-2.15 2.96V21h-4z" /></svg>,
  GitHub: <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.58 9.58 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z" /></svg>,
}

const CSS = `
.sf{background:#080d1a;color:#64748b;font-size:13px;text-align:left}
.sf-cta{padding:0 24px;background:linear-gradient(180deg,#f8fafc 0,#f8fafc 50%,#080d1a 50%)}
.sf-ctain{max-width:1180px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:16px 24px;flex-wrap:wrap;padding:26px 30px;border-radius:22px;
  background:radial-gradient(120% 140% at 0% 0%,#134e4a 0,#0f172a 55%,#1e1b4b 100%);box-shadow:0 24px 50px -30px rgba(2,6,23,.8),inset 0 0 0 1px rgba(255,255,255,.08)}
.sf-ctain b{display:block;font-family:Inter,system-ui,sans-serif;font-size:clamp(19px,2vw,24px);font-weight:800;letter-spacing:-.02em;color:#fff}
.sf-ctain span{display:block;margin-top:4px;font-size:14px;color:#a7f3d0}
.sf-btn{display:inline-flex;align-items:center;gap:10px;height:48px;padding:0 8px 0 6px;border:0;border-radius:999px;background:#fff;color:#0b1120;font-family:Inter,system-ui,sans-serif;font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 10px 24px -12px rgba(0,0,0,.6);transition:transform .15s}
.sf-btn:hover{transform:translateY(-1px)}.sf-btn:focus-visible{outline:2px solid #34d399;outline-offset:3px}
.sf-btn .sf-g{display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:#f1f5f9}
.sf-btn em{margin-left:2px;padding:4px 9px;border-radius:999px;background:#10b981;color:#fff;font-size:11px;font-style:normal;font-weight:800;letter-spacing:.08em}
.sf-in{max-width:1180px;margin:0 auto;padding:40px 24px 22px;display:grid;grid-template-columns:1.5fr 1fr 1fr 1fr .8fr;gap:28px}
.sf-brand{display:inline-flex;align-items:center;gap:9px;text-decoration:none}.sf-brand img{height:30px;display:block}
.sf-brand span{font-family:Inter,system-ui,sans-serif;font-size:17px;font-weight:700;letter-spacing:-.02em;color:#fff}.sf-brand em{color:#34d399;font-style:normal;font-weight:700}
.sf-fb p{color:#94a3b8;line-height:1.55;margin:10px 0 14px;max-width:34ch}
.sf-soc{display:flex;gap:8px;flex-wrap:wrap}.sf-soc a{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;border:1px solid rgba(148,163,184,.25);color:#cbd5e1;font-size:12.5px;text-decoration:none}
.sf-soc a:hover{border-color:#34d399;color:#fff}
.sf-me{display:inline-flex;align-items:center;gap:10px;margin-top:16px;padding:6px 14px 6px 6px;border-radius:999px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(148,163,184,.18);text-decoration:none}
.sf-me:hover{box-shadow:inset 0 0 0 1px #34d399}
.sf-me img{width:34px;height:34px;border-radius:50%;object-fit:cover}
.sf-me b{display:block;color:#e2e8f0;font-size:13px;font-weight:650}.sf-me small{display:block;color:#94a3b8;font-size:11.5px}
.sf b.h{display:block;color:#94a3b8;font-size:11.5px;letter-spacing:1.1px;text-transform:uppercase;margin-bottom:10px}
.sf-col a{display:block;color:#94a3b8;text-decoration:none;margin:6px 0;line-height:1.35}.sf-col a:hover{color:#fff}.sf-col a.all{color:#34d399;font-weight:600}
.sf-legal{grid-column:1/-1;border-top:1px solid rgba(255,255,255,.06);padding-top:16px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 18px;color:#475569}
.sf-legal i{color:#f43f5e;font-style:normal}.sf-legal a{color:#64748b;text-decoration:none}.sf-legal a:hover{color:#cbd5e1}
.sf-legal .lk{display:flex;flex-wrap:wrap;gap:6px 16px}
.sf-legal small{flex-basis:100%;font-size:11.5px;line-height:1.5}
.sf.m .sf-cta{padding:0 16px}.sf.m .sf-ctain{padding:20px 18px;border-radius:18px}.sf.m .sf-btn{width:100%;justify-content:center}
.sf.m .sf-in{grid-template-columns:1fr 1fr;gap:24px 16px;padding:32px 18px calc(92px + env(safe-area-inset-bottom,0px))}.sf.m .sf-fb{grid-column:1/-1}
`

export default function SiteFooter({ isMobile, signIn, GoogleIcon }) {
  return (
    <footer className={`sf ${isMobile ? 'm' : ''}`}>
      <style>{CSS}</style>
      {signIn && (
        <div className="sf-cta"><div className="sf-ctain">
          <div><b>Your family's money, all in one place</b><span>Free and open source. Your data stays in your own Google Drive.</span></div>
          <button type="button" className="sf-btn" onClick={signIn}><span className="sf-g" aria-hidden="true">{GoogleIcon}</span>Sign in with Google<em>FREE</em></button>
        </div></div>
      )}
      <div className="sf-in">
        <div className="sf-fb">
          <a className="sf-brand" href="/"><img src={LOGO} alt="Capital Friends" /><span>Capital <em>Friends</em></span></a>
          <p>Free, open-source family net worth and portfolio tracker for India. Your data stays in your own Google Drive.</p>
          <div className="sf-soc">
            {[['YouTube', YOUTUBE], ['Instagram', INSTAGRAM], ['LinkedIn', LINKEDIN], ['GitHub', GITHUB]].map(([n, u]) => <a key={n} href={u} target="_blank" rel="noopener noreferrer">{ICONS[n]}{n}</a>)}
          </div>
          <a className="sf-me" href="/about-me/"><img src="/about-me/jagadeesh-manne.jpg" alt="" width="34" height="34" loading="lazy" /><span><b>Made by Jagadeesh Manne</b><small>Lead Software Engineer · About me ›</small></span></a>
        </div>
        {COLS.map(([title, links, all]) => (
          <div className="sf-col" key={title}>
            <b className="h">{title}</b>
            {links.map(([h, t]) => <a key={h} href={h}>{t}</a>)}
            {all && <a className="all" href={all[0]}>{all[1]} →</a>}
          </div>
        ))}
        <div className="sf-legal">
          <span>Built with <i>♥</i> by <a href="/about-me/">Jagadeesh Manne</a> · Free &amp; open source</span>
          <small>Capital Friends is a tracking tool, not a SEBI-registered investment adviser. Calculators and guides are for information only. Mutual fund investments are subject to market risks; read all scheme related documents carefully.</small>
        </div>
      </div>
    </footer>
  )
}
