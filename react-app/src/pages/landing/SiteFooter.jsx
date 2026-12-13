// The home page footer: the brand with one line on what the app is, then Get started, Calculators and Plan & learn,
// and a bottom line (made by, privacy, terms). Same columns as the guide and calculator pages' footer (seo/gen.py).
const LOGO = `${import.meta.env.BASE_URL}logo-new.png`
const YOUTUBE = 'https://www.youtube.com/@capitalfriendsin'
const LINKEDIN = 'https://www.linkedin.com/in/jagadeesh-manne/'
const GITHUB = 'https://github.com/jagadeeshkmanne/capital-friends'

const COLS = [
  ['Get started', [['/family-net-worth-tracker/', 'Family net worth tracker'], ['/cams-cas-import/', 'CAMS CAS import'], ['/mutual-fund-portfolio-tracker/', 'Mutual fund tracker'],
    ['/mutual-fund-overlap/', 'Fund insights and overlap'], ['/goal-based-investing/', 'Goals and glide path'], ['/which-investment-to-sell-first/', 'Need money'],
    ['/mutual-fund-nav/', 'Mutual fund NAV']], ['/guides/', 'All guides']],
  ['Calculators', [['/sip-calculator/', 'SIP calculator'], ['/lumpsum-calculator/', 'Lumpsum calculator'], ['/swp-calculator/', 'SWP calculator'],
    ['/retirement-corpus-calculator/', 'Retirement corpus'], ['/fire-calculator/', 'FIRE calculator'], ['/xirr-calculator/', 'XIRR calculator']], ['/tools/', 'All calculators']],
  ['Plan and learn', [['/goal-planner/', 'Goal planner (free)'], ['/retirement-bucket-strategy/', 'Retirement bucket strategy'], ['/portfolio-rebalancing/', 'Portfolio rebalancing'],
    ['/best-free-portfolio-tracker-india/', 'Free portfolio trackers compared']]],
]

const CSS = `
.sf{background:#080d1a;color:#64748b;font-size:13px;text-align:left}
.sf-in{max-width:1180px;margin:0 auto;padding:40px 24px 22px;display:grid;grid-template-columns:1.5fr 1fr 1fr 1fr;gap:28px}
.sf-brand{display:inline-flex;align-items:center;gap:9px;text-decoration:none}.sf-brand img{height:30px;display:block}
.sf-brand span{font-family:'Poppins',sans-serif;font-size:16px;font-weight:700;color:#fff}.sf-brand em{color:#34d399;font-style:normal;font-weight:800}
.sf-fb p{color:#94a3b8;line-height:1.55;margin:10px 0 14px;max-width:34ch}
.sf-soc{display:flex;gap:8px;flex-wrap:wrap}.sf-soc a{padding:5px 12px;border-radius:999px;border:1px solid rgba(148,163,184,.25);color:#cbd5e1;font-size:12.5px;text-decoration:none}
.sf-soc a:hover{border-color:#34d399;color:#fff}
.sf b{display:block;color:#94a3b8;font-size:11.5px;letter-spacing:1.1px;text-transform:uppercase;margin-bottom:10px}
.sf-col a{display:block;color:#94a3b8;text-decoration:none;margin:6px 0;line-height:1.35}.sf-col a:hover{color:#fff}.sf-col a.all{color:#34d399;font-weight:600}
.sf-legal{grid-column:1/-1;border-top:1px solid rgba(255,255,255,.06);padding-top:16px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 18px;color:#475569}
.sf-legal i{color:#f43f5e;font-style:normal}.sf-legal a{color:#64748b;text-decoration:none;margin-left:14px}.sf-legal a:hover{color:#cbd5e1}
.sf-legal small{flex-basis:100%;font-size:11.5px;line-height:1.5}
.sf.m .sf-in{grid-template-columns:1fr 1fr;gap:24px 16px;padding:32px 18px 20px}.sf.m .sf-fb{grid-column:1/-1}.sf.m .sf-legal a{margin:0 14px 0 0}
`

export default function SiteFooter({ isMobile }) {
  return (
    <footer className={`sf ${isMobile ? 'm' : ''}`}>
      <style>{CSS}</style>
      <div className="sf-in">
        <div className="sf-fb">
          <a className="sf-brand" href="/"><img src={LOGO} alt="Capital Friends" /><span>Capital <em>Friends</em></span></a>
          <p>Free, open-source family net worth and portfolio tracker for India. Your data stays in your own Google Drive.</p>
          <div className="sf-soc">
            <a href={YOUTUBE} target="_blank" rel="noopener noreferrer">YouTube</a>
            <a href={LINKEDIN} target="_blank" rel="noopener noreferrer">LinkedIn</a>
            <a href={GITHUB} target="_blank" rel="noopener noreferrer">GitHub</a>
          </div>
        </div>
        {COLS.map(([title, links, all]) => (
          <div className="sf-col" key={title}>
            <b>{title}</b>
            {links.map(([h, t]) => <a key={h} href={h}>{t}</a>)}
            {all && <a className="all" href={all[0]}>{all[1]} →</a>}
          </div>
        ))}
        <div className="sf-legal">
          <span>Built with <i>♥</i> by Jagadeesh Manne · Free &amp; open source</span>
          <span><a href="/privacy/">Privacy policy</a><a href="/terms/">Terms</a><a href="/donate" rel="nofollow">Support the project</a></span>
          <small>Capital Friends is a tracking tool, not a SEBI-registered investment adviser. Calculators and guides are for information only. Mutual fund investments are subject to market risks; read all scheme related documents carefully.</small>
        </div>
      </div>
    </footer>
  )
}
