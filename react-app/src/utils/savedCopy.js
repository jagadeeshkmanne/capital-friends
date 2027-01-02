// The copy of the family's data that this browser keeps (services/idb.js). Google's sign-in lasts about an hour. On a device of the person's own
// (notifications were turned on here, or the app is installed) the app then opens with that copy, so a tap on a notification lands on its page
// at once. It asks to sign in only to update or to save. Everywhere else, and after Sign out, the home page asks first.
import * as idb from '../services/idb'
import { onHomeScreen, turnedOnHere } from './push'

export const KEEP_DAYS = 30   // an older copy would show prices too old to be of use: signing in brings new ones

/** may the app open with the copy? own: the person's own device; email: who was signed in; owner: whose copy it is; at: when it was made (ms) */
export const mayOpen = ({ own, signedOut, email, owner, at, now = Date.now() }) => !!own && !signedOut && !!email && email === owner && at > 0 && now - at < KEEP_DAYS * 864e5

const ls = (k) => localStorage.getItem(k)
// (the app on the Google link, script-app: no, Google's own page does the sign-in there)
const facts = (email) => ({ own: !window.__cfWho && (onHomeScreen() || turnedOnHere()), signedOut: ls('cf_idb_stale') === '1', email, owner: ls('cf_idb_owner') })
/** most likely (known at once, before the copy is looked at): the loader shows meanwhile, not the home page */
export const mayBe = (email) => { try { return mayOpen({ ...facts(email), at: Date.now() - 1 }) } catch { return false } }
/** when the copy of this person's data was made (ms), or 0 when the app may not open with it */
export async function savedCopyAt(email) {
  if (!mayBe(email)) return 0
  // (it never throws; a browser whose storage does not answer: the home page after 3 seconds)
  const m = await Promise.race([idb.getWithMeta('members'), new Promise((r) => setTimeout(r, 3000))]), at = m?.data?.length ? m.updatedAt : 0
  return mayOpen({ ...facts(email), at }) ? at : 0
}
