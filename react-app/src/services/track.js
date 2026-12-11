// Google Analytics events (GA4 via public/ga.js). Never sends personal data: only the event name and small labels.
// Does nothing when analytics is not loaded (no measurement id, blocked by the browser, tests).
export function track(name, params = {}) {
  try { if (typeof window !== 'undefined' && window.gtag) window.gtag('event', name, params) } catch { /* no analytics */ }
}

/** The admin's own browser: tag its visits as internal traffic from now on (public/ga.js reads the flag on every load). */
export function markInternalTraffic() {
  try { localStorage.setItem('cf_ga_internal', '1') } catch { /* blocked storage */ }
  try { if (typeof window !== 'undefined' && window.gtag) window.gtag('set', { traffic_type: 'internal' }) } catch { /* no analytics */ }
}
