// Ask AI, the answers the app works out itself: one for each topic, from the facts of pages/ask/useAskFacts.js, so a number here is the
// number on its own page. No key, no limit, nothing leaves the app. It says what is, and what a choice would cost; never what to buy or sell.
// An answer: { q, blocks, from, next: [topic], more: [[label, path]] }. Blocks: say (the answer in a line), p, list [[tone, title, detail, path]], flow (one bar
// in parts), bars, prog (goals), ways (choices), fall (now → after), amounts (asks how much). say: { m (₹, hidden when amounts are hidden), n (a person's name), open (a limit everyone knows; as m when it is not given) }.
import { catOf, monthName, periodView, thisMonth, addMonth, monthStart, monthEnd } from './spending.js'
import { GOOD_MARKET_BELOW } from './needMoney.js'

const num = (v) => Number(v) || 0, sum = (l, f) => l.reduce((s, x) => s + num(f(x)), 0), DAY = 864e5, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pc = (v, d = 1) => `${v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(d).replace(/\.0$/, '')}%`, whole = (v) => `${Math.round(v * 100)}%`, many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`
const at = (v) => { if (v == null || v === '') return null; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); const d = v instanceof Date ? v : m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v); return Number.isNaN(d.getTime()) ? null : d }
const dm = (v, now) => { const d = at(v); return d ? `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() === now.getFullYear() || Math.abs(d - now) < 200 * DAY ? '' : ` ${d.getFullYear()}`}` : '' }, my = (v) => { const d = at(v); return d ? `${MON[d.getMonth()]} ${d.getFullYear()}` : '' }
const first = (s) => String(s || '').trim().split(/\s+/)[0] || '', and = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
/** what the deposit insurance pays for each person in one bank (DICGC, 2026) */
export const INSURED = 500000
const FALL = 0.3, NEAR = 45

export const TOPICS = [
  { key: 'status', name: 'Status', q: 'How are we doing with money?' }, { key: 'goals', name: 'Goals', q: 'Will we reach our goals?' }, { key: 'risk', name: 'Risks', q: 'What could go wrong?' }, { key: 'need', name: 'Need money', q: 'I need money. Where can it come from?' },
  { key: 'invest', name: 'Investments', q: 'How is our money invested?' }, { key: 'funds', name: 'Funds', q: 'How are our mutual funds doing?' }, { key: 'stocks', name: 'Stocks', q: 'How are our stocks doing?' }, { key: 'spend', name: 'Spending', q: 'Where does our money go?' },
  { key: 'cover', name: 'Insurance', q: 'Is my family protected?' }, { key: 'loans', name: 'Loans', q: 'How are our loans?' }, { key: 'retire', name: 'Retirement', q: 'Will our money last after retirement?' }, { key: 'tax', name: 'Tax', q: 'What is the tax if we sell our funds?' },
  { key: 'due', name: 'Due soon', q: 'What is due soon?' }, { key: 'family', name: 'Family', q: 'Who has what in the family?' }, { key: 'news', name: 'News', q: 'Any news about what we hold?' }, { key: 'learn', name: 'General', q: 'What do these money words mean?' },
]
/** ₹ in few letters, a little finer than on a tile: ₹1.12 Cr, ₹84.8 L, ₹2.01 L, ₹38.5K, ₹4,850 */
export function money(v) {
  const n = Math.abs(Math.round(num(v))), cut = (x, d) => x.toFixed(d).replace(/\.?0+$/, '')
  return n >= 9999500 ? `₹${cut(n / 1e7, 2)} Cr` : n >= 99950 ? `₹${cut(n / 1e5, n >= 999500 ? 1 : 2)} L` : n >= 10000 ? `₹${cut(n / 1e3, 1)}K` : `₹${n.toLocaleString('en-IN')}`
}
const KEYS = Object.fromEntries(TOPICS.map((t) => [t.key, t]))

/** ₹ typed in words: 5 lakh, 2.5L, ₹3,00,000, 1 crore, 50k → a number, or 0 */
export function amountIn(text) {
  const m = /(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr|lakhs?|lacs?|l|thousand|k)?\b/i.exec(String(text || '')); if (!m) return 0
  const u = String(m[2] || '').toLowerCase(), v = Number(m[1].replace(/,/g, '')) * (/^cr/.test(u) ? 1e7 : /^l/.test(u) ? 1e5 : /^(k|thousand)$/.test(u) ? 1e3 : 1)
  return Number.isFinite(v) && (u || v >= 1000) ? Math.round(v) : 0
}
const WORDS = [['tax', /\btax|\bltcg|\bstcg|capital gains?|harvest/], ['risk', /risk|\bsafe\b|danger|go(es)? wrong|crash|market falls?|fall(s)? 30|diversif|concentrat/], ['retire', /retire|pension|old age|money last/], ['goals', /goals?\b|college|down ?payment|education|marriage/],
  ['cover', /insur|polic(y|ies)|term (plan|cover)|life cover|health cover|premium|claim|protect/], ['loans', /\bloans?\b|\bemis?\b|prepay|home loan/], ['spend', /\bspen[dt]|expens|money go|subscription|bills?\b|eating out|grocer|swiggy|zomato|amazon/], ['news', /\bnews|\bsebi\b|\brbi\b/], ['due', /\bdue\b|remind|upcoming|coming up|renew|matur/], ['family', /who (has|owns|holds)|each (person|member)|\bwife|\bhusband|family member/],
  ['stocks', /\bstocks?\b|\bshares?\b|demat/], ['funds', /mutual|\bfunds?\b|\bsips?\b|\bnav\b|xirr|rolling|benchmark/], ['invest', /invest|allocat|\bgold\b|\bppf\b|\bepf\b|\bnps\b|\bfds?\b|deposits?\b|\bbonds?\b|equity|\bdebt\b/], ['status', /summar|status|doing|overall|net ?worth|health|\bmoney\b/]]
/** a typed question → { key, amount, word }: the topic it is about (how much; which word to explain), or null when it is about none of them */
export function topicOf(text) {
  const t = String(text || '').toLowerCase().trim(); if (!t) return null
  const amount = amountIn(t), sure = /what('?s| is| are| do| does)|meaning|\bmean|explain|difference|define|how do(es)? .* work/.test(t), word = (sure || t.split(/\s+/).length <= 3) && !/\b(my|our|we|i)\b/.test(t) ? LEARN.find((w) => w.re.test(t)) : null
  if (word) return { key: 'learn', word: word.key, ...(sure ? {} : { guess: true }) }
  if (/\b(need|want|require|take out|withdraw|redeem|arrange|urgent)/.test(t) && (amount || /money|cash|withdraw|take out/.test(t))) return { key: 'need', amount }
  const hit = WORDS.find(([, re]) => re.test(t)); return hit ? { key: hit[0], amount: 0 } : null
}


// ── money words, in plain language, each with the family's own number when there is one ──
const LEARN = [
  { key: 'xirr', name: 'XIRR', re: /xirr/, t: 'Your real return a year, counting the date of every payment. Use it for SIPs, because each instalment went in on a different day.', own: (F) => (F.mf?.tot?.xirr != null ? `Your funds: ${pc(F.mf.tot.xirr)} a year.` : ''), go: 'funds' },
  { key: 'cagr', name: 'CAGR', re: /cagr/, t: 'The growth a year from start to end, as if it had grown at one steady speed. Good for money put in once.', own: (F) => (F.mf?.tot?.cagr != null ? `Your funds: ${pc(F.mf.tot.cagr)} a year.` : ''), go: 'funds' },
  { key: 'nav', name: 'NAV', re: /\bnav\b/, t: 'The price of one unit of a mutual fund. It changes every working day. A low NAV does not mean that a fund is cheap.', go: 'funds' },
  { key: 'bench', name: 'Benchmark', re: /benchmark/, t: 'The index a fund is measured against, such as the Nifty 50. If a fund makes less than it for years, an index fund would have done better in that time.', own: (F) => { const n = (F.funds || []).filter((x) => x.vs?.ahead <= -0.02).length; return F.funds?.length ? `${n ? `${n} of your ${F.funds.length} funds are` : 'None of your funds is'} clearly behind.` : '' }, go: 'funds' },
  { key: 'alloc', name: 'Asset allocation', re: /allocation|asset (class|mix)/, t: 'How your money is split between equity, debt, gold and the rest. It decides most of how much your money goes up and down.', own: (F) => { const c = (F.r?.classes || []).filter((x) => x.pct >= 3).slice(0, 3); return c.length ? `Yours: ${and(c.map((x) => `${x.name.toLowerCase()} ${Math.round(x.pct)}%`))}.` : '' }, go: 'invest' },
  { key: 'rebal', name: 'Rebalancing', re: /rebalanc/, t: 'Bringing your money back to the split you chose, when one part has grown too big or too small.', own: (F) => { const n = sum(F.mf?.ports || [], (q) => q.off.length); return n ? `${many(n, 'fund')} moved away from your target.` : '' }, go: 'funds' },
  { key: 'sip', name: 'SIP', re: /\bsips?\b/, t: 'A fixed amount invested every month. You get more units when prices are low and fewer when they are high.', own: (F, { m }) => (F.mf?.tot?.sip?.total > 0 ? `Yours: ${m(F.mf.tot.sip.total)} a month.` : ''), go: 'goals' },
  { key: 'direct', name: 'Direct and regular plans', re: /direct|regular|expense ratio|commission/, t: 'The same fund, sold in two ways. A regular plan pays a seller every year from your money, so a direct plan costs less. The yearly charge is called the expense ratio.', own: (F) => { const n = (F.mf?.funds || []).filter((x) => x.plan === 'Regular').length; return F.mf?.funds?.length ? (n ? `${many(n, 'fund')} of yours ${n === 1 ? 'is a regular plan' : 'are regular plans'}.` : 'All your funds are direct plans.') : '' }, go: 'funds' },
  { key: 'caps', name: 'Large, mid and small cap', re: /(large|mid|small|flexi|multi) ?-?caps?/, t: 'Large caps are the 100 biggest companies in India, mid caps the next 150, small caps all others. Smaller companies usually rise and fall more.', go: 'funds' },
  { key: 'index', name: 'Index fund', re: /index fund/, t: 'A fund that only follows an index such as the Nifty 50, at a low cost. No manager picks the stocks.', go: 'funds' },
  { key: 'liquid', name: 'Liquid fund', re: /liquid/, t: 'A debt fund for money you may need soon. It moves very little, and the money is usually back in one working day.', go: 'need' },
  { key: 'high', name: 'All-time high', re: /all.?time high|\bath\b/, t: 'The highest price a fund or a stock has ever reached. Being below it is normal: it happens most of the time.', own: (F) => { const n = (F.funds || []).filter((x) => x.below >= 10).length; return F.funds?.length ? `${n ? many(n, 'fund') : 'No fund'} of yours ${n === 1 || !n ? 'is' : 'are'} more than 10% below.` : '' }, go: 'funds' },
  { key: 'ltcg', name: 'LTCG and STCG', re: /ltcg|stcg|capital gain/, t: 'Gain from equity funds or shares held over a year is long-term: 12.5% tax, after ₹1.25 lakh free each financial year. Held for less, it is short-term: 20%.', own: (F, { m }) => { const v = sum(F.tax?.people || [], (p) => p.long + p.short); return v > 0 ? `Your equity funds carry ${m(v)} of gain. Nothing is due until you sell.` : '' }, go: 'tax' },
  { key: 'elss', name: 'ELSS', re: /elss|tax saver/, t: 'An equity fund that saves tax under the old tax regime. Each instalment is locked for 3 years.', go: 'tax' },
  { key: 'ef', name: 'Emergency fund', re: /emergency/, t: 'About six months of spending, kept where you can take it within days. It saves you from selling investments at a bad time.', own: (F, S) => (F.safe ? `${emergency(F, S).t}. ${emergency(F, S).d}.` : ''), go: 'cover' },
  { key: 'term', name: 'Term insurance', re: /term (insurance|plan|cover|policy)/, t: 'Pure life cover. The family gets the amount if the person dies in those years, and nothing comes back otherwise. That is why a big cover costs little.', own: (F, { m }) => { const c = sum((F.safe?.terms || []).flatMap((t) => t.ps || []), (p) => p.sumAssured); return F.safe ? (c > 0 ? `Your family has ${m(c)} of life cover.` : 'Your family has no life cover in the app.') : '' }, go: 'cover' },
  { key: 'topup', name: 'Top-up and super top-up', re: /top.?up|deductible/, t: 'Extra health cover that starts after a fixed amount, called the deductible. A top-up counts it for each hospital stay, a super top-up for the whole year.', go: 'cover' },
  { key: 'nominee', name: 'Nominee and will', re: /nominee|\b(a|the) will\b(?! \w+ )|^wills?\W*$/, t: 'A nominee can claim the money first. Who finally owns it is decided by your will, or by law when there is no will.', go: 'cover' },
  { key: 'locked', name: 'EPF, PPF and NPS', re: /\bepf\b|\bppf\b|\bnps\b/, t: 'EPF is saved from the salary, PPF is a 15-year government account, NPS is for retirement. All three are locked for years, and taking money out early has its own rules.', own: (F, { m }) => { const v = sum((F.r?.cats || []).filter((c) => ['epf', 'ppf', 'nps'].includes(c.key)), (c) => c.value); return v > 0 ? `Your family has ${m(v)} in them.` : '' }, go: 'invest' },
  { key: 'sgb', name: 'Gold bonds', re: /\bsgbs?\b|gold bond/, t: 'Government bonds that follow the price of gold and pay 2.5% a year on top. They run for 8 years, and can be given back after 5.', go: 'invest' },
]
const nothing = (key, t, more) => ({ q: KEYS[key].q, blocks: [{ k: 'say', t }], from: '', next: [], more })

// ── what several answers use ──
const goalsOf = (F) => { const a = F.goals?.all; return a && a.need > 0 ? { ...a, pct: Math.min(1, a.has / a.need) } : null }
function emergency(F, { m }) {
  const e = F.safe?.ef, six = num(F.budget?.t?.out) * 6
  if (!e) return { k: 'ef', bad: true, t: 'No emergency money set aside', d: six > 0 ? `Six months at home costs ${m(six)}` : 'Six months of spending is a good size', to: '/goals' }
  const want = Math.max(e.target, six > e.target * 1.1 ? six : 0), bad = e.has < want * 0.9
  return { k: 'ef', bad, low: e.has < want * 0.5, has: e.has, want, t: bad ? `Emergency money is ${m(e.has)}` : 'Emergency money is ready', d: bad ? `${want === six ? 'Six months at home costs' : 'The goal is'} ${m(want)}` : `${m(e.has)} set aside`, to: '/goals' }
}
function health(F, { m }) {
  const c = num(F.safe?.healthCover), list = (F.r.policies || []).filter((p) => /health|medical|mediclaim/i.test(p.type) && !/accident/i.test(p.type)), end = list.map((p) => at(p.end) || at(p.due)).filter(Boolean).sort((a, b) => a - b)[0], days = end ? Math.ceil((end - F.now) / DAY) : null
  if (!c) return { k: 'health', bad: true, t: 'No health cover', d: 'A hospital bill would come from your savings', to: '/accounts/insurance' }
  if (days != null && days < 0) return { k: 'health', bad: true, days, t: 'Is the health cover renewed?', d: `It was valid until ${dm(end, F.now)}`, to: '/accounts/insurance' }
  if (days != null && days <= NEAR) return { k: 'health', bad: true, days, t: days ? `Health cover ends in ${many(days, 'day')}` : 'Health cover ends today', d: `${m(c)}, valid until ${dm(end, F.now)}`, to: '/accounts/insurance' }
  return { k: 'health', bad: !!F.safe?.healthLow, t: `Health cover is ${m(c)}`, d: F.safe?.healthLow ? 'Small for a family today' : end ? `Valid until ${dm(end, F.now)}` : 'For the family', to: '/accounts/insurance' }
}
/** a loan from today: { k: months left, cost: interest still to pay }, or null when the EMI does not cover the interest */
export const loanEnds = (b, rate, emi) => { const i = rate / 1200; if (!(emi > b * i) || !(b > 0)) return null; const k = i > 0 ? Math.log(emi / (emi - b * i)) / Math.log(1 + i) : b / emi; return { k: Math.ceil(k), cost: Math.max(0, k * emi - b) } }
const noLife = (F) => (F.safe?.terms || []).filter((t) => t.none && t.income > 0)
const lifeGap = (F, { m, n }) => noLife(F).map((t) => ({ k: 'term', bad: true, t: `${n(first(t.name))} has no life cover`, d: `${m(t.income)} a month would stop${t.tp?.needed > 1000 ? `; the family would need about ${m(t.tp.needed)}` : ''}`, to: '/accounts/insurance' }))
const row = (x, tone = x.bad ? 'mid' : 'ok') => [tone, x.t, x.d, x.to]
const loanShare = (F) => (F.r.total.assets > 0 ? F.r.total.owed / F.r.total.assets : 0)

const A = {
  status(F, S) {
    const { m } = S, { r, vs, checks } = F, T = r.total; if (!T.assets) return nothing('status', 'Add your first investment and I can tell you how you are doing.', [['Import mutual funds', '/import'], ['Add an investment', '/investments/all']])
    const ok = [], mid = [], put = (x) => (x.bad ? mid : ok).push(x), g = goalsOf(F)
    if (F.safe) put(emergency(F, S)); if (F.safe) put(health(F, S)); mid.push(...lifeGap(F, S))
    if (g) put({ k: 'goals', bad: g.pct < 0.95, t: `Goals have ${whole(g.pct)} of what they need today`, d: F.goals.todo?.banner ? `They need ${m(F.goals.todo.banner.extraSip)} a month more` : g.pct < 1 ? `${m(g.need - g.has)} short, all goals together` : `${many(g.rows.length, 'goal')} covered, if your SIPs go on`, to: '/goals' })
    else mid.push({ k: 'nogoals', t: 'No goals added yet', d: 'Say what the money is for, and when', to: '/goals' })
    if (vs?.state === 'ok' && vs.byYear) ok.push({ bad: false, t: `Your funds made ${pc(vs.you)} a year`, d: `Nifty 50 made ${pc(vs.n50)} in the same time`, to: '/investments/mutual-funds' })
    if (T.owed > 0) put({ k: 'loans', bad: loanShare(F) > 0.5, t: `Loans are ${whole(loanShare(F))} of what you own`, d: `${m(T.owed)} to pay back`, to: '/accounts/loans' }); else ok.push({ t: 'No loans', d: 'Nothing to pay back', to: '/accounts/loans' })
    const gaps = (checks?.items || []).filter((i) => i.area === 'safety').length, order = ['ef', 'health', 'term', 'goals', 'nogoals', 'loans'], worst = [...mid].sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k)), WEAK = { ef: 'Emergency money is the weak spot.', health: 'Health cover needs a look first.', term: 'Life cover is the biggest gap.', goals: 'Goals need more each month.', nogoals: 'Add your goals to see more.', loans: 'Loans are heavy for what you own.' }
    return { blocks: [{ k: 'say', t: mid.length ? `${ok.length >= mid.length ? 'You are on a good path.' : 'A few things need work.'} ${WEAK[worst[0].k]}` : 'You are in good shape. Nothing needs work today.' },
      { k: 'p', t: `Net worth ${m(T.net)}: you own ${m(T.assets)}${T.owed > 0 ? ` and owe ${m(T.owed)}` : ''}.` },
      { k: 'list', items: [...worst.slice(0, 4).map((x) => row(x, 'mid')), ...(gaps ? [['add', `${many(gaps, 'thing')} only you can add`, 'So your family can find everything', '/accounts/safety?tab=act']] : []), ...ok.slice(0, 4).map((x) => row(x, 'ok'))] }], from: 'your investments, goals, insurance, loans and safety plan', next: ['risk', 'goals', 'spend'] }
  },

  goals(F, { m }) {
    const g = goalsOf(F); if (!g) return nothing('goals', 'You have no goals yet. Add one with its amount and date, and I can tell you if you will reach it.', [['Add a goal', '/goals']])
    const b = F.goals.todo?.banner, short = g.need - g.has, rows = g.rows.map((x) => ({ x, t: x.p.goal.goalName, pct: x.need > 0 ? Math.min(1, x.p.has / x.need) : 1, miss: Math.max(0, x.need - x.p.has) })), covered = rows.filter((x) => x.pct >= 0.99).length
    const eq = g.eqHave - g.eqNeed, debt = g.debtHave - g.debtNeed, tilt = eq > g.need * 0.03 && -debt > g.need * 0.03 ? `Together they have ${m(eq)} more in equity than they want, and ${m(-debt)} less in safe money.` : -eq > g.need * 0.03 && debt > g.need * 0.03 ? `Together they have ${m(debt)} more in safe money than they want, and ${m(-eq)} less in equity.` : ''
    return { blocks: [{ k: 'say', t: short < g.need * 0.01 ? `Yes. All ${many(rows.length, 'goal')} have what they need today, if your SIPs go on.` : `${covered} of ${many(rows.length, 'goal')} ${covered === 1 ? 'is' : 'are'} covered. ${b ? `The rest need ${m(b.extraSip)} a month more.` : `${m(short)} is missing today.`}` },
      { k: 'prog', items: rows.map(({ x, t, pct, miss }) => [t, x.p.goal.goalType === 'Emergency Fund' ? 'Any day' : my(x.p.goal.targetDate), pct, pct >= 0.99 ? 'Covered' : `${m(miss)} short`]) },
      ...(tilt ? [{ k: 'p', t: tilt }] : []), ...(b ? [{ k: 'p', t: `Your SIPs are ${m(b.runningSip)} a month today. To cover every goal: ${m(b.shortBy)} once, or ${m(b.extraSip)} a month more.` }] : [])], from: 'Goals, with your SIPs counted', next: ['risk', 'invest', 'need'], more: [['Open Goals', '/goals']] }
  },

  risk(F, S) {
    const { m, n } = S, { r, funds, stocks, goals, budget } = F, T = r.total; if (!T.assets) return nothing('risk', 'Add your investments first. Then I can look for risks in them.', [['Add an investment', '/investments/all']])
    const eq = num(r.classes.find((c) => c.name === 'Equity')?.value), out = [], fine = [], ef = F.safe ? emergency(F, S) : null, he = F.safe ? health(F, S) : null
    if (ef) (ef.bad ? out : fine).push({ ...ef, w: ef.low ? 1 : 4 }); if (he) (he.bad ? out : fine).push({ ...he, w: 2 }); lifeGap(F, S).forEach((x) => out.push({ ...x, w: 3 }))
    // money for a goal that is near, still in equity: more than its own plan wants
    for (const x of goals?.all?.rows || []) { const d = at(x.p.goal.targetDate), yrs = d ? (d - F.now) / DAY / 365.25 : 99, e = num(x.p.att?.equity); if (!x.p.isRet && x.p.goal.goalType !== 'Emergency Fund' && yrs > 0 && yrs <= 3 && e > x.eq + Math.max(10000, x.need * 0.05)) out.push({ w: 2.5, t: `${x.p.goal.goalName} is near, and part is still in equity`, d: `${m(e)} in equity; its plan wants ${m(x.eq)} by now`, to: '/goals' }) }
    const a = goals?.all; if (a && a.need > 0 && a.eqHave - a.eqNeed > a.need * 0.05) out.push({ w: 5, t: `${m(a.eqHave - a.eqNeed)} more in equity than your goals want`, d: a.debtNeed > a.debtHave ? `Safe money is ${m(a.debtNeed - a.debtHave)} short` : 'They want more safe money', to: '/goals' })
    // one bank: only the insured part is sure to come back
    const banks = new Map(); for (const h of r.holdings) if (h.cat === 'deposits' && !/post office|kvp|nsc|scss|senior citizen|sukanya|corporate|company|nbfc|finance/i.test(`${h.name} ${h.tag}`)) { const b = String(h.name).replace(/\b(fd|rd|fixed|recurring|deposits?|tax saver)\b.*$/i, '').trim() || h.name, k = `${h.who}|${b.toLowerCase()}`, o = banks.get(k) || { b, who: h.who, v: 0 }; o.v += h.value; banks.set(k, o) }
    for (const o of banks.values()) if (o.v > INSURED) out.push({ w: 6, t: `${m(o.v)} in one bank: ${o.b}`, d: `Only ${(S.open || m)(INSURED)} for each person in a bank is insured`, to: '/investments/deposits' })
    const firm = r.holdings.filter((h) => h.cat === 'deposits' && /corporate|company|nbfc|finance|fincorp/i.test(`${h.name} ${h.tag}`)); if (firm.length) out.push({ w: 6.5, t: `${m(sum(firm, (h) => h.value))} in company deposits`, d: 'They are not insured like a bank deposit', to: '/investments/deposits' })
    // too much in one place
    const big = funds.filter((x) => x.value > T.assets * 0.2)[0]; if (big) out.push({ w: 6, t: `${whole(big.value / T.assets)} of your money is in one fund`, d: big.name, to: '/investments/mutual-funds?tab=funds' })
    const houses = new Map(); for (const x of funds) houses.set(x.house, (houses.get(x.house) || 0) + x.value); const mfAll = sum(funds, (x) => x.value), top = [...houses].sort((x, y) => y[1] - x[1])[0]; if (top && funds.length > 3 && top[1] > mfAll * 0.5) out.push({ w: 7, t: `${whole(top[1] / mfAll)} of your funds are with one fund house`, d: String(top[0]).replace(/ mutual fund$/i, ''), to: '/investments/mutual-funds?tab=insights' })
    const st = stocks?.stocks || [], s1 = [...st].sort((x, y) => y.value - x.value)[0]; if (s1 && s1.value > T.assets * 0.1) out.push({ w: 5.5, t: `${whole(s1.value / T.assets)} of your money is in one stock`, d: s1.name, to: '/investments/stocks' })
    if (budget?.t?.income > 0 && budget.t.emiShare > 0.4) out.push({ w: 3.5, t: `EMIs take ${whole(budget.t.emiShare)} of your income`, d: 'Above 40% a bad month is hard to carry', to: '/accounts/loans' }); else if (T.owed > 0 && budget?.t?.income > 0) fine.push({ t: `EMIs take only ${whole(budget.t.emiShare)} of your income`, d: 'Below 40% is comfortable', to: '/accounts/loans' })
    for (const x of (F.news?.mine || []).filter((i) => i.act).slice(0, 1)) out.push({ w: 4.5, t: x.title, d: x.about, to: '/news' })
    if (!big && !(s1 && s1.value > T.assets * 0.1) && funds.length + st.length > 1) fine.push({ t: 'No single fund or stock is too big', d: [funds[0] && `Largest: ${funds[0].name}, ${whole(funds[0].value / T.assets)}`].filter(Boolean).join(''), to: '/investments/all' })
    out.sort((x, y) => x.w - y.w); const lost = eq * FALL
    const WORST = { ef: 'emergency money', health: 'health cover', term: 'life cover' }, w = WORST[out[0]?.k]
    return { blocks: [{ k: 'say', t: out.length ? `${cap(many(out.length, 'thing'))} to look at.${w ? ` The biggest is ${w}.` : ''}` : 'Nothing stands out. Your money is spread well and the basics are covered.' },
      ...(eq > 0 ? [{ k: 'fall', t: `If shares fall ${whole(FALL)}, as in a bad year`, now: [m(T.assets), 1], then: [m(T.assets - lost), (T.assets - lost) / T.assets], d: `You would be down ${m(lost)}, ${whole(lost / T.assets)} of your money. ${whole(eq / T.assets)} of it is in equity.` }] : []),
      { k: 'list', items: [...out.slice(0, 9).map((x) => row(x, 'mid')), ...fine.slice(0, 2).map((x) => row(x, 'ok'))] }], from: 'your investments, goals, insurance, loans and the news', next: ['status', 'cover', 'goals'], n }
  },

  need(F, { m, n }, { amount = 0 } = {}) {
    const N = F.need; if (!N || !(N.usable > 0) && !(N.borrow?.mf > 0) && !(N.borrow?.fd > 0)) return nothing('need', 'I could not find money that can be taken out quickly. EPF, PPF, NPS, gold and property are not counted.', [['Open Need money', '/need-money']])
    if (!(amount > 0)) return { blocks: [{ k: 'say', t: 'How much do you need?' }, { k: 'amounts', items: [100000, 200000, 500000, 1000000].map((v) => [v, m(v)]) }, { k: 'p', t: `Up to ${m(N.usable)} can be taken out in a few days.` }], from: 'Need money', next: [] }
    const plan = N.take(amount), lines = plan.lines.filter((l) => l.take > 0), got = sum(lines, (l) => l.take), EASY = ['cash', 'fd-due', 'liquid'], easy = sum(lines.filter((l) => EASY.includes(l.cls)), (l) => l.take), sold = lines.filter((l) => !EASY.includes(l.cls)), gain = sum(sold, (l) => (l.value > 0 && l.gain > 0 && l.cls !== 'fd-break' ? (l.gain / l.value) * l.take : 0))
    const fd = plan.lines.filter((l) => !(l.take > 0) && l.maturity && at(l.maturity) - F.now <= 62 * DAY && l.value >= amount).sort((a, b) => at(a.maturity) - at(b.maturity))[0], emi = N.emi(amount), cost = emi * 12 - amount, can = num(N.borrow?.mf) + num(N.borrow?.fd), he = F.safe ? health(F, { m, n }) : null
    const ways = []
    if (fd) ways.push([`Wait for ${fd.name}`, `${m(fd.value)} comes back on ${dm(fd.maturity, F.now)}`, m(0)])
    if (got >= amount * 0.999) ways.push([easy >= amount * 0.999 ? `Take it from ${and([...new Set(lines.map((l) => (l.cls === 'liquid' ? 'the liquid fund' : l.cls === 'cash' ? 'savings' : 'an FD that matures')))])}` : easy > 0 ? `${m(easy)} of safe money, then ${many(sold.length, 'more place')}` : `Take a part from ${many(sold.length, 'place')}`, easy >= amount * 0.999 ? 'In your bank in 1 to 2 days' : 'In your bank in 2 to 3 working days', gain > 500 ? `${m(gain)} gain is taxed` : 'Almost no cost'])
    if (can >= amount) ways.push(['Borrow against your funds or FDs', 'Nothing is sold, and the SIPs go on', `About ${m(cost)} in a year`])
    const best = fd ? 0 : ways.length > 1 && gain > 500 && cost < gain * 0.125 ? ways.length - 1 : 0; if (ways[best]) ways[best] = [...ways[best], fd || gain <= 500 ? 'Costs the least' : 'Likely costs the least']
    return { blocks: [{ k: 'say', t: !ways.length ? `${m(amount)} is more than you can take out quickly. The most is ${m(N.usable)}.` : fd ? `${m(amount)} costs nothing if it can wait until ${dm(fd.maturity, F.now)}.` : `You can have ${m(amount)} in ${easy >= amount * 0.999 ? '1 to 2 days' : '2 to 3 working days'}.` },
      ...(ways.length ? [{ k: 'ways', items: ways }] : []), ...(he && !/^No health|renewed\?/.test(he.t) && F.safe.healthCover > 0 ? [{ k: 'p', t: `If it is for a hospital bill, ask your health insurer first: your cover is ${m(F.safe.healthCover)}.` }] : []),
      ...(N.market?.state === 'down' ? [{ k: 'p', t: `Your equity funds are more than ${GOOD_MARKET_BELOW}% below their high, so safe money goes first.` }] : [])], from: 'Need money: the same rules and order', next: ['tax', 'goals'], more: [['See it fund by fund', `/need-money?amount=${amount}`]] }
  },

  invest(F, { m }) {
    const { r } = F, T = r.total; if (!T.assets) return nothing('invest', 'You have no investments in the app yet.', [['Add an investment', '/investments/all']])
    const LOOK = { Equity: '#9b8cf8', Debt: '#60a5fa', Gold: '#f5c04f', 'Real Estate': '#fb923c', Cash: '#94a3b8' }, main = r.classes.filter((c) => c.pct >= 3), rest = 100 - sum(main, (c) => c.pct), c = [...main.map((x) => [x.name === 'Real Estate' ? 'Property' : x.name, x.pct, `${Math.round(x.pct)}%`, LOOK[x.name] || '#64748b']), ...(rest >= 1 ? [['Others', rest, `${Math.round(rest)}%`, '#64748b']] : [])], cats = r.cats.filter((x) => x.value > 0).sort((a, b) => b.value - a.value)
    return { blocks: [{ k: 'say', t: `${m(T.assets)} is invested. ${main[0] ? `${main[0].name === 'Real Estate' ? 'Property' : main[0].name} is the biggest part, ${Math.round(main[0].pct)}%.` : ''}` }, { k: 'flow', of: 'What it is in', items: c },
      { k: 'bars', items: cats.slice(0, 8).map((x) => [x.name, x.value, m(x.value), x.color]) }, { k: 'p', t: `Profit so far: ${T.profit < 0 ? '−' : '+'}${m(Math.abs(T.profit))}${T.pct != null ? ` (${T.profit < 0 ? '−' : '+'}${Math.abs(T.pct).toFixed(1)}%)` : ''}.` }], from: 'all your investments, at today’s value', next: ['risk', 'funds', 'goals'], more: [['Open the full report', '/reports']] }
  },

  funds(F, { m }) {
    const { mf, vs, funds } = F; if (!funds.length) return nothing('funds', 'You have no mutual funds in the app yet.', [['Import them from CAMS', '/import']])
    const ok = vs?.state === 'ok' && vs.byYear, pts = ok ? [['Your funds', vs.you, '#4fd1a1'], ...(vs.pts || []).map((p) => [p.name, p.v, '#64748b'])].sort((a, b) => b[1] - a[1]) : [], behind = funds.filter((x) => x.vs?.ahead != null && x.vs.ahead <= -0.02 && x.value > 1000).sort((a, b) => a.vs.ahead - b.vs.ahead), ahead = funds.filter((x) => x.vs?.ahead != null && x.vs.ahead >= 0.02).sort((a, b) => b.vs.ahead - a.vs.ahead)
    const low = funds.filter((x) => x.below >= 10), off = sum(mf.ports, (q) => q.off.length), list = []
    if (ahead[0]) list.push(['ok', `${many(ahead.length, 'fund')} ahead of the benchmark`, `Most: ${ahead[0].name}, +${(ahead[0].vs.ahead * 100).toFixed(1)} points a year`, '/investments/mutual-funds?tab=funds'])
    if (behind[0]) list.push(['mid', `${many(behind.length, 'fund')} behind the benchmark`, `Most: ${behind[0].name}, ${(behind[0].vs.ahead * 100).toFixed(1).replace('-', '−')} points a year`, '/investments/mutual-funds?tab=funds'])
    if (low.length) list.push(['mid', `${many(low.length, 'fund')} more than 10% below the high`, and([...low.slice(0, 2).map((x) => x.name), ...(low.length > 2 ? [`${low.length - 2} more`] : [])]), '/investments/mutual-funds?tab=insights'])
    if (off) list.push(['mid', `${many(off, 'fund')} moved away from your target`, 'The share is not what you set', '/investments/mutual-funds'])
    return { blocks: [{ k: 'say', t: ok ? `Your funds made ${pc(vs.you)} a year and beat ${vs.beat} of ${vs.of} indexes.` : mf.tot.xirr != null ? `Your funds made ${pc(mf.tot.xirr)} a year (XIRR).` : `Your funds are worth ${m(mf.tot.value)}.` }, ...(pts.length > 1 ? [{ k: 'bars', items: pts.map(([t, v, c]) => [t, Math.max(0, v), pc(v), c]) }, { k: 'p', t: 'Return a year over the same dates.' }] : []),
      ...(list.length ? [{ k: 'list', items: list }] : []), { k: 'p', t: `Worth ${m(mf.tot.value)}, profit ${m(mf.tot.value - mf.tot.moneyIn)}.` }], from: 'Mutual Funds, with the newest NAV', next: ['risk', 'tax', 'invest'], more: [['Rolling returns and overlap', '/investments/mutual-funds?tab=perf']] }
  },

  stocks(F, { m }) {
    const s = F.stocks?.stocks || []; if (!s.length) return nothing('stocks', 'You have no stocks in the app yet.', [['Import your tradebook', '/investments/stocks']])
    const T = F.stocks.tot, p = T.value - T.cost, by = [...s].filter((x) => x.cost > 0).map((x) => ({ x, g: x.value / x.cost - 1 })).sort((a, b) => b.g - a.g), up = by[0], down = by[by.length - 1], list = []
    if (up?.g > 0) list.push(['ok', `Best: ${up.x.name}`, `+${pc(up.g)} since you bought`, '/investments/stocks']); if (down && down !== up && down.g < 0) list.push(['mid', `Weakest: ${down.x.name}`, `−${pc(-down.g)} since you bought`, '/investments/stocks'])
    const low = s.filter((x) => x.below != null && x.below >= 20); if (low.length) list.push(['mid', `${many(low.length, 'stock')} more than 20% below the all-time high`, and(low.slice(0, 2).map((x) => x.name)), '/investments/stocks'])
    return { blocks: [{ k: 'say', t: `${cap(many(s.length, 'stock'))} worth ${m(T.value)}, ${p < 0 ? 'down' : 'up'} ${pc(Math.abs(p / (T.cost || 1)))}.${T.xirr != null ? ` That is ${T.xirr < 0 ? '−' : ''}${pc(Math.abs(T.xirr))} a year.` : ''}` }, { k: 'bars', items: [...s].sort((a, b) => b.value - a.value).slice(0, 8).map((x) => [x.name, x.value, m(x.value), x.value >= x.cost ? '#4fd1a1' : '#f28b9a']) }, { k: 'p', t: 'Green is in profit, red is in loss.' }, ...(list.length ? [{ k: 'list', items: list }] : [])], from: 'Stocks, at the latest price', next: ['risk', 'news', 'tax'], more: [['Open Stocks', '/investments/stocks']] }
  },

  spend(F, { m }) {
    const S = F.spend; if (!S.ready) return S.failed ? nothing('spend', 'Your spending could not be loaded. Please try again in a while.') : { ...nothing('spend', 'Reading your spending…'), wait: true }
    if (!S.list.length) return nothing('spend', 'Import a bank or card statement, and I can show where the money goes.', [['Import a statement', '/accounts/import-statement']])
    // the last whole month that has entries
    const now = F.now, has = new Set(S.list.map((e) => e.date.slice(0, 7))); let k = addMonth(thisMonth(now), -1); for (let i = 0; i < 24 && !has.has(k); i++) k = addMonth(k, -1); if (!has.has(k)) k = [...has].sort().pop()
    const v = periodView(S.list, { from: monthStart(k), to: monthEnd(k) }, now), name = monthName(k).replace(` ${now.getFullYear()}`, ''), inn = v.moneyIn, spare = Math.max(0, v.left), all = Math.max(1, v.spent + Math.max(0, v.invested) + spare), once = [...new Map(v.rows.filter((e) => e.one).sort((a, b) => a.amount - b.amount).map((e) => [e.name, e])).keys()]
    const cats = v.cats.filter((c) => c.total > 0), top = cats.slice(0, 6), rest = sum(cats.slice(6), (c) => c.total), big = [...cats].filter((c) => c.last > 0 && c.total - c.last > Math.max(2000, c.last * 0.25)).sort((a, b) => b.total - b.last - (a.total - a.last))[0]
    return { blocks: [{ k: 'say', t: `${m(v.spent)} went out in ${name}.${v.oneOff > v.spent * 0.1 ? ` ${m(v.oneOff)} of it was one-time${once.length ? `: ${and(once.slice(0, 2))}` : ''}.` : ''}` },
      ...(inn > 0 ? [{ k: 'flow', of: `${m(inn)} came in`, items: [['Spent', v.spent / all, m(v.spent), '#fb923c'], ['Invested', Math.max(0, v.invested) / all, m(Math.max(0, v.invested)), '#4fd1a1'], ['Left', spare / all, m(spare), '#7cb4ff']].filter((x) => x[1] > 0.004) }] : []),
      { k: 'bars', items: [...top.map((c) => [c.name, c.total, m(c.total), c.color || catOf(c.key).color]), ...(rest > 0 ? [['All others', rest, m(rest), '#94a3b8']] : [])] }, ...(v.oneOff > v.spent * 0.1 ? [{ k: 'p', t: `A normal month costs about ${m(v.regular)}.` }] : []), ...(big ? [{ k: 'p', t: `${big.name} was ${m(big.total - big.last)} more than the month before.` }] : [])], from: `your bank and card statements, ${monthName(k)}`, next: ['status', 'goals', 'loans'], more: [['See every payment', '/accounts/budget?tab=spending']] }
  },

  cover(F, S) {
    const { m, n } = S; if (!F.safe) return { ...nothing('cover', 'Looking at your family’s cover…'), wait: true }
    const list = [], he = health(F, S), ef = emergency(F, S), life = (F.safe.terms || []).filter((t) => !t.none), gap = lifeGap(F, S), items = F.checks?.items || [], gaps = items.filter((i) => i.area === 'safety').length
    for (const t of life) { const need = num(t.tp?.needed), c = sum(t.ps || [], (p) => p.sumAssured); list.push([need > c ? 'mid' : 'ok', `${n(first(t.name))}: ${m(c)} life cover`, need > 0 ? `The family would need about ${m(need)}` : 'Enough for the family', '/accounts/insurance']) }
    gap.forEach((x) => list.push(row(x, 'mid'))); list.push(row(he)); list.push(row(ef)); if (gaps) list.push(['add', `${many(gaps, 'thing')} only you can add`, 'Papers, places and people your family must find', '/accounts/safety?tab=act'])
    const next = (F.r.policies || []).filter((p) => p.due && !p.paidUp && at(p.due) >= F.now).sort((a, b) => at(a.due) - at(b.due))[0], bad = list.filter((x) => x[0] === 'mid').length
    return { blocks: [{ k: 'say', t: `Your family is ${F.checks?.pct ?? 0}% protected.${bad ? ` ${cap(many(bad, 'gap'))} to close.` : ' The main covers are in place.'}` }, { k: 'list', items: list.sort((a, b) => ['mid', 'add', 'ok'].indexOf(a[0]) - ['mid', 'add', 'ok'].indexOf(b[0])) }, ...(next ? [{ k: 'p', t: `Next premium: ${next.name}, ${m(next.premium)} on ${dm(next.due, F.now)}.` }] : [])], from: 'Insurance, Goals and the Safety plan', next: ['risk', 'status', 'need'], more: [['Open the Safety plan', '/accounts/safety']] }
  },

  loans(F, { m }) {
    const L = F.r.loans || [], T = F.r.total; if (!L.length) return nothing('loans', 'You have no loans in the app.', [['Add a loan', '/accounts/loans']])
    // the months left and the interest still to pay, from what is owed, the rate and the EMI
    const ends = loanEnds
    const rows = L.map((l) => ({ l, e: l.rate > 0 && l.emi > 0 ? ends(l.value, l.rate, l.emi) : null })), dear = rows.filter((x) => x.e).sort((a, b) => b.l.rate - a.l.rate)[0], more = dear ? Math.max(1000, Math.round((dear.l.emi * 0.1) / 1000) * 1000) : 0, fast = dear ? ends(dear.l.value, dear.l.rate, dear.l.emi + more) : null, t = F.budget?.t, when = (k) => my(new Date(F.now.getFullYear(), F.now.getMonth() + k, 1))
    return { blocks: [{ k: 'say', t: `You owe ${m(T.owed)}.${t?.income > 0 && T.emi > 0 ? ` EMIs take ${whole(t.emiShare)} of your income.` : T.emi > 0 ? ` EMIs are ${m(T.emi)} a month.` : ''}` },
      { k: 'list', items: rows.map(({ l, e }) => [l.rate >= 12 || (l.rate > 0 && l.emi > 0 && !e) ? 'mid' : 'ok', `${l.name}${l.sub ? `, ${l.sub}` : ''}: ${m(l.value)}`, [l.rate ? `${l.rate}%` : '', l.emi ? `EMI ${m(l.emi)}` : '', e ? `ends ${when(e.k)}` : '', e ? `${m(e.cost)} interest to go` : ''].filter(Boolean).join(' · ') || 'Add its rate and EMI to see more', '/accounts/loans']) },
      ...(fast && dear.e.k - fast.k > 1 ? [{ k: 'p', t: `Paying ${m(more)} a month more on the ${dear.l.name.toLowerCase()} ends it ${many(dear.e.k - fast.k, 'month')} sooner and saves about ${m(dear.e.cost - fast.cost)} of interest.` }] : [])], from: 'Loans, with today’s balance and rate', next: ['status', 'spend', 'risk'], more: [['Open Loans', '/accounts/loans']] }
  },

  tax(F, { m, n, open = m }) {
    const X = F.tax, P = (X?.people || []).filter((p) => p.long + p.short > 500); if (!P.length) return nothing('tax', F.funds.length ? 'Your equity funds have no gain to tax today.' : 'You have no mutual funds in the app yet.')
    const long = sum(P, (p) => p.long), short = sum(P, (p) => p.short), end = new Date(X.from.getFullYear() + 1, 2, 31)
    return { blocks: [{ k: 'say', t: `Nothing is due until you sell. Your equity funds have ${m(long + short)} of gain today.` },
      { k: 'list', items: P.map((p) => [p.all > 0 ? 'mid' : 'ok', `${n(first(p.name)) || 'No name'}: ${m(p.long + p.short)} gain`, p.all > 0 ? `If everything is sold today, the tax is about ${m(p.all)}` : 'No tax, even if everything is sold today', '/investments/mutual-funds']) },
      { k: 'p', t: `Each person can take ${open(X.free)} of gain from units held over a year without tax, every financial year. This year ends on ${dm(end, F.now)}.` }, ...(F.harvest || []).filter((p) => p.plan.rows.length).slice(0, 4).map((p) => ({ k: 'p', t: `${n(first(p.name)) || 'No name'} can still take ${m(p.plan.gain)} of it: sell ${p.plan.rows.map((r) => `${m(r.amount)} of ${r.p.name}`).join(' and ')}, and buy the same back.` })), ...(X.booked ? [{ k: 'p', t: `Booked from funds since 1 April: ${X.booked < 0 ? '−' : ''}${m(Math.abs(X.booked))}.` }] : []),
      { k: 'p', t: 'Over a year: 12.5% above that limit. Under a year: 20%. Debt funds, gold, stocks and cess are not in this figure.' }], from: 'your mutual fund purchases, oldest units first', next: ['need', 'funds'], more: [['Open Tax harvesting', '/tax-harvesting']] }
  },

  retire(F, { m, n }) {
    const x = (F.goals?.all?.rows || []).find((q) => q.p.isRet); if (!x) return nothing('retire', 'You have no retirement goal yet. Add it with the month you want to stop working, and I can tell you if the money lasts.', [['Add a retirement goal', '/goals']])
    const g = x.p.goal, R = F.retire?.(x.p) || {}, d = at(g.targetDate), pct = x.need > 0 ? Math.min(1, x.p.has / x.need) : 1, ok = pct >= 0.99, lock = num(x.p.locked), who = first(g.familyMemberName)
    return { blocks: [{ k: 'say', t: R.retired ? `You are retired. ${R.years ? `At ${m(R.pay)} a month, the money lasts about ${R.years >= 60 ? '60 years or more' : many(R.years, 'year')}.` : ''}` : ok ? `Yes, it is on track.${R.pay > 0 ? ` From ${my(d)} it can pay about ${m(R.pay)} a month${R.years ? `, for about ${R.years >= 60 ? '60 years or more' : many(R.years, 'year')}` : ''}.` : ''}` : `Not yet. It has ${whole(pct)} of what it needs today.` },
      { k: 'prog', items: [[g.goalName, my(d), pct, ok ? 'On track' : `${m(x.need - x.p.has)} short`]] }, ...(R.pay > 0 && R.today > 0 && !R.retired ? [{ k: 'p', t: `That is ${m(R.today)} a month in today’s money. Prices are taken to rise ${pc(R.rise, 0)} a year.` }] : []), ...(R.untilAge ? [{ k: 'p', t: `${who ? n(who) : 'You'} would be about ${R.untilAge} then. The plan counts until ${R.plan}.` }] : []),
      { k: 'p', t: `It needs ${m(x.p.target)} on that day. Today ${m(x.p.has)} is kept for it${lock > 0 ? `, ${m(lock)} of it in EPF, PPF or NPS` : ''}.` }, ...(!ok && F.goals.todo?.banner ? [{ k: 'p', t: `All your goals together need ${m(F.goals.todo.banner.extraSip)} a month more.` }] : [])], from: 'your retirement goal, with your SIPs counted and about 8% a year after you stop working', next: ['goals', 'risk', 'invest'], more: [['Open Goals', '/goals']] }
  },

  due(F, { m }) {
    const all = F.due?.everyone || []; if (F.due && !F.due.ready) return { ...nothing('due', 'Looking at your dates…'), wait: true }
    if (!all.length) return nothing('due', 'No dates yet. Add a policy, a deposit or a loan with its dates, and they come here by themselves.', [['Open Reminders', '/reminders']])
    const soon = all.filter((d) => d.days <= 60), L = (soon.length ? soon : all.slice(0, 3)).slice(0, 7), out = sum(soon.filter((d) => d.flow === 'out'), (d) => d.amount), inn = sum(soon.filter((d) => d.flow === 'in'), (d) => d.amount), late = soon.filter((d) => d.days < 0).length
    return { blocks: [{ k: 'say', t: soon.length ? `${cap(many(soon.length, 'date'))} in the next 60 days.${late ? ` ${late === 1 ? 'One is' : `${late} are`} late.` : ''}` : 'Nothing in the next 60 days. These come next.' },
      { k: 'list', items: L.map((d) => [d.days <= 15 && d.flow !== 'in' ? 'mid' : 'ok', d.title, [d.days < 0 ? `${many(-d.days, 'day')} late` : d.days === 0 ? 'Today' : `${dm(d.date, F.now)}, in ${many(d.days, 'day')}`, d.amount > 0 ? m(d.amount) : '', d.sub].filter(Boolean).join(' · '), d.to || '/reminders']) }, ...(out > 0 || inn > 0 ? [{ k: 'p', t: [out > 0 ? `To pay: ${m(out)}.` : '', inn > 0 ? `Coming in: ${m(inn)}.` : ''].filter(Boolean).join(' ') }] : []), ...(F.due.missing?.length ? [{ k: 'p', t: `${cap(many(F.due.missing.length, 'date'))} ${F.due.missing.length === 1 ? 'is' : 'are'} still missing. Add ${F.due.missing.length === 1 ? 'it' : 'them'} in Reminders.` }] : [])], from: 'Reminders: policies, loans, deposits, bonds and your own dates', next: ['cover', 'loans'], more: [['Open the calendar', '/reminders?tab=calendar']] }
  },

  family(F, { m, n }) {
    const P = F.r.persons || [], T = F.r.total, by = F.r.statement?.totals?.net?.by || {}; if (!T.assets) return nothing('family', 'Add your investments first. Then I can show who has what.', [['Add an investment', '/investments/all']])
    const L = [...P].sort((a, b) => b.value - a.value), COL = ['#9b8cf8', '#4fd1a1', '#fb923c', '#7cb4ff', '#f472b6', '#fcd34d'], name = (p) => (p.id === '-' || /no name/i.test(p.name) ? 'No name given' : n(p.first)), gaps = (F.checks?.items || []).filter((i) => i.area === 'safety').length
    return { blocks: [{ k: 'say', t: L.length > 1 ? `${name(L[0])} has ${whole(L[0].value / T.assets)} of the family’s ${m(T.assets)}.` : `All ${m(T.assets)} is in the name of ${name(L[0])}.` }, { k: 'bars', items: L.map((p, i) => [name(p), p.value, m(p.value), COL[i % COL.length]]) },
      ...(T.owed > 0 ? [{ k: 'p', t: `After loans: ${and(L.map((p) => `${name(p)} ${m(num(by[p.id]))}`))}.` }] : []), ...(gaps ? [{ k: 'list', items: [['add', `${many(gaps, 'thing')} only you can add`, 'So everyone can find it if they must', '/accounts/safety?tab=act']] }] : [])], from: 'your investments, each in its owner’s name', next: ['status', 'cover', 'invest'], more: [['Side by side in Reports', '/reports?show=net']] }
  },

  learn(F, S, { word } = {}) {
    const w = LEARN.find((x) => x.key === word); if (!w) return { blocks: [{ k: 'say', t: 'Pick a word, or type “What is …”.' }, { k: 'words', items: LEARN.map((x) => [x.key, x.name]) }], from: '', next: ['status', 'risk'] }
    const own = w.own?.(F, S); return { q: `What is ${w.name}?`, blocks: [{ k: 'say', t: w.t }, ...(own ? [{ k: 'p', t: own }] : []), { k: 'words', items: LEARN.filter((x) => x.key !== w.key && x.go === w.go).slice(0, 4).map((x) => [x.key, x.name]) }].filter((b) => b.k !== 'words' || b.items.length), from: '', next: [w.go, 'learn'] }
  },

  news(F) {
    const N = F.news; if (!N?.ready) return N?.failed ? nothing('news', 'The news could not be loaded. Please try again in a while.') : { ...nothing('news', 'Looking for news…'), wait: true }
    const L = N.mine || []; if (!L.length) return { ...nothing('news', 'Nothing about what you hold in the last 90 days.', [['See all news', '/news?tab=all']]), from: 'the releases of SEBI and RBI', next: ['risk', 'stocks'] }
    return { blocks: [{ k: 'say', t: `${cap(many(L.length, 'item'))} about what you hold.` }, { k: 'list', items: L.slice(0, 5).map((x) => [x.act ? 'mid' : 'ok', x.title, `${x.about} · ${x.by}, ${dm(x.on, F.now)}`, '/news']) }], from: 'the releases of SEBI and RBI', next: ['risk', 'stocks'], more: [['Read them', '/news']] }
  },
}

// ── a fund, a stock, a shop or a kind of spending, asked for by its name ──
const PLAIN = new Set('the and how much many did does our your mine has have had was were what which when where who why this that last year years month months week today now money rupees spend spent spending expense expenses paid pay cost fund funds mutual stock stocks share shares invest invested investment investments doing perform performance return returns value worth profit loss total about with from for per all any show tell give list bank ltd limited india indian growth direct regular plan option scheme company services industries cap equity debt hybrid index insurance loan home large mid small flexi multi asset short term'.split(' '))
export const parts = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !PLAIN.has(w))
/** what a typed question names: { type: fund | stock | shop | cat, ids }, or null. Words in it (fund, share, spent) say which of them is meant */
export function named(F, text) {
  if (!F?.loaded) return null
  const t = String(text || '').toLowerCase(), said = new Set(parts(t)); if (!said.size && !/eating|grocer|fuel|shopping|health|trip/.test(t)) return null
  const spent = /\bspen[dt]|paid|\bpay\b|bill|expens|order/.test(t), fund = /\bfunds?\b|\bnav\b|\bsips?\b/.test(t), stock = /\bstocks?\b|\bshares?\b/.test(t), score = (name) => { const w = parts(name); return w.filter((x) => said.has(x)).length }
  const shops = new Map(); for (const e of F.spend?.list || []) if (catOf(e.cat).is === 'out' && e.name) shops.set(e.name, (shops.get(e.name) || 0) + Math.abs(num(e.amount)))
  const cats = new Map(); for (const e of F.spend?.list || []) { const c = catOf(e.cat); if (c.is === 'out') cats.set(c.key, c) }
  const all = [...(stock || spent ? [] : F.funds || []).map((x) => ({ type: 'fund', id: x.code, s: score(x.name), v: x.value })), ...(fund || spent ? [] : F.stocks?.stocks || []).map((x) => ({ type: 'stock', id: x.code, s: Math.max(score(x.name), said.has(String(x.code).split(':').pop().toLowerCase()) ? 2 : 0), v: x.value })),
    ...(fund || stock ? [] : [...shops]).map(([name, v]) => ({ type: 'shop', id: name, s: score(name) + (spent && score(name) ? 1 : 0), v }))].filter((x) => x.s > 0)
  const top = Math.max(0, ...all.map((x) => x.s)), hit = all.filter((x) => x.s === top).sort((a, b) => b.v - a.v)
  if (hit.length) { const type = hit[0].type; return { type, ids: hit.filter((x) => x.type === type).slice(0, 6).map((x) => x.id) } }
  const c = [...cats.values()].find((x) => String(x.name).toLowerCase().split(/[^a-z]+/).some((w) => w.length > 3 && t.includes(w) && !['loan', 'home', 'paid'].includes(w))); return c ? { type: 'cat', ids: [c.key] } : null
}
/** a typed question → what to ask the app: { key, amount, word, find }, or null */
export function understand(text, F) { const k = topicOf(text); if (k?.key === 'need' || (k?.key === 'learn' && !k.guess)) return k; const find = named(F, text); return find ? { key: 'find', find } : k }

const pts = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v * 100).toFixed(1)}`
function found(F, { m }, { type, ids }) {
  const T = F.r.total.assets || 1
  if (type === 'fund' || type === 'stock') {
    const pool = type === 'fund' ? F.funds.map((x) => ({ id: x.code, name: x.name, value: x.value, cost: x.cost, xirr: x.xirr, ahead: x.vs?.ahead ?? null, below: x.below, to: `/investments/mutual-funds?fund=${x.code}` })) : F.stocks.stocks.map((x) => ({ id: x.code, name: x.name, value: x.value, cost: x.cost, xirr: x.xirr, ahead: x.vs?.ahead ?? null, below: x.below, to: '/investments/stocks' })), L = ids.map((id) => pool.find((x) => x.id === id)).filter(Boolean)
    if (L.length > 1) return { blocks: [{ k: 'say', t: `${cap(many(L.length, type))} with that name, worth ${m(sum(L, (x) => x.value))}.` }, { k: 'list', items: L.map((x) => [x.value >= x.cost ? 'ok' : 'mid', x.name, `${m(x.value)}, ${x.value >= x.cost ? 'up' : 'down'} ${pc(Math.abs(x.value / (x.cost || 1) - 1))}${x.xirr != null ? `, ${pc(x.xirr)} a year` : ''}`, x.to]) }], from: type === 'fund' ? 'Mutual Funds' : 'Stocks', next: [type === 'fund' ? 'funds' : 'stocks', 'risk'] }
    const x = L[0], g = x.value / (x.cost || 1) - 1, rows = []; if (!x) return null
    if (x.xirr != null) rows.push([x.ahead != null && x.ahead < -0.02 ? 'mid' : 'ok', `${pc(x.xirr)} a year (XIRR)`, x.ahead != null ? `${pts(x.ahead)} points against its benchmark` : 'Counting the date of every payment'])
    if (x.below != null) rows.push([x.below >= 10 ? 'mid' : 'ok', x.below < 0.05 ? 'At its all-time high' : `${x.below.toFixed(1)}% below its all-time high`, x.below >= 10 ? 'Being below the high is normal; how long matters more' : '']); rows.push([x.value > T * 0.2 ? 'mid' : 'ok', `${pc(x.value / T)} of your money`, x.value > T * 0.2 ? 'A big part for one place' : ''])
    return { blocks: [{ k: 'say', t: `${x.name}: ${m(x.value)}, ${g < 0 ? 'down' : 'up'} ${pc(Math.abs(g))}.` }, { k: 'p', t: `You put in ${m(x.cost)}. ${g < 0 ? 'Loss' : 'Profit'} ${m(Math.abs(x.value - x.cost))}.` }, { k: 'list', items: rows }], from: type === 'fund' ? 'Mutual Funds, with the newest NAV' : 'Stocks, at the latest price', next: [type === 'fund' ? 'funds' : 'stocks', 'risk', 'tax'], more: [['Open it', x.to]] }
  }
  // spending: a shop (or several with the name), or a kind: the last six months
  const mine = F.spend.list.filter((e) => (type === 'cat' ? e.cat === ids[0] : ids.includes(e.name)) && catOf(e.cat).is === 'out'), name = type === 'cat' ? catOf(ids[0]).name : ids.length === 1 ? ids[0] : `${ids.length} places with that name`, now = F.now, last = Array.from({ length: 6 }, (_, i) => addMonth(thisMonth(now), i - 5)), of = (k) => -sum(mine.filter((e) => e.date.startsWith(k)), (e) => e.amount)
  const B = last.map((k) => [monthName(k, true).replace(/ \d+$/, ''), Math.max(0, of(k)), m(Math.max(0, of(k))), type === 'cat' ? catOf(ids[0]).color || '#fb923c' : '#fb923c']), all = -sum(mine, (e) => e.amount), from = mine.reduce((a, e) => (e.date < a ? e.date : a), '9999'), full = last.slice(0, 5).map(of).filter((v) => v > 0)
  return { blocks: [{ k: 'say', t: `${name}: ${m(all)} since ${monthName(from.slice(0, 7), true)}, in ${many(mine.length, 'payment')}.` }, { k: 'bars', items: B }, ...(full.length > 1 ? [{ k: 'p', t: `About ${m(sum(full, (v) => v) / full.length)} a month.` }] : [])], from: 'your bank and card statements', next: ['spend', 'status'], more: [['See every payment', '/accounts/budget?tab=spending']] }
}

/**
 * For someone who does not know what to ask: the questions their own data raises today, the most important first, one for each topic.
 * Returns [{ key, word, q, why }], three at most.
 */
export function suggest(F, S) {
  const { m, n } = S; if (!F?.loaded) return []
  const out = [], put = (w, key, q, why, x) => out.push({ w, key, q, why, ...x }), T = F.r.total, ef = F.safe ? emergency(F, S) : null, he = F.safe ? health(F, S) : null, gap = F.safe ? noLife(F)[0] : null, g = goalsOf(F), ban = F.goals?.todo?.banner
  if (!T.assets && !T.owed && !(F.r.policies || []).length) return [{ key: 'learn', q: 'What do these money words mean?', why: 'SIP, XIRR, emergency fund and more' }]
  if (he && !F.safe.healthCover) put(1, 'cover', 'What if someone goes to hospital?', 'No health cover in the app'); else if (he?.days != null) put(he.days <= 15 ? 0.5 : 2.5, 'due', he.days < 0 ? 'Is our health cover renewed?' : 'What is due soon?', he.days < 0 ? he.d : he.t)
  if (gap) put(1.5, 'cover', `What if something happens to ${n(first(gap.name))}?`, `${m(gap.income)} a month would stop`)
  if (ef?.bad) put(ef.low ? 2 : 4, 'learn', 'How much emergency money do we need?', ef.has != null ? `You have ${m(ef.has)}` : 'None set aside yet', { word: 'ef', look: 'need' })
  const act = (F.news?.mine || []).find((x) => x.act && F.now - at(x.on) < 30 * DAY); if (act) put(2.2, 'news', 'Is there news about what we hold?', act.title)
  if (!g) put(3, 'goals', 'What is our money for?', 'No goals added yet'); else if (ban) put(3, 'goals', 'How do we reach all our goals?', `${m(ban.extraSip)} a month more is needed`); else if (g.pct < 0.95) put(3.5, 'goals', 'Will we reach our goals?', `They have ${whole(g.pct)} of what they need`)
  const eq = num(F.r.classes.find((c) => c.name === 'Equity')?.value); if (T.assets > 0) put(eq / T.assets > 0.6 ? 3.2 : 5, 'risk', 'What could go wrong with our money?', eq > 0 ? `${whole(eq / T.assets)} is in equity` : 'A look at every weak spot')
  const behind = (F.funds || []).filter((x) => x.vs?.ahead <= -0.02 && x.value > 1000); if (behind.length) put(4.5, 'funds', 'Which funds are behind?', `${many(behind.length, 'fund')} below the benchmark`)
  if (F.spend?.list?.length) put(5.5, 'spend', 'Where does our money go?', 'From your bank and card statements'); if (T.owed > 0) put(6, 'loans', 'Can we finish our loans sooner?', `${m(T.owed)} to pay back`); if (F.funds?.length || F.stocks?.stocks?.length) put(7, 'tax', 'What is the tax if we sell our funds?', 'Before you take money out')
  const seen = new Set(); return out.sort((a, b) => a.w - b.w).filter((x) => !seen.has(x.key) && seen.add(x.key)).slice(0, 3).map(({ w, ...x }) => x)   // eslint-disable-line no-unused-vars
}

/** the answer to one topic. say: { m, n }; x: { amount } for Need money, { word } for General */
export function answer(key, F, say, x = {}) {
  if (!F?.loaded) return { q: KEYS[key]?.q || '', blocks: [{ k: 'say', t: 'Reading your data…' }], from: '', next: [], wait: true }
  if (key === 'find') return { q: '', more: [], ...(found(F, say, x.find) || nothing('status', 'I could not find that in your data.')) }
  const a = A[key](F, say, x); return { q: x.amount > 0 && key === 'need' ? `I need ${say.m(x.amount)}` : KEYS[key].q, more: [], ...a }
}
