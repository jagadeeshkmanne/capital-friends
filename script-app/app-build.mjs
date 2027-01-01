// The same app as on the website, built for the page of the Google script (see README.md). Nothing in react-app is changed: what has to be different inside
// a page of Google's is changed here, while building. A change that no longer fits the app's code stops the build, so it can never go wrong quietly.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = fs.realpathSync(path.resolve(HERE, '../react-app'))
const SITE = 'https://capitalfriends.in/'
// files the website serves beside the app, put inside it here. logo-new.png is a very large picture: the small one is used
const FILES = { 'logo-mark.png': 'logo-mark.png', 'logo-new.png': 'logo-main.png', 'help/cams-cas-1.jpg': 'help/cams-cas-1.jpg', 'help/cams-cas-2.jpg': 'help/cams-cas-2.jpg', 'stock-holdings-sample.xlsx': 'stock-holdings-sample.xlsx', 'stock-trades-template.xlsx': 'stock-trades-template.xlsx' }
const TYPE = { png: 'image/png', jpg: 'image/jpeg', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }

// [file, what is there, what it becomes, how many times it must be there]
const EDITS = [
  ['main.jsx', "import { BrowserRouter } from 'react-router-dom'", "import { HashRouter as BrowserRouter, useLocation } from 'react-router-dom'\n// where the app is: its own pages are not in the address bar here\nfunction Here() { const l = useLocation(); window.__cfHere = l; return null }", 1],
  ['main.jsx', "import React from 'react'", "import 'virtual:cf-files'\nimport React from 'react'", 1],
  ['main.jsx', "createRoot(document.getElementById('root')).render(", ";(window.__cfRoot = createRoot(document.getElementById('root'))).render(", 1],
  ['main.jsx', '    <AuthProvider>', '    <Here />\n    <AuthProvider>', 1],
  // every call goes through Google's own bridge to the script, as the person who opened the page
  ['services/api.js', 'await fetch(', 'await window.__cfRun(', 1],
  ['context/AuthContext.jsx', "await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {", 'await window.__cfWho({', 1],
  ['context/AuthContext.jsx', 'window.location.reload()', 'window.__cfReload()', 1],
  ['context/AuthContext.jsx', "try { window.location.replace(import.meta.env.BASE_URL || '/') } catch { window.location.href = '/' }", 'window.__cfBye()', 1],
  ['utils/reloadFresh.js', 'window.location.replace(`${import.meta.env.BASE_URL}dashboard`)', 'window.__cfReload()', 1],
  ['components/UpdateBoundary.jsx', 'window.location.replace(u.toString())', 'window.__cfReload()', 1],
  ['components/Layout.jsx', 'window.location.reload()', 'window.__cfReload()', 1],
  ['pages/SettingsPhone.jsx', 'window.location.href = api.triggerInstallUrl()', "window.open(api.triggerInstallUrl(), '_top')", 1],
  // no notifications and no installing from a page inside Google's
  ['utils/push.js', "export const canPush = () =>", 'export const canPush = () => false &&', 1],
  ['components/InstallApp.jsx', 'const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)', 'const ios = false', 1],
  ['services/picker.js', '.setOAuthToken(token)', '.setOrigin(window.google.script.host.origin).setOAuthToken(token)', 1],
  // the helper of the PDF reader is large and only needed to import a statement: it comes from the script then
  ['utils/cas/casPdf.js', "import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')", "window.__cfMore('pdf')", 1],
  ['utils/cas/casPdf.js', 'workerSrc = worker.default', 'workerSrc = worker', 1],
  ['pages/TermsAndConditions.jsx', 'href="/privacy/"', `href="${SITE}privacy/"`, 1],
]
const scriptPage = {
  name: 'cf-script-page', enforce: 'pre',
  resolveId: (id) => (id === 'virtual:cf-files' ? '\0cf-files' : null),
  load(id) {
    if (id !== '\0cf-files') return null
    const all = Object.fromEntries(Object.entries(FILES).map(([name, f]) => [name, `data:${TYPE[name.split('.').pop()]};base64,${fs.readFileSync(path.join(APP, 'public', f)).toString('base64')}`]))
    return `const F = ${JSON.stringify(all)}\nwindow.__cfFile = (n) => F[n] || ${JSON.stringify(SITE)} + n`
  },
  transform(code, id) {
    const f = path.relative(path.join(APP, 'src'), id.split('?')[0]); if (f.startsWith('..') || !/\.jsx?$/.test(f) || /\.test\.jsx?$/.test(f)) return null
    let s = code
    for (const [file, a, b, n] of EDITS) if (file === f) { const k = s.split(a).length - 1; if (k !== n) this.error(`script-app/app-build.mjs: in ${file}, "${a.slice(0, 60)}" is there ${k} times, not ${n}. The app has changed: this line has to be changed too.`); s = s.split(a).join(b); scriptPage.done.add(a + file) }
    s = s.replace(/window\.location\.(search|pathname)\b/g, 'window.__cfAt().$1').replace(/`\$\{import\.meta\.env\.BASE_URL(?: \|\| '\/')?\}([^`]*)`/g, 'window.__cfFile(`$1`)')
    return s === code ? null : { code: s, map: null }
  },
  done: new Set(),
  buildEnd(e) { if (e) return; const left = EDITS.filter(([f, a]) => !scriptPage.done.has(a + f)); if (left.length) this.error(`script-app/app-build.mjs: these files were not in the app any more: ${[...new Set(left.map((x) => x[0]))].join(', ')}`) },
}

/** a package of the app, as an ES module */
async function need(name) {
  const dir = path.join(APP, 'node_modules', name), p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')), pick = (x) => (typeof x === 'string' ? x : pick(x.import ?? x.module ?? x.default))
  return import(pathToFileURL(path.join(dir, pick(p.exports?.['.'] ?? p.exports ?? p.module ?? p.main))).href)
}
/** the PDF reader's helper, as the app uses it */
export const PDF_WORKER = path.join(APP, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs')
/** builds the app into out/app.js and out/app.css, each one file with everything in it */
export async function buildApp(out) {
  const [{ build }, react, tailwind] = await Promise.all([need('vite'), need('@vitejs/plugin-react'), need('@tailwindcss/vite')])
  await build({
    root: APP, configFile: false, mode: 'production', publicDir: false, base: '/', logLevel: 'warn',
    plugins: [scriptPage, react.default(), tailwind.default()],
    build: {
      outDir: out, emptyOutDir: true, cssCodeSplit: false, assetsInlineLimit: 1e9, modulePreload: false, chunkSizeWarningLimit: 1e5, reportCompressedSize: false,
      rollupOptions: { input: path.join(APP, 'src/main.jsx'), output: { format: 'iife', inlineDynamicImports: true, entryFileNames: 'app.js', assetFileNames: 'app.[ext]' } },
    },
  })
}
