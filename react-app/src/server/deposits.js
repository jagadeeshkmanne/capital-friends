// The sums of deposits and PPF for the Apps Script web app: scripts/build-gas.mjs makes gas-webapp/Deposits.js from this, so the
// sheet's reader and the emails show the same value as the app.
import { withDepositsToday as deposits } from '../utils/deposits.js'
import { withPpfToday } from '../utils/ppf.js'

export const withDepositsToday = (list, now = new Date()) => withPpfToday(deposits(list, now), now)
