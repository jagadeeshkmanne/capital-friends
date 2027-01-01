// RBI's and SEBI's releases that can matter to a family (utils/familyNews.js), from the public list our data project keeps
// (capital-friends-india-mf-data, v1/news). Asked for once an hour at most, and only by the pages that show it. The list is the same
// for everyone; what this family holds is compared with it here, on this device.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useData } from '../context/DataContext'
import { heldBy, newsFor } from '../utils/familyNews'

const URL = 'https://jagadeeshkmanne.github.io/capital-friends-india-mf-data/v1/news/latest.json', KEY = 'cf.news.v1', SEEN = 'cf-news-seen', KEEP = 3600e3
let mem = null, asked = null
const saved = () => { try { const s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return s?.doc && Date.now() - s.at < KEEP ? s.doc : null } catch { return null } }
const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN) || '[]') } catch { return [] } }

/** { ready, failed, mine, all, held, noRbi (RBI's feed could not be read for four days), open (what needs a look and was not opened yet, two weeks back at most), seeAll() } */
export function useNews(on = true) {
  const { otherInvList, stockHoldings, banks, liabilityList, mfHoldings } = useData()
  const [doc, setDoc] = useState(() => mem || (mem = saved())), items = doc?.items, [failed, setFailed] = useState(false), [seen, setSeen] = useState(readSeen)
  useEffect(() => {
    if (!on || doc) return undefined
    let alive = true
    asked ||= fetch(URL).then((r) => { if (!r.ok) throw new Error(`news ${r.status}`); return r.json() }).then((d) => { mem = { items: d.items || [], read: d.read || {} }; try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), doc: mem })) } catch { /* not kept */ } return mem }).finally(() => { asked = null })
    asked.then((d) => alive && setDoc(d)).catch(() => alive && setFailed(true))
    return () => { alive = false }
  }, [on, doc])
  const held = useMemo(() => heldBy({ otherInvestments: otherInvList, stockHoldings, bankAccounts: banks, liabilities: liabilityList, mfHoldings }), [otherInvList, stockHoldings, banks, liabilityList, mfHoldings])
  const { mine, all } = useMemo(() => newsFor(items || [], held), [items, held])
  const [from4] = useState(() => new Date(Date.now() - 4 * 864e5).toISOString().slice(0, 10))
  const open = useMemo(() => { const from = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10); return mine.filter((x) => x.act && x.on >= from && !seen.includes(x.id)) }, [mine, seen])
  const seeAll = useCallback(() => { const next = [...new Set([...mine.map((x) => x.id), ...readSeen()])].slice(0, 300); try { localStorage.setItem(SEEN, JSON.stringify(next)) } catch { /* asked again next time */ } setSeen((was) => (next.every((x) => was.includes(x)) ? was : next)) }, [mine])
  return { ready: !!doc, failed, mine, all, held, noRbi: !!doc && !(doc.read?.rbi >= from4), open, seeAll }
}
