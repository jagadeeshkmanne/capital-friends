// Phones and tablets: an open sheet or dialog takes the phone's Back (the gesture or the button). Back closes it, as in
// an app, instead of leaving the page under it.
// While it is open it has its own history entry (same address). Closing it any other way (✕, a tap outside, a pick)
// takes that entry off again with history.back(). Anything that should happen after it closes (going to another page)
// waits for that with afterClose(fn); going to a page at once would be undone when the entry comes off.
import { useEffect, useRef } from 'react'

let pending = 0   // our history.back() calls not yet answered by a popstate
const queue = []
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (pending > 0) pending--
    if (pending || !queue.length) return
    const run = queue.splice(0)
    // after the router has taken this popstate
    setTimeout(() => run.forEach((fn) => { try { fn() } catch { /* the page went away */ } }), 0)
  })
}

/** Run fn once a sheet closed just now has taken its history entry off (at once when there is none). */
export function afterClose(fn) {
  // the sheet's close has to reach the screen first (it is what takes the entry off)
  setTimeout(() => { if (pending > 0) queue.push(fn); else fn() }, 0)
}

/** While open (and enabled): Back closes it. */
export function useBackClose(open, onClose, enabled = true) {
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })
  useEffect(() => {
    if (!open || !enabled || typeof window === 'undefined') return undefined
    const tag = `cfs-${Math.random().toString(36).slice(2)}`
    let live = true, added = false
    // our entry came off (Back): close. A sheet opened over this one coming off leaves ours on top: stay open.
    const onPop = () => { if (window.history.state?.cfSheet !== tag) closeRef.current?.() }
    const add = () => {
      if (!live) return
      try { window.history.pushState({ ...(window.history.state || {}), cfSheet: tag }, '') } catch { return }
      added = true
      window.addEventListener('popstate', onPop)
    }
    // A sheet that closed in the same tap (e.g. "Edit" on a details sheet opening the form) is still taking its entry
    // off. Ours goes on after that: added now, that history.back() would take ours off instead and close this one.
    if (pending > 0) afterClose(add); else add()
    return () => {
      live = false
      if (!added) return
      window.removeEventListener('popstate', onPop)
      if (window.history.state?.cfSheet === tag) { pending++; window.history.back() }
    }
  }, [open, enabled])
}
