// Bundles the app's own code for the Apps Script web app, so both work a number out the same way:
//   gas-webapp/GoalsEngine.js  the goals (the family email calls cfGoalsEngine_().forEmail(data), EmailReports.js): the same goal
//                              split, statuses, steps and Add money as the Goals page, even when nobody has opened the app
//   gas-webapp/Deposits.js     the value of a fixed or recurring deposit today (cfDeposits_().withDepositsToday(list))
//   gas-webapp/InsuranceRules.js  a policy's next premium or renewal, its end and its kind (cfInsurance_().dueOf(policy, now))
//   gas-webapp/ReminderRules.js   the dates to remind of, and how many times (cfReminders_().forMail(lists, now))
//   gas-webapp/PushCode.js        locks and signs a phone notification, and its words (cfPush_().request(device, message, …), Push.js)
//   gas-webapp/SpendRules.js      how a bank entry is kept, and which ones are there already (cfSpend_().newOnes(rows, existing), Spending.js)
// Run: npm run build:gas (deploy-all.sh webapp runs it before clasp push). esbuild comes with Vite.
import { build } from 'esbuild'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = (p) => fileURLToPath(new URL(p, import.meta.url))

// Each is wrapped in a function so nothing runs when the web app loads: a bundle is only read when it is asked for, and an
// error in it can never stop the rest of the web app.
async function make(from, to, name, fn, say) {
  const r = await build({
    entryPoints: [here(`../src/server/${from}`)],
    bundle: true, format: 'iife', globalName: name,
    target: 'es2017',            // Apps Script's V8: no ?. or ?? there, so esbuild writes them out
    charset: 'utf8', legalComments: 'none', write: false, logLevel: 'warning',
  })
  const code = [
    `// GENERATED FILE, do not edit: \`npm run build:gas\` in react-app makes it from src/server/${from}.`,
    `// ${say}`,
    `function ${fn}() {`,
    `  if (${fn}.m) return ${fn}.m;`,
    r.outputFiles[0].text.trimEnd(),
    `  return (${fn}.m = ${name});`,
    '}',
    '',
  ].join('\n')
  writeFileSync(here(`../../gas-webapp/${to}`), code)
  console.log(`gas-webapp/${to}: ${Math.round(code.length / 1024)} KB`)
}
await make('goalsForEmail.js', 'GoalsEngine.js', 'CFGoals', 'cfGoalsEngine_', "The app's own goals code, for the family email: cfGoalsEngine_().forEmail(data) (EmailReports.js).")
await make('deposits.js', 'Deposits.js', 'CFDeposits', 'cfDeposits_', "The app's own sums for fixed and recurring deposits: depositsToday_ in OtherInvestments.js uses them.")
await make('insurance.js', 'InsuranceRules.js', 'CFInsurance', 'cfInsurance_', "The app's own rules for insurance dates and top-ups: EmailTemplate.js uses them.")
await make('reminders.js', 'ReminderRules.js', 'CFReminders', 'cfReminders_', "The app's own dates to remind of, and how many emails each gets: ActionEmail.js uses them.")
await make('push.js', 'PushCode.js', 'CFPush', 'cfPush_', 'Phone notifications: locks the message for one device and signs it. Push.js sends them.')
await make('spend.js', 'SpendRules.js', 'CFSpend', 'cfSpend_', 'Actual spending: the rows of its tab, and which entries are there already. Spending.js uses it.')
