// Puts everything for the script link together in a temporary folder: the script's files as they are in gas-webapp, and the app in pieces.
// Nothing in the repository is written. Run by deploy-script.sh ("./deploy-script.sh build" only builds).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { createHash } from 'node:crypto'
import { buildApp, APP, HERE, PDF_WORKER } from './app-build.mjs'

const BASE = process.env.CF_STAGE || path.join(os.tmpdir(), 'capital-friends-script-app'), STAGE = path.join(BASE, 'script'), OUT = path.join(BASE, 'app'), GAS = path.resolve(HERE, '../gas-webapp'), SIZE = 600000
const stop = (m) => { console.error('❌ ' + m); process.exit(1) }
// the same two settings the website is built with
const env = { ...Object.fromEntries((fs.existsSync(path.join(APP, '.env')) ? fs.readFileSync(path.join(APP, '.env'), 'utf8') : '').split('\n').map((l) => l.split('=')).filter((x) => x.length > 1).map(([k, ...v]) => [k.trim(), v.join('=').trim()])), ...process.env }
for (const k of ['VITE_GOOGLE_CLIENT_ID', 'VITE_GAS_DEPLOYMENT_ID']) if (!env[k]) stop(`react-app/.env has no ${k}.`)
console.log('📦 Building the app for the script link...')
await buildApp(OUT)

fs.rmSync(STAGE, { recursive: true, force: true }); fs.mkdirSync(STAGE, { recursive: true })
for (const f of fs.readdirSync(GAS)) if (/\.(js|gs|json)$/.test(f) || f === '.clasp.json') fs.copyFileSync(path.join(GAS, f), path.join(STAGE, f))
// this deployment opens the app, where the other one shows the small page with links
const web = path.join(STAGE, 'WebApp.js'), code = fs.readFileSync(web, 'utf8'), door = '  return doorPage_();\n}\n'
if (code.split(door).length !== 2) stop('gas-webapp/WebApp.js has changed: doGet() no longer ends with doorPage_(). Change script-app/build.mjs too.')
fs.writeFileSync(web, code.replace(door, '  return appPage_(e);\n}\n'))
fs.copyFileSync(path.join(HERE, 'AppPage.js'), path.join(STAGE, 'AppPage.js'))

const parts = {}
const pack = (name, text) => { const b = zlib.gzipSync(text, { level: 9 }).toString('base64'); parts[name] = Math.ceil(b.length / SIZE); for (let i = 0; i < parts[name]; i++) fs.writeFileSync(path.join(STAGE, `part_${name}_${i + 1}.html`), b.slice(i * SIZE, (i + 1) * SIZE)); return b.length }
const app = fs.readFileSync(path.join(OUT, 'app.css'), 'utf8') + '\u0001' + fs.readFileSync(path.join(OUT, 'app.js'), 'utf8'), size = pack('app', app) + pack('pdf', fs.readFileSync(PDF_WORKER, 'utf8'))
const build = createHash('sha256').update(app).digest('hex').slice(0, 12), page = fs.readFileSync(path.join(HERE, 'page.html'), 'utf8')
for (const k of ['{{ME}}', '{{BUILD}}', '{{PARTS}}', '{{INSIDE}}']) if (page.split(k).length !== 2) stop(`script-app/page.html: ${k} has to be there once.`)
fs.writeFileSync(path.join(STAGE, 'app_page.html'), page.replace('{{BUILD}}', () => JSON.stringify(build)).replace('{{PARTS}}', () => JSON.stringify(parts)))
const total = fs.readdirSync(STAGE).reduce((s, f) => s + fs.statSync(path.join(STAGE, f)).size, 0)
console.log(`✅ Build ${build}: the app in ${parts.app} + ${parts.pdf} pieces, ${(size / 1e6).toFixed(1)} MB; the whole script ${(total / 1e6).toFixed(1)} MB`)
