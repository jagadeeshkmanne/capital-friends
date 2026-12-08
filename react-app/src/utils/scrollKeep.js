// A tab inside a page changes the URL (so Back and a refresh keep it), but it is not a new page: both layouts
// leave the scroll where it is for that change, instead of jumping back to the top.
let keepFor = null
/** Call just before switching a tab, with the URL it goes to (pathname + search). */
export function keepScroll(url) { keepFor = url }
/** The layouts ask on every URL change: true when a tab switch asked to keep the scroll for this URL. */
export function keepsScroll(url) {
  if (keepFor === url) return true
  keepFor = null
  return false
}
