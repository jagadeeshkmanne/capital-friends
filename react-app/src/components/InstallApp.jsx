import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'

// Install as an app (PWA). Android / Chrome: a real install prompt (index.html keeps the browser's event in window.__cfInstall).
// iPhone has no prompt: the person taps Share, then Add to Home Screen, so we only show those steps.
export function useInstall() {
  const standalone = () => !!(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)
  const [evt, setEvt] = useState(() => window.__cfInstall || null)
  const [installed, setInstalled] = useState(standalone)
  useEffect(() => {
    const ready = () => setEvt(window.__cfInstall || null)
    const done = () => { setInstalled(true); setEvt(null) }
    window.addEventListener('cf-install-ready', ready)
    window.addEventListener('appinstalled', done)
    return () => { window.removeEventListener('cf-install-ready', ready); window.removeEventListener('appinstalled', done) }
  }, [])
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  const install = async () => {
    if (!evt) return
    try { evt.prompt(); await evt.userChoice } catch { /* the person closed it */ }
    window.__cfInstall = null; setEvt(null)
  }
  return { installed, canPrompt: !!evt, ios, install }
}

// A small card on the Dashboard, only while the app is not installed (not shown inside the installed app). "X" hides it for two weeks.
const SNOOZE = 'cf-install-snooze'
export function InstallBanner() {
  const inst = useInstall()
  const [hidden, setHidden] = useState(() => { try { return Date.now() < Number(localStorage.getItem(SNOOZE) || 0) } catch { return false } })
  if (inst.installed || hidden || !(inst.canPrompt || inst.ios)) return null
  const later = () => { try { localStorage.setItem(SNOOZE, String(Date.now() + 14 * 864e5)) } catch { /* private mode */ } setHidden(true) }
  return (
    <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] p-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400"><Download size={20} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold leading-tight text-[var(--ion-text-color)]">Install Capital Friends</p>
        <p className="mt-0.5 text-[12.5px] leading-snug text-[var(--ion-color-medium)]">{inst.canPrompt ? 'Opens from your home screen like an app. Free.' : 'Tap Share, then Add to Home Screen.'}</p>
      </div>
      {inst.canPrompt && <button type="button" onClick={inst.install} className="shrink-0 rounded-full bg-[var(--ion-color-primary)] px-3.5 py-1.5 text-[13px] font-semibold text-white">Install</button>}
      <button type="button" aria-label="Not now" onClick={later} className="shrink-0 p-1 text-[var(--ion-color-medium)]"><X size={18} /></button>
    </div>
  )
}
