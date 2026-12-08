// Laptop summary of Mutual Funds, one portfolio, one fund and All Funds: the shared PageSummary card. Current value is
// the main number with Total returns beside it; under it, in pairs: invested / holdings cost, unrealised / realised,
// XIRR / CAGR. The page sends the 8 items (see PageSummary for an item); values come already formatted and masked.
import PageSummary, { toneOf } from './PageSummary'

// the 8 items by name (every page sends them in the same order)
const pick = (list) => {
  const by = (l, i) => list.find((x) => x.label === l) || list[i]
  return { inv: by('Invested', 0), cur: by('Current value', 1), tot: by('Total returns', 2), xirr: by('XIRR', 3),
    cost: by('Holdings cost', 4), unr: by('Unrealised returns', 5), rea: by('Realised returns', 6), cagr: by('CAGR', 7) }
}

export default function SummaryCards({ items, big, className = 'hidden sm:block' }) {
  const { inv, cur, tot, xirr, cost, unr, rea, cagr } = pick(items.filter(Boolean))
  const sip = items.find((x) => x && x.label === 'SIP')   // optional: the SIP found from CAMS, after CAGR
  return <PageSummary className={className} big={big} hero={cur} side={tot} items={[inv, cost, unr, rea, xirr, cagr, sip]} />
}

export { toneOf }
