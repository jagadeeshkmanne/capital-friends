import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// The first step of the home page's story, in place of the demo video: real phone screens from the app, filled with a
// made-up sample family (never a real family's data). Each screen tells the hero which red words to show in its
// headline ("Your family's money, in one number"), the same way the other steps do, and is explained by the question a
// family already has and how the app answers it.
// Laptop: the phones fill the step's scene, a cover-flow with the one being explained whole and in front, the others
// smaller and turned away, ‹ › at the sides. The headline's red words say what each screen is.
// Phone: the question and answer above, then the middle phone about two-thirds of the screen wide and whole, the next
// ones peeking in at the edges. The page grows to fit it (the hero lets the sign-in button ride along at the bottom of
// the window), and "See it full size" sits under the phone instead of over the screen.
// It moves on by itself and loops; it waits while the mouse is over it or a finger has just touched it. People can also
// click a phone, swipe or use the arrows. "See it full size" (or a click on the middle phone) opens the screen as tall
// as the window; on a phone, as wide as the screen (the same size as in the app), scrolling down.
// Images: public/landing/app/*.webp (390 x 844 app screens, saved at 540 x 1169).

const SRC = (k) => `/landing/app/${k}.webp`
// [image, feature, the family's question, how the app answers it (2 lines at most on a small phone), the headline's red words]
export const SCREENS = [
  ['home', 'Family net worth', 'How much is our family worth today?', 'Every member and every asset added up, with loans taken off.', 'in one number'],
  ['safety', 'Safety plan', 'If something happens to you, will your family know what to do?', 'Steps for a hospital stay or lost income, who to call, and every paper in your Drive.', 'ready for a hard day'],
  ['cas-import', 'CAS import', 'Tired of typing every SIP?', 'Upload your CAMS statement: every SIP, switch and sale comes in, in a minute.', 'imported from CAMS'],
  ['insights', 'Insights', "What's really inside your funds?", 'Your real equity, debt, gold and cash split, looking inside fund of funds too.', 'down to every stock'],
  ['performance', 'Performance', 'Are your funds beating the index?', 'Your own NAV against Nifty 50, Nifty 500, Midcap 150 and Smallcap 250.', 'against the index'],
  ['rebalance', 'Rebalance', 'Have your funds drifted from your plan?', 'See which funds drifted and fix it: change SIPs, add a lump sum, or sell and buy.', 'back on target'],
  ['goal-money', 'Money for goals', 'Which money is for our goals?', 'Tick the funds, stocks, FDs and cash that count. EPF, PPF and NPS stay for retirement.', 'set aside for goals'],
  ['goals', 'Goals', 'Will we reach every goal?', 'Each goal shows On track or how much it is short. One amount, once or a month, covers them all.', 'on track for every goal'],
  ['year-by-year', 'Year by year', 'When should I move to safer funds?', "Each goal's equity and debt split, year by year, safer as its date comes near.", 'safer every year'],
  ['buckets', 'Retirement buckets', 'Will our retirement money last?', 'The next 2 years of spending kept safe, refilled from growth based on the market.', 'ready for retirement'],
]
const N = SCREENS.length
const EVERY = 4500                  // ms between moves (laptop)
const EVERY_M = 6500                // phone: a whole screen to read
const FRAME = (w) => (w - 12) * (1169 / 540) + 12   // a phone's height for its width (the screen plus a 6px frame)
const SIDE_L = [1, 0.8, 0.64, 0.52]   // laptop: each step away from the middle, as a share of the middle phone
const SIDE_M = [1, 0.86, 0.74, 0.64]  // phone
const nowMs = () => Date.now()      // read only in handlers and timers, never while drawing
const near = (i, cur) => { let d = (((i - cur) % N) + N) % N; if (d > N / 2) d -= N; return d }   // how far from the middle, -3 … 4
const norm = (i) => ((i % N) + N) % N

export default function SeeTheApp({ isMobile, onHold, onScreen }) {
  const stage = useRef(null)
  const over = useRef(false), until = useRef(0), timer = useRef(null), swipe = useRef(null)
  const [pos, setPos] = useState({ cur: 0, prev: 0 })
  const cur = pos.cur
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [full, setFull] = useState(false)   // the middle phone opened full size
  const [, name, question, answer, ph] = SCREENS[cur]
  useEffect(() => { onScreen?.(ph) }, [onScreen, ph])

  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return undefined
    const fit = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    fit()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])

  // the widest whole phone the slide has room for
  const fitW = box.h ? Math.floor((box.h - 10) * (540 / 1169) + 5) : 0
  const want = Math.min(Math.round(box.w * 0.64), 290)       // on a phone: about two-thirds of the screen, always whole
  const w0 = isMobile ? (box.w ? want : 0) : !fitW ? 0 : Math.max(120, fitW)
  const SIDE = isMobile ? SIDE_M : SIDE_L
  const wOf = (a) => w0 * SIDE[Math.min(a, 3)]
  // where each step's phone sits, from the middle. Laptop: just behind the one nearer the middle, spread out to fill
  // the scene's width, clear of the arrows. Phone: side by side with a small gap, so the next ones peek in at the edges.
  const xs = [0]
  for (let k = 1; k <= 3; k++) xs[k] = xs[k - 1] + wOf(k - 1) / 2 + wOf(k) / 2 + (isMobile ? 14 : -wOf(k) * 0.2)
  const edge = isMobile ? 8 : 56
  let side = isMobile ? 1 : 3
  while (side > 1 && xs[side] + wOf(side) / 2 > box.w / 2 - edge) side--
  const spread = isMobile || !xs[side] ? 1 : Math.min(1.45, Math.max(1, (box.w / 2 - edge - 4 - wOf(side) / 2) / xs[side]))
  const xAt = (o) => { const a = Math.min(Math.abs(o), 4); const x = a <= 3 ? xs[a] : xs[3] + wOf(3); return Math.sign(o) * x * spread }

  // moves on by itself; waits while the mouse is over it, after a touch, when the tab is hidden, or when motion is off
  const wait = (ms) => {
    until.current = nowMs() + ms
    onHold?.(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => { if (!over.current) onHold?.(false) }, ms)
  }
  useEffect(() => {
    const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (still) return undefined
    const id = setInterval(() => {
      if (over.current || nowMs() < until.current || document.hidden) return
      setPos((p) => ({ cur: norm(p.cur + 1), prev: p.cur }))
    }, isMobile ? EVERY_M : EVERY)
    return () => clearInterval(id)
  }, [isMobile])
  useEffect(() => () => { clearTimeout(timer.current); onHold?.(false) }, [onHold])

  const go = (i, ms = 7000) => { wait(ms); setPos((p) => ({ cur: norm(i), prev: p.cur })) }
  const open = () => { over.current = true; onHold?.(true); setFull(true) }
  const close = () => { setFull(false); over.current = false; wait(5000) }
  const enter = () => { over.current = true; onHold?.(true) }
  const leave = () => { if (full) return; over.current = false; if (nowMs() >= until.current) onHold?.(false) }
  // a swipe (finger or mouse drag) moves one phone
  const down = (e) => { swipe.current = { x: e.clientX, y: e.clientY } }
  const up = (e) => {
    const s = swipe.current
    swipe.current = null
    if (!s) return
    const dx = e.clientX - s.x
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s.y)) go(cur + (dx < 0 ? 1 : -1))
  }
  const key = (e) => { if (e.key === 'ArrowRight') go(cur + 1); else if (e.key === 'ArrowLeft') go(cur - 1); else if (e.key === 'Enter') open() }

  const pad = (n) => String(n).padStart(2, '0')
  return (
    <div className={`sa ${isMobile ? 'm' : ''}`} aria-roledescription="carousel" aria-label="Screens from the app, with a made-up sample family"
      onMouseEnter={enter} onMouseLeave={leave}>
      <style>{CSS}</style>
      {isMobile && (
        <div className="sa-txt">
          <span className="sa-k">{pad(cur + 1)} / {pad(N)} · {name}</span>
          <p key={cur} className="sa-tt"><b>{question}</b><span>{answer}</span></p>
        </div>
      )}
      <div ref={stage} className="sa-st" tabIndex={0} onKeyDown={key} onPointerDown={down} onPointerUp={up} onPointerCancel={() => { swipe.current = null }}
        onTouchStart={() => wait(9000)} style={isMobile && w0 ? { height: Math.ceil(FRAME(w0)) + 14 } : undefined}>
        <div className="sa-cl">
          {w0 > 0 && SCREENS.map(([k, t, , d], i) => {
            const o = near(i, cur), a = Math.abs(o), show = a <= side
            const wrap = Math.abs(o - near(i, pos.prev)) > N / 2   // from one end to the other: no flight across
            const s = SIDE[Math.min(a, 3)] * (a > 3 ? 0.85 : 1)
            const x = xAt(o), turn = isMobile ? 0 : Math.sign(o) * -Math.min(a, 2) * 10
            return (
              <figure key={k} className={`sa-c ${o === 0 ? 'on' : ''}`} aria-hidden={o !== 0 ? true : undefined}
                style={{ width: w0, height: FRAME(w0), zIndex: 10 - a, opacity: show ? 1 : 0, pointerEvents: show ? 'auto' : 'none', transition: wrap ? (show ? 'opacity .45s ease' : 'none') : undefined,
                  transform: `translate(-50%, -50%) translateX(${x}px) rotateY(${turn}deg) scale(${s})`,
                  '--dim': isMobile ? Math.min(0.45 * a, 0.7) : Math.min(0.16 * a, 0.5) }}
                onClick={() => { if (o) go(i); else open() }}>
                <div className="sa-p">
                  <div className="sa-s">
                    <img src={SRC(k)} alt={o === 0 ? `${t}: ${d}` : ''} width="540" height="1169" draggable="false" decoding="async" loading={a <= 2 ? 'eager' : 'lazy'} />
                  </div>
                  {o === 0 && <button type="button" className="sa-fs" onClick={(e) => { e.stopPropagation(); open() }}>{isMobile ? '⤢ Full size' : '⤢ See it full size'}</button>}
                </div>
              </figure>
            )
          })}
        </div>
        {!isMobile && w0 > 0 && <>
          <button type="button" className="sa-a sa-a-l" aria-label="Previous screen" onClick={() => go(cur - 1)}>‹</button>
          <button type="button" className="sa-a sa-a-r" aria-label="Next screen" onClick={() => go(cur + 1)}>›</button>
        </>}
      </div>
      {full && <FullSize i={cur} onMove={(d) => setPos((p) => ({ cur: norm(p.cur + d), prev: p.cur }))} onClose={close} />}
    </div>
  )
}

/** One screen full size, to read every line. Laptop: as tall as the window, with arrows at its sides. Phone: as wide as
 *  the screen (the size it is in the app), scrolling down, with ‹ › at the bottom. Swipes and the arrow keys move;
 *  Esc, ✕ or a tap outside closes. */
export function FullSize({ i, onMove, onClose }) {
  const [k, title, , desc] = SCREENS[i]
  const root = useRef(null), shut = useRef(null), sw = useRef(null), swiped = useRef(0)
  useEffect(() => {
    const was = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    shut.current?.focus()
    const keys = (e) => { if (e.key === 'Escape') onClose(); else if (e.key === 'ArrowRight') onMove(1); else if (e.key === 'ArrowLeft') onMove(-1) }
    window.addEventListener('keydown', keys)
    return () => { document.body.style.overflow = was; window.removeEventListener('keydown', keys) }
  }, [onClose, onMove])
  useEffect(() => { root.current?.scrollTo?.(0, 0) }, [i])   // the next screen starts at its top
  const move = (d) => (e) => { e.stopPropagation(); onMove(d) }
  return createPortal(
    <div ref={root} className="sa-lb" role="dialog" aria-modal="true" aria-label={`${title}: ${desc}`}
      onClick={() => { if (nowMs() - swiped.current > 400) onClose() }}
      onPointerDown={(e) => { sw.current = [e.clientX, e.clientY] }} onPointerCancel={() => { sw.current = null }}
      onPointerUp={(e) => {
        const s = sw.current
        sw.current = null
        if (!s) return
        const dx = e.clientX - s[0]
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s[1])) { swiped.current = nowMs(); onMove(dx < 0 ? 1 : -1) }
      }}>
      <style>{CSS}</style>
      <div className="sa-lb-top" onClick={(e) => e.stopPropagation()}>
        <span><b>{title}</b><small>{desc}</small></span>
        <button ref={shut} type="button" className="sa-lb-x" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <div className="sa-lb-mid">
        <button type="button" className="sa-lb-a" aria-label="Previous screen" onClick={move(-1)}>‹</button>
        <div className="sa-lb-p" onClick={(e) => e.stopPropagation()}>
          <div className="sa-s">
            <img src={SRC(k)} alt={`${title}: ${desc}`} width="540" height="1169" draggable="false" />
          </div>
        </div>
        <button type="button" className="sa-lb-a" aria-label="Next screen" onClick={move(1)}>›</button>
      </div>
      <div className="sa-lb-n" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="sa-lb-b" aria-label="Previous screen" onClick={move(-1)}>‹</button>
        <span>{i + 1} of {N} · <em>real screens with </em>a made-up sample family</span>
        <button type="button" className="sa-lb-b" aria-label="Next screen" onClick={move(1)}>›</button>
      </div>
    </div>,
    document.body,
  )
}

const CSS = `
.sa{position:relative;height:100%;display:flex;flex-direction:column;font-family:Inter,system-ui,sans-serif;color:#0b1120}
.sa-st{position:relative;flex:1;min-width:0;min-height:0;touch-action:pan-y;outline:none}
.sa-st:focus-visible{box-shadow:inset 0 0 0 2px #10b981;border-radius:12px}
.sa-cl{position:absolute;inset:0;perspective:1600px}
.sa-c{position:absolute;left:50%;top:50%;margin:0;cursor:pointer;transform-style:preserve-3d;user-select:none;-webkit-user-select:none;
  transition:transform .6s cubic-bezier(.2,.8,.2,1),opacity .45s ease}
.sa-c.on{cursor:zoom-in}
.sa-p{position:relative;height:100%;border-radius:32px;padding:6px;background:#0b1120;box-sizing:border-box;box-shadow:0 30px 50px -26px rgba(15,23,42,.6),0 0 0 1px rgba(15,23,42,.06)}
.sa-c.on .sa-p{box-shadow:0 40px 70px -28px rgba(15,23,42,.7),0 0 0 1px rgba(15,23,42,.08)}
.sa-s{position:relative;height:100%;border-radius:26px;overflow:hidden;background:#0f172a}
.sa-s::after{content:'';position:absolute;inset:0;background:#f8fafc;opacity:var(--dim,0);transition:opacity .45s;pointer-events:none}
.sa-s img{display:block;width:100%;height:auto;aspect-ratio:540/1169;pointer-events:none}
.sa-fs{all:unset;position:absolute;left:50%;bottom:14px;transform:translateX(-50%);z-index:2;white-space:nowrap;cursor:pointer;font-size:12.5px;font-weight:700;color:#0b1120;background:#fff;border-radius:999px;padding:7px 14px;box-shadow:0 10px 24px -10px rgba(2,6,23,.7)}
.sa-fs:hover{background:#fef3c7}.sa-fs:focus-visible{outline:2px solid #10b981;outline-offset:2px}
.sa.m{height:auto}.sa.m .sa-st{flex:none}
.sa-fs.sa-fs-m{position:relative;left:auto;bottom:auto;transform:none;align-self:center;margin:2px 0 6px;font-size:13px;padding:7px 15px;box-shadow:0 8px 20px -12px rgba(2,6,23,.5),0 0 0 1px rgba(15,23,42,.1)}
.sa-a{position:absolute;top:50%;z-index:30;width:44px;height:44px;margin-top:-22px;border-radius:50%;border:0;background:#fff;color:#0b1120;font-size:24px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;
  box-shadow:0 10px 24px -12px rgba(15,23,42,.5),0 0 0 1px rgba(15,23,42,.08)}
.sa-a:hover{background:#f8fafc}.sa-a:focus-visible{outline:2px solid #10b981;outline-offset:2px}
.sa-a-l{left:4px}.sa-a-r{right:4px}
@keyframes saIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.sa.m .sa-k{display:none}   /* phones: no '01 / 08 · …' line, so the screens start higher */
.sa.m .sa-fs{left:auto;right:12px;top:12px;bottom:auto;transform:none;font-size:11.5px;padding:5px 10px}
.sa.m .sa-txt{flex:none;height:104px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:6px;padding:8px 16px 6px}
.sa.m .sa-k{font-size:11px;line-height:14px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#047857}
.sa.m .sa-tt{margin:0;display:flex;flex-direction:column;gap:4px;max-width:440px;animation:saIn .5s cubic-bezier(.2,.8,.2,1) both}
.sa.m .sa-tt b{font-size:21px;line-height:1.15;font-weight:800;letter-spacing:-.02em;color:#0b1120;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sa.m .sa-tt span{font-size:14px;line-height:1.42;color:#334155;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sa-lb{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;gap:10px;padding:max(14px,env(safe-area-inset-top,0px)) 12px max(12px,env(safe-area-inset-bottom,0px));background:rgba(2,6,23,.86);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);font-family:Inter,system-ui,sans-serif;box-sizing:border-box;touch-action:pan-y}
.sa-lb-top{width:100%;max-width:760px;display:flex;align-items:center;gap:12px;color:#fff}
.sa-lb-top span{flex:1;min-width:0;display:flex;flex-direction:column;text-align:center}.sa-lb-top b{font-size:17px;font-weight:700}.sa-lb-top small{font-size:13.5px;color:#cbd5e1}
.sa-lb-x{all:unset;cursor:pointer;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.14);color:#fff;font-size:18px;flex:none}
.sa-lb-x:hover{background:rgba(255,255,255,.24)}.sa-lb-x:focus-visible{outline:2px solid #34d399;outline-offset:2px}
.sa-lb-mid{flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;gap:18px}
.sa-lb-p{height:100%;max-height:1000px;aspect-ratio:552/1181;max-width:calc(100vw - 24px);border-radius:34px;padding:6px;background:#0b1120;box-sizing:border-box;box-shadow:0 0 0 1px rgba(255,255,255,.12),0 40px 80px -30px #000}
.sa-lb-p .sa-s{border-radius:28px}
.sa-lb-a,.sa-lb-b{all:unset;cursor:pointer;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#fff;color:#0b1120;flex:none}
.sa-lb-a{width:46px;height:46px;font-size:26px}
.sa-lb-a:hover,.sa-lb-b:hover{background:#f1f5f9}.sa-lb-a:focus-visible,.sa-lb-b:focus-visible{outline:2px solid #34d399;outline-offset:2px}
.sa-lb-b{display:none;width:40px;height:40px;font-size:24px}
.sa-lb-n{margin:0;font-size:12px;color:#94a3b8;text-align:center}.sa-lb-n em{font-style:normal}
@media (max-width:600px){
  .sa-lb{display:block;overflow-y:auto;overscroll-behavior:contain;padding:0}
  .sa-lb-top{position:sticky;top:0;z-index:3;max-width:none;box-sizing:border-box;padding:max(10px,env(safe-area-inset-top,0px)) 12px 10px 16px;background:rgba(2,6,23,.94)}
  .sa-lb-top span{text-align:left}.sa-lb-top b{font-size:15px}.sa-lb-top small{font-size:12.5px}
  .sa-lb-mid{display:block}
  .sa-lb-a{display:none}
  .sa-lb-p{height:auto;max-height:none;width:100%;max-width:480px;margin:0 auto;aspect-ratio:auto;border-radius:0;padding:0;background:none;box-shadow:none}
  .sa-lb-p .sa-s{height:auto;border-radius:0}
  .sa-lb-n{position:sticky;bottom:0;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px max(10px,env(safe-area-inset-bottom,0px));background:rgba(2,6,23,.94)}
  .sa-lb-b{display:flex}
  .sa-lb-n em{display:none}
}
@media (prefers-reduced-motion:reduce){.sa-c{transition:none}}
`
