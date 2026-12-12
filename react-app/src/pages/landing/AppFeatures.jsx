import { useState } from 'react'
import { MODULES, FEATURE_GUIDE } from './featureList'

// Under the hero: everything the app does, module by module, as cards (the list is in featureList.js). Laptop: the four
// modules side by side (two on a tablet). Phone: one module at a time, picked with tabs, so the page stays short.

export default function AppFeatures({ isMobile, signIn, GoogleIcon }) {
  const [tab, setTab] = useState('track')
  const shown = isMobile ? MODULES.filter((m) => m.k === tab) : MODULES
  return (
    <section id="features" className={`af ${isMobile ? 'm' : ''}`} aria-labelledby="af-h">
      <style>{CSS}</style>
      <div className="af-in">
        <header className="af-h">
          <p className="af-k">Everything in one app</p>
          <h2 id="af-h">Track, plan and protect your family's money</h2>
          <p className="af-s">Free for every family. Your data stays in your own Google Drive.</p>
        </header>
        {isMobile && (
          <div className="af-tabs" role="tablist" aria-label="App modules">
            {MODULES.map((m) => {
              const Icon = m.icon
              return (
                <button key={m.k} type="button" role="tab" aria-selected={tab === m.k} className={tab === m.k ? 'on' : undefined} style={{ '--c': m.c }} onClick={() => setTab(m.k)}>
                  <Icon aria-hidden="true" />{m.short}
                </button>
              )
            })}
          </div>
        )}
        <div className="af-g">
          {shown.map((m) => {
            const Icon = m.icon
            return (
              <article key={m.k} className="af-m" style={{ '--c': m.c }} role={isMobile ? 'tabpanel' : undefined}>
                <header className="af-mh">
                  <span className="af-mi" aria-hidden="true"><Icon /></span>
                  <span><h3>{m.name}</h3><small>{m.tag}</small></span>
                </header>
                <ul className="af-f">
                  {m.items.map(([icon, title, text, badge]) => {
                    const FIcon = icon
                    return (
                      <li key={title}>
                        <a className="af-row" href={FEATURE_GUIDE[title] || '/guides/'} {...(String(FEATURE_GUIDE[title]).startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                          <span className="af-fi" aria-hidden="true"><FIcon /></span>
                          <span><b>{title}{badge && <em className="af-new">{badge}</em>}<i className="af-go" aria-hidden="true">→</i></b><span>{text}</span></span>
                        </a>
                      </li>
                    )
                  })}
                </ul>
              </article>
            )
          })}
        </div>
        <p className="af-more"><a href="/guides/">Every feature, step by step: the guides →</a></p>
        {signIn && (
          <div className="af-cta">
            <button type="button" className="af-btn" onClick={signIn}>
              <span className="af-g" aria-hidden="true">{GoogleIcon}</span>Start with Google<em>FREE</em>
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

const CSS = `
.af{scroll-margin-top:60px;background:#fff;border-top:1px solid #e2e8f0;padding:56px 24px 60px;font-family:Inter,system-ui,sans-serif;color:#0b1120}
.af-in{max-width:1320px;margin:0 auto}
.af-h{max-width:720px;margin:0 auto 30px;text-align:center}
.af-k{margin:0;font-size:13px;font-weight:600;letter-spacing:.02em;color:#047857}
.af-h h2{margin:6px 0 8px;font-size:clamp(24px,2.3vw,34px);font-weight:800;line-height:1.15;letter-spacing:-.025em;color:#0b1120;text-wrap:balance}
.af-s{margin:0;font-size:16px;line-height:1.5;color:#475569}
.af-g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
@media (max-width:1180px){.af-g{grid-template-columns:repeat(2,minmax(0,1fr))}}
.af-m{min-width:0;padding:18px 16px 8px;border:1px solid #e6ebf2;border-radius:20px;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 8%,#fff) 0,#fff 96px);box-shadow:0 24px 44px -36px rgba(15,23,42,.45)}
.af-mh{display:flex;align-items:center;gap:12px;padding:0 4px 12px}
.af-mi{flex:none;display:grid;place-items:center;width:42px;height:42px;border-radius:13px;background:var(--c);color:#fff;box-shadow:0 10px 18px -10px var(--c)}
.af-mi svg{width:21px;height:21px}
.af-mh h3{margin:0;font-size:17px;font-weight:750;letter-spacing:-.01em;color:#0b1120}
.af-mh small{display:block;margin-top:1px;font-size:12.5px;color:#64748b}
.af-f{margin:0;padding:0;list-style:none}
.af-f li{border-top:1px solid #eef2f7}
.af-row{display:grid;grid-template-columns:32px minmax(0,1fr);gap:11px;align-items:start;padding:11px 6px;margin:0 -2px;border-radius:12px;color:inherit;text-decoration:none;transition:background .15s}
.af-row:hover{background:color-mix(in srgb,var(--c) 7%,#fff)}.af-row:focus-visible{outline:2px solid var(--c);outline-offset:1px}
.af-go{margin-left:auto;font-style:normal;color:var(--c);opacity:0;transform:translateX(-4px);transition:.15s}.af-row:hover .af-go,.af-row:focus-visible .af-go{opacity:1;transform:none}
.af.m .af-go{opacity:.7;transform:none}
.af-fi{display:grid;place-items:center;width:32px;height:32px;border-radius:10px;color:var(--c);background:color-mix(in srgb,var(--c) 11%,transparent)}
.af-fi svg{width:16px;height:16px}
.af-f b{display:flex;align-items:center;gap:6px;font-size:14.5px;font-weight:650;color:#0b1120}
.af-more{text-align:center;margin:18px 0 0}.af-more a{color:#047857;font-weight:600;text-decoration:none}.af-more a:hover{text-decoration:underline}
.af-f b + span{display:block;margin-top:2px;font-size:13px;line-height:1.45;color:#64748b}
.af-new{padding:2px 7px;border-radius:999px;background:#e11d48;color:#fff;font-size:10px;font-style:normal;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.af-cta{display:flex;justify-content:center;margin-top:28px}
.af-btn{display:inline-flex;align-items:center;gap:10px;height:48px;padding:0 8px 0 6px;border:0;border-radius:999px;background:#0b1120;color:#fff;font-family:inherit;font-size:15px;font-weight:600;cursor:pointer;box-shadow:0 10px 24px -12px rgba(11,17,32,.6);transition:transform .15s,background .15s}
.af-btn:hover{transform:translateY(-1px);background:#1e293b}
.af-btn:focus-visible{outline:2px solid #10b981;outline-offset:3px}
.af-btn .af-g{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;background:#fff}
.af-btn em{margin-left:2px;padding:4px 9px;border-radius:999px;background:#10b981;color:#fff;font-size:11px;font-style:normal;font-weight:800;letter-spacing:.08em}
.af.m{padding:36px 16px 40px}
.af.m .af-h{margin-bottom:18px}
.af.m .af-s{font-size:14.5px}
.af-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:0 0 14px}
.af-tabs button{min-width:0;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:38px;padding:0 6px;border:1px solid #e2e8f0;border-radius:999px;background:#fff;color:#475569;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer}
.af-tabs button svg{width:15px;height:15px;color:var(--c)}
.af-tabs button.on{border-color:var(--c);background:var(--c);color:#fff}
.af-tabs button.on svg{color:#fff}
.af-tabs button:focus-visible{outline:2px solid var(--c);outline-offset:2px}
@media (max-width:440px){.af-tabs button svg{display:none}.af-tabs button{font-size:13.5px}}
.af.m .af-g{grid-template-columns:minmax(0,1fr)}
`
