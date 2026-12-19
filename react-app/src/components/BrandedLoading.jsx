import { useState, useEffect } from 'react'

// The first screen while the app connects to Google and loads the family's sheet: our logo in the middle, breathing
// softly in its glow, with a ring turning around it (while setting up a new sheet, the ring fills as the steps go by),
// and short messages that change as it works. No libraries, works in light and dark, still for people who turn off motion.

const LOGO_ICON = `${import.meta.env.BASE_URL}logo-mark.png`   // 74 KB; the C and F are white, so it sits on the dark page

const SETUP_STEPS = [
  { text: 'Signing you in…',                              pct: 5 },
  { text: 'Creating your spreadsheet in Google Drive…',   pct: 18 },
  { text: 'Setting up investment tracking sheets…',       pct: 35 },
  { text: 'Configuring goals & family profiles…',         pct: 50 },
  { text: 'Setting up insurance & liabilities…',          pct: 65 },
  { text: 'Importing your portfolio data…',               pct: 80 },
  { text: 'Almost ready — finalizing setup…',             pct: 92 },
  { text: 'Hang tight, this only happens once!',          pct: 97 },
]
const SETUP_DELAYS = [0, 5000, 13000, 21000, 29000, 37000, 45000, 53000]
const MSG = {
  auth: ['Connecting to your Google account…', 'Checking it is you…', 'Almost in…'],
  out: ['Signing you out…'],
  load: ['Opening your private sheet in Google Drive…', 'Loading your family’s investments…', 'Checking today’s fund prices…', 'Working out your goals…'],
}
const TIPS = ['Your data stays in your own Google Drive.', 'Free and open source, made for Indian families.', 'One place for funds, stocks, goals and insurance.']

const CSS = `
.cfl{min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#080d1a;color:#94a3b8}
[data-theme="light"] .cfl{background:#f6f7fb;color:#475569}
.cfl-in{display:flex;flex-direction:column;align-items:center;gap:18px;padding:0 24px;text-align:center;max-width:340px;width:100%}
.cfl-mark{position:relative;width:168px;height:168px;display:grid;place-items:center}
.cfl-mark>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.cfl-glow{position:absolute;inset:22px;border-radius:50%;background:radial-gradient(circle,rgba(16,185,129,.26),rgba(124,58,237,.10) 55%,transparent 72%);animation:cfl-glow 3s ease-in-out infinite}
.cfl-logo{position:relative;width:96px;height:auto;animation:cfl-breathe 3s ease-in-out infinite;filter:drop-shadow(0 6px 18px rgba(0,0,0,.35))}
.cfl-arc{transform-origin:84px 84px;animation:cfl-spin 1.6s linear infinite}
.cfl-fillarc{transform:rotate(-90deg);transform-origin:84px 84px;transition:stroke-dashoffset 1.2s ease}
.cfl-pct{position:absolute;bottom:-4px;left:50%;transform:translateX(-50%);font-size:12px;font-weight:700;color:#5fe0bd;font-variant-numeric:tabular-nums}
.cfl-msg{font-size:14px;line-height:1.5;margin:0;min-height:21px;animation:cfl-fade .45s ease}
.cfl-tip{font-size:12px;line-height:1.5;margin:6px 0 0;opacity:.7}
.cfl-name{font-size:21px;margin:0;letter-spacing:.01em}
.cfl-name b{color:#fff;font-weight:800}[data-theme="light"] .cfl-name b{color:#0f172a}
.cfl-name em{color:#10b981;font-weight:800;font-style:normal}
@keyframes cfl-spin{to{transform:rotate(360deg)}}
@keyframes cfl-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}
@keyframes cfl-glow{0%,100%{opacity:.65;transform:scale(.94)}50%{opacity:1;transform:scale(1.04)}}
@keyframes cfl-fade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.cfl-glow,.cfl-logo,.cfl-arc,.cfl-msg{animation:none}}
`

const R = 76, CIRC = 2 * Math.PI * R   // the ring around the logo

// The same logo and turning ring, small, for loading inside a page, a window or a busy overlay: one loader everywhere.
const MINI_CSS = `
.cfs{position:relative;display:inline-grid;place-items:center;flex:none}
.cfs>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.cfs-glow{position:absolute;inset:13%;border-radius:50%;background:radial-gradient(circle,rgba(16,185,129,.26),rgba(124,58,237,.10) 55%,transparent 72%);animation:cfs-glow 3s ease-in-out infinite}
.cfs-logo{position:relative;width:57%;height:auto;animation:cfs-breathe 3s ease-in-out infinite;filter:drop-shadow(0 4px 10px rgba(0,0,0,.3))}
.cfs-arc{transform-origin:84px 84px;animation:cfs-spin 1.6s linear infinite}
@keyframes cfs-spin{to{transform:rotate(360deg)}}
@keyframes cfs-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}
@keyframes cfs-glow{0%,100%{opacity:.65;transform:scale(.94)}50%{opacity:1;transform:scale(1.04)}}
@media (prefers-reduced-motion: reduce){.cfs-glow,.cfs-logo,.cfs-arc{animation:none}}
`
export function BrandSpinner({ size = 64 }) {
  return (
    <span className="cfs" style={{ width: size, height: size }} aria-hidden="true">
      <style>{MINI_CSS}</style>
      <span className="cfs-glow" />
      <svg viewBox="0 0 168 168">
        <defs><linearGradient id="cfs-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7c3aed" /><stop offset="1" stopColor="#14b8a6" /></linearGradient></defs>
        <circle cx="84" cy="84" r={R} fill="none" stroke="currentColor" strokeOpacity=".14" strokeWidth="6" />
        <circle className="cfs-arc" cx="84" cy="84" r={R} fill="none" stroke="url(#cfs-g)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${CIRC * 0.28} ${CIRC}`} />
      </svg>
      <img className="cfs-logo" src={LOGO_ICON} alt="" />
    </span>
  )
}

export default function BrandedLoading({ phase }) {
  const isSetup = phase === 'data'
  const [step, setStep] = useState(0)
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!isSetup) return undefined
    const timers = SETUP_DELAYS.slice(1).map((delay, k) => setTimeout(() => setStep(k + 1), delay))
    return () => timers.forEach(clearTimeout)
  }, [isSetup])
  useEffect(() => { const t = setInterval(() => setI((v) => v + 1), 2200); return () => clearInterval(t) }, [])
  const list = phase === 'auth' ? MSG.auth : phase === 'out' ? MSG.out : MSG.load
  const msg = isSetup ? SETUP_STEPS[step].text : list[Math.min(i, list.length - 1)]
  const tip = TIPS[Math.floor(i / 2) % TIPS.length]
  const pct = isSetup ? SETUP_STEPS[step].pct : null

  return (
    <div className="cfl" role="status" aria-live="polite">
      <style>{CSS}</style>
      <div className="cfl-in">
        <div className="cfl-mark" aria-hidden="true">
          <span className="cfl-glow" />
          <svg viewBox="0 0 168 168">
            <defs><linearGradient id="cfl-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7c3aed" /><stop offset="1" stopColor="#14b8a6" /></linearGradient></defs>
            <circle cx="84" cy="84" r={R} fill="none" stroke="currentColor" strokeOpacity=".14" strokeWidth="4" />
            {isSetup
              ? <circle className="cfl-fillarc" cx="84" cy="84" r={R} fill="none" stroke="url(#cfl-g)" strokeWidth="4" strokeLinecap="round" strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - pct / 100)} />
              : <circle className="cfl-arc" cx="84" cy="84" r={R} fill="none" stroke="url(#cfl-g)" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${CIRC * 0.28} ${CIRC}`} />}
          </svg>
          <img className="cfl-logo" src={LOGO_ICON} alt="" />
          {isSetup && <span className="cfl-pct">{pct}%</span>}
        </div>

        <p className="cfl-name"><b>Capital</b> <em>Friends</em></p>

        <div>
          <p key={msg} className="cfl-msg">{msg}</p>
          <p className="cfl-tip">{isSetup && step >= 1 ? 'Setting up your private Google Sheet. This only happens once.' : tip}</p>
        </div>
      </div>
    </div>
  )
}
