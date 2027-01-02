// "Sign in free" on the guide and calculator pages: signs in with Google right here, then opens the app.
// Same Google client and permissions as the app (from /signin-config.json, written at build time by vite.config.js),
// and the token is kept exactly where the app keeps it (src/services/api.js storeToken), so the app opens signed in.
// Someone already signed in never gets here: their buttons say "Open my app" and go straight in (see the page's head).
// Anything missing (no settings file, Google's script blocked) and the buttons simply open the home page, as before.
(function () {
  var signed = /\bsigned\b/.test(document.documentElement.className)
  if (signed) return
  // the copy of the site on the free GitHub address (deploy.sh): Google allows this sign-in only on capitalfriends.in, so there every button opens that
  // copy's own page for the app (github-copy/app.html)
  if (/\.github\.io$/.test(location.hostname)) {
    window.cfSignIn = function () { location.href = '/app/'; return true }
    Array.prototype.forEach.call(document.querySelectorAll('a[data-app]'), function (a) { a.href = '/app/' })
    return
  }
  var client = null, busy = false

  function store(r) {
    try {
      localStorage.setItem('cf_access_token', r.access_token)
      localStorage.setItem('cf_token_expiry', String(Date.now() + (Number(r.expires_in) || 3500) * 1000))
      if (typeof r.scope === 'string') localStorage.setItem('cf_access_token_scopes', r.scope)
      localStorage.setItem('cf_signin_from', location.pathname)   // the app counts the sign-in (and from where) once it opens
      return true
    } catch (e) { return false }
  }
  function done(r) {
    busy = false
    if (!r || r.error || !r.access_token || !store(r)) { location.href = '/#signin'; return }
    location.href = '/dashboard'
  }
  function failed(err) {
    busy = false
    // the person closed Google's window: stay on the page. Google's window could not open: the home page's button instead
    if (err && err.type === 'popup_closed') return
    location.href = '/#signin'
  }
  function start() {
    if (!client || busy) return false
    busy = true
    var out = false
    try { out = localStorage.getItem('cf_idb_stale') === '1' } catch (e) { /* */ }
    // signed out before: let them pick the account (as the app does); first time: Google asks only what it needs
    try { client.requestAccessToken({ prompt: out ? 'select_account' : '' }); return true } catch (e) { busy = false; return false }
  }
  // the goal planner (in a frame on its page) uses this for its own "Run this plan on your real funds" button
  window.cfSignIn = start

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-app]') : null
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return
    if (start()) e.preventDefault()
  })

  // load Google's sign-in script once the page itself has loaded, so it is ready before anyone taps the button
  function load() {
    fetch('/signin-config.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null }).then(function (cfg) {
      if (!cfg || !cfg.clientId || !cfg.scopes) return
      var s = document.createElement('script')
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true
      s.onload = function () {
        try {
          client = window.google.accounts.oauth2.initTokenClient({ client_id: cfg.clientId, scope: cfg.scopes, callback: done, error_callback: failed })
        } catch (e) { client = null }
      }
      document.head.appendChild(s)
    }).catch(function () { /* the buttons open the home page */ })
  }
  if (document.readyState === 'complete') setTimeout(load, 300)
  else window.addEventListener('load', function () { setTimeout(load, 300) })
})()
