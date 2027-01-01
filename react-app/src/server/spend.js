// Actual spending for the Apps Script web app: scripts/build-gas.mjs makes gas-webapp/SpendRules.js from this, so the server recognises an
// entry that is there already the same way as the app, and writes the tab's rows the same way.
export { COLUMNS, fromRow, newOnes, toRow } from '../utils/spendStore.js'
