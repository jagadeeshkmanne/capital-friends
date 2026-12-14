// Bundles the app's own goals code for the Apps Script web app: gas-webapp/GoalsEngine.js.
// The family email (gas-webapp/EmailReports.js) calls cfGoalsEngine_().forEmail(data), so it shows the same goal
// split, statuses, steps and Add money as the Goals page, even when nobody has opened the app.
// Run: npm run build:gas (deploy-all.sh webapp runs it before clasp push). esbuild comes with Vite.
import { build } from 'esbuild'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const out = here('../../gas-webapp/GoalsEngine.js')

const r = await build({
  entryPoints: [here('../src/server/goalsForEmail.js')],
  bundle: true, format: 'iife', globalName: 'CFGoals',
  target: 'es2017',            // Apps Script's V8: no ?. or ?? there, so esbuild writes them out
  charset: 'utf8', legalComments: 'none', write: false, logLevel: 'warning',
})

// Wrapped in a function so nothing runs when the web app loads: the bundle is only read when the email asks for it,
// and an error in it can never stop the rest of the web app.
const code = [
  '// GENERATED FILE, do not edit: `npm run build:gas` in react-app makes it from src/server/goalsForEmail.js.',
  '// The app\'s own goals code, for the family email: cfGoalsEngine_().forEmail(data) (EmailReports.js).',
  'function cfGoalsEngine_() {',
  '  if (cfGoalsEngine_.m) return cfGoalsEngine_.m;',
  r.outputFiles[0].text.trimEnd(),
  '  return (cfGoalsEngine_.m = CFGoals);',
  '}',
  '',
].join('\n')
writeFileSync(out, code)
console.log(`gas-webapp/GoalsEngine.js: ${Math.round(code.length / 1024)} KB`)
