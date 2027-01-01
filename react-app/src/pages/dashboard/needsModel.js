// Home's "Needs you": everything that waits for you, in two groups, above the tiles (which are only the places in the app).
// To do: something to do — the Action Items of kind 'todo' (an overdue reminder, missing cover, the Checkup, a goal whose
//   date has come, a bucket step) and the details only you can add to the safety plan.
// To decide: a fact that asks for a decision — the Action Items of kind 'alert' (goals short of money, the emergency fund
//   not full, a portfolio off its split, goal money heavy in equity) and the funds 5% or more below their high.
// Facts, never a tip to buy or sell. Pure: tileModel's tileOfAction gives each line the icon and colour of its page's tile.
import { fundTitle } from '../../utils/fundLabel'
import { tileOfAction } from './tileModel'

// a line's icon and colour: those of the tile of the page where it is done
const LOOK = {
  insurance: ['ShieldCheck', '#22d3ee'], loans: ['CreditCard', '#fb7185'], income: ['HandCoins', '#fbbf24'], safety: ['ShieldPlus', '#34d399'],
  mf: ['PieChart', '#8b5cf6'], other: ['Gem', '#2dd4bf'], goals: ['Target', '#f472b6'], ef: ['LifeBuoy', '#38bdf8'], retire: ['TreePalm', '#4ade80'],
  reminders: ['Bell', '#fbbf24'], checkup: ['ClipboardCheck', '#34d399'],
}
const look = (it) => { const [icon, color] = (String(it.key).startsWith('tax:') ? ['Wheat', '#facc15'] : LOOK[tileOfAction(it)]) || ['Target', '#94a3b8']; return { icon, color } }
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const SPLIT = / is off its target split$/

/**
 * actions: the Action Items (useActionItems, already without snoozed ones); plan: { items, pct, ready } (usePlanChecks);
 * below: Home's funds below their high, deepest first [{ fundName, belowATHPct }]; hasMF: any mutual funds held; news: what RBI or
 * SEBI put out about something they hold that needs a look and was not opened yet (hooks/useNews.js).
 * Returns { todo, decide }: lines { key, icon, color, title, detail, action, to | dialog }, most important first.
 */
export function buildNeeds({ actions = [], plan = {}, below = [], hasMF = false, news = [] }) {
  const todo = [], decide = []
  for (const x of news.slice(0, 2)) decide.push({ key: `news:${x.id}`, icon: 'Newspaper', color: '#7cb4ff', title: x.title, detail: `${x.about} · ${x.by}`, action: 'Read', to: '/news', r: 1 })
  const line = (it) => ({ key: it.key, ...look(it), title: it.title, detail: it.description || '', action: it.action || 'Open', to: it.to, dialog: it.dialog, r: it.r || 9 })

  // the safety plan: one line for every detail only you can add
  const n = (plan.items || []).length
  if (plan.ready && n) {
    todo.push({ key: 'safety', ...lookOf('safety'), title: `${plural(n, 'thing')} only you can add`, detail: `Safety plan · your family is ${plan.pct}% protected`,
      action: 'Add them', to: '/accounts/safety?tab=act', r: 2 })
  }

  // portfolios off their split: one line for all of them (they open the same window)
  const splits = []
  for (const it of actions || []) {
    if (String(it.key || '').startsWith('mf:split:')) { splits.push(it); continue }
    ;(it.kind === 'todo' ? todo : decide).push(line(it))
  }
  if (splits.length === 1) decide.push(line(splits[0]))
  else if (splits.length > 1) {
    decide.push({ key: 'mf:split', ...lookOf('mf'), title: `${splits.length} portfolios are off their target split`,
      detail: splits.map((s) => String(s.title || '').replace(SPLIT, '')).join(', '), action: 'View splits', dialog: 'rebalance', r: Math.min(...splits.map((s) => s.r || 9)) })
  }

  // funds 5% or more below their high: a fact, the decision is yours
  const low = hasMF ? (below || []) : []
  if (low.length) {
    const one = (f) => `${fundTitle(f.fundName)} −${Number(f.belowATHPct).toFixed(1)}%`
    decide.push({ key: 'mf:below', icon: 'TrendingDown', color: '#f87171', title: `${plural(low.length, 'fund')} 5% or more below ${low.length === 1 ? 'its' : 'their'} high`,
      detail: low.slice(0, 2).map(one).join(' · ') + (low.length > 2 ? ` · ${low.length - 2} more` : ''), action: 'View', to: '/investments/mutual-funds?v=below', r: 3 })
  }

  const byR = (a, b) => a.r - b.r
  return { todo: todo.sort(byR), decide: decide.sort(byR) }
}

function lookOf(key) { const [icon, color] = LOOK[key]; return { icon, color } }
