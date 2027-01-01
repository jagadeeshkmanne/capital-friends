// Where a page sits: the pages above it, so the top bar can say "All investments › Gold & silver › Import statement" and its
// arrow goes one step up (the phone's app bar has its own arrow). Pages of the side menu have nothing above them.
import { KINDS, kindByKey, kindPath, ALL_PATH, at } from './otherKinds'

const ALL = ['All investments', ALL_PATH]
/** [[name, path], …] from the top down; [] for a page of the side menu */
export function trailOf(pathname, search = '') {
  if (at(pathname, '/investments/import-statement') || at(pathname, '/investments/import-epf') || at(pathname, '/investments/import-nps')) {
    const k = at(pathname, '/investments/import-epf') ? kindByKey('epf') : at(pathname, '/investments/import-nps') ? kindByKey('nps') : kindByKey(new URLSearchParams(search).get('from'))
    return k ? [ALL, [k.name, kindPath(k.key)]] : [ALL]
  }
  if (at(pathname, '/investments/stocks/import-trades')) return [['Stocks', '/investments/stocks']]
  if (at(pathname, '/accounts/import-statement')) return [['Income & expenses', '/accounts/budget?tab=spending']]
  if (pathname === '/import') return [['Mutual Funds', '/investments/mutual-funds']]
  return KINDS.some((k) => at(pathname, kindPath(k.key))) ? [ALL] : []
}
