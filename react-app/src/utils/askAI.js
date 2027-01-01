// Ask AI with Google's Gemini: what leaves the app for one question, and how the answer comes back.
// Out: the question and the facts, with every rupee amount, every name of the family and every private word (a bank, a lender, an insurer, a shop, a
// person who was paid) written as a code: [A1], [P1], [N1]. Names of funds, stocks and goals, percentages and dates go as they are.
// Back: the codes become the real amounts and names on this screen, before anything is shown. A line with a code nobody knows is left out.
// Nothing is sent when the last check (leaks) still finds a name, a rupee amount or the number of an account.
import { catOf, monthName, periodView, thisMonth, addMonth, monthStart, monthEnd } from './spending.js'
import { amountIn, answer, loanEnds, parts } from './ask.js'

const num = (v) => Number(v) || 0, sum = (l, f) => l.reduce((s, x) => s + num(f(x)), 0), DAY = 864e5, MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const at = (v) => { if (v == null || v === '') return null; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v)); const d = v instanceof Date ? v : m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v); return Number.isNaN(d.getTime()) ? null : d }
const my = (v) => { const d = at(v); return d ? `${MON[d.getMonth()]} ${d.getFullYear()}` : '' }, trim = (x, d = 1) => x.toFixed(d).replace(/\.0+$/, ''), pc = (v) => `${trim(v * 100)}%`, sg = (v) => `${v < 0 ? '-' : '+'}${trim(Math.abs(v * 100))}`
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), word = (w) => new RegExp(`(^|[^\\p{L}\\p{N}])${esc(w)}(?=$|[^\\p{L}\\p{N}])`, 'giu')

// ── the codes ──
const COMMON = new Set('a an and are as at be by can do for from has have he her his how i in is it me my no not of on or our she so the them they this to us was we what when who will with you your self son wife'.split(' '))
// words of money and the home: never hidden, even when a payment or a deposit is called so
const PLAIN = new Set('bank savings saving account cash gold silver rent salary food fuel petrol school fees fee medical medicine hospital doctor insurance loan home car bike education personal emi sip tax card shopping travel groceries grocery electricity water gas milk maid mobile internet recharge vegetables gym movie interest refund dividend transfer other others property land flat house plot fd rd ppf epf nps deposit deposits bond bonds fund funds stock stocks goal policy term health life premium bill bills gift family business freelance pension marriage wedding vacation trip holiday retirement emergency college'.split(' '))
// what a shop is called besides its own name: these words alone point to nobody
const SHOP = new Set('store stores shop shops super market mart bazaar online pharmacy chemist clinic hotel restaurant cafe coffee foods kitchen bakery fresh daily city national indian station centre center payment payments recharge order orders retail trading enterprises private public world digital pay upi card cards account monthly annual society apartment club academy classes tuition driver cook cleaning laundry salon wash service company home house main road new old good best first from with this that your have'.split(' '))
// words of the facts themselves, and the months: a person called June must not stop every question
const FACTS = new Set('january february march april june july august september october november december jan feb mar apr may jun jul aug sep oct nov dec all money owns owes net worth split kind profit loss far person people mutual name type share return year points benchmark below high together sips month dates gain since bought goals today needs track covered equity plan cover every once started prices rising income living costs premiums emis invested left spending statements amount before came spent time loans still owed rate months safety lasts small need earns nothing would about done things add policies next date paid until days late gains financial under cess sold taken few news held sizes question facts answer worked exactly earlier chat asked said good look debt hybrid real estate adult child keeps records nobody named index large mid small cap flexi none'.split(' '))
const MAIL = /[\w.+-]{2,}@[\w.-]{2,}/g, PAN = /\b[A-Z]{5}\d{4}[A-Z]\b/gi, LONG = /\d(?:[ -]?\d){8,}/g, YEAR = /^(19|20)\d{2}$/
const RUPEE = /(?:₹|\brs\.?|\binr)\s*\d[\d,]*(?:\.\d+)?\s*(?:crores?|cr|lakhs?|lacs?|l|thousand|k)?\b|\b\d[\d,]*(?:\.\d+)?\s*(?:crores?|cr|lakhs?|lacs?|thousand|k|l)\b|\b\d{1,3}(?:,\d{2,3})+\b|\b\d{4,8}\b/gi

/** Keeps the codes of one chat: the same amount or name has the same code from the first question to the last. */
export function coder() {
  const A = [], aOf = new Map(), plain = new Set(), P = [], N = [], nOf = new Map(), pub = new Set(); let names = [], quiet = []
  const a = (v) => { const k = Math.round(Math.abs(num(v))); if (!aOf.has(k)) { aOf.set(k, A.length); A.push(k) } return `[A${aOf.get(k) + 1}]` }
  /** the same, without a size next to all the money: a cover is a round figure and a tax has a known limit in it, so their size would say how much the rest is */
  const a0 = (v) => { const k = Math.round(Math.abs(num(v))); if (!aOf.has(k)) plain.add(k); return a(v) }
  const hide = (w) => { const t = String(w ?? '').trim(); if (!t) return ''; const k = t.toLowerCase(); if (!nOf.has(k)) { nOf.set(k, N.length); N.push(t) } return `[N${nOf.get(k) + 1}]` }
  const p = (name) => { const t = String(name || '').trim().toLowerCase(), i = P.findIndex((x) => x.full.toLowerCase() === t || x.first.toLowerCase() === t); return i < 0 ? (t ? hide(name) : 'nobody named') : `[P${i + 1}]` }
  /** the family, and the private words in its records, as they are today */
  const sync = (F) => {
    for (const x of F.people || []) { const full = String(x.name || '').trim(); if (!full) continue; const o = P.find((q) => q.id === x.id), y = { id: x.id, full, first: full.split(/\s+/)[0], rel: x.rel, kid: x.kid }; if (o) Object.assign(o, y); else P.push(y) }
    const part = new Map(); P.forEach((x, i) => x.full.split(/[\s.]+/).forEach((w, j) => { const k = w.toLowerCase(); if ((w.length > 2 || (j === 0 && w.length === 2)) && !COMMON.has(k) && !PLAIN.has(k) && !FACTS.has(k)) part.set(k, [...(part.get(k) || []), i]) }))
    names = [...P.map((x, i) => [x.full, () => `[P${i + 1}]`]), ...[...part].map(([k, who]) => [k, () => (new Set(who).size === 1 ? `[P${who[0] + 1}]` : hide(k[0].toUpperCase() + k.slice(1)))])].sort((x, y) => y[0].length - x[0].length).map(([w, c]) => [word(w), c, w.toLowerCase()])
    for (const x of [...(F.funds || []), ...(F.stocks?.stocks || [])]) if (x.name) pub.add(String(x.name))
    const bare = (s) => String(s || '').replace(/\b(fd|rd|fixed|recurring|deposits?|tax saver)\b.*$/i, '').trim(), W = new Set(), put = (s) => { const t = String(s || '').trim(); if (t.length > 2 && !PLAIN.has(t.toLowerCase()) && !t.toLowerCase().split(/\s+/).every((w) => PLAIN.has(w))) W.add(t) }
    for (const l of F.r?.loans || []) put(l.sub); for (const q of F.r?.policies || []) { put(q.company); put(q.name) } for (const b of F.banks || []) put(b.bankName)
    for (const h of F.r?.holdings || []) if (!['mf', 'stocks'].includes(h.cat)) { put(h.name); put(bare(h.name)) } for (const e of F.spend?.list || []) { put(e.name); for (const w of parts(e.name)) if (w.length > 3 && !/\d/.test(w) && !SHOP.has(w) && !PLAIN.has(w) && !catOf(e.cat).name?.toLowerCase().includes(w)) W.add(w[0].toUpperCase() + w.slice(1)) }
    quiet = [...W].filter((w) => !pub.has(w)).sort((x, y) => y.length - x.length).map((w) => [w, w.toLowerCase()])
  }
  const swap = (t, list) => { let low = t.toLowerCase(); for (const [re, code, w] of list) if (low.includes(w)) { t = t.replace(re, (_, b) => `${b}${code()}`); low = t.toLowerCase() } return t }
  /** any text → the same text with its private parts as codes. Names of funds and stocks stay, and in the app's own text (own) the limits everyone knows. */
  const clean = (s, own = false) => {
    let t = String(s ?? '').normalize('NFKC'); const kept = []; if (own) t = t.replace(PUBLIC, (x) => `\u0001${kept.push(x) - 1}\u0002`)
    for (const w of [...pub].sort((x, y) => y.length - x.length)) if (t.includes(w)) t = t.split(w).join(`\u0001${kept.push(w) - 1}\u0002`)
    t = t.replace(MAIL, (x) => hide(x)).replace(PAN, (x) => hide(x)); t = swap(t, names); const low = t.toLowerCase(); t = swap(t, quiet.filter(([, w]) => low.includes(w)).map(([w, k]) => [word(w), () => hide(w), k]))
    t = t.replace(RUPEE, (x) => { const d = x.replace(/,/g, ''); if (YEAR.test(d)) return x; const v = amountIn(x) || num(d); return v > 0 ? a(v) : x }).replace(LONG, (x) => hide(x))
    // eslint-disable-next-line no-control-regex
    return t.replace(/\u0001(\d+)\u0002/g, (_, i) => kept[+i]).trim()
  }
  /** what is still private in a text, in words: [] when it may go */
  const leaks = (s) => {
    let t = String(s); for (const w of [...pub].sort((x, y) => y.length - x.length)) t = t.split(w).join(' ')
    const out = []; for (const [re, , w] of names) { re.lastIndex = 0; if (re.test(t)) out.push(`name: ${w}`) }
    const plain = t.replace(PUBLIC, ' '); if (/(₹|\brs\.?|\binr)\s*\d/i.test(plain) || /\d\s*(crores?|lakhs?|lacs?)\b/i.test(plain)) out.push('amount'); MAIL.lastIndex = PAN.lastIndex = LONG.lastIndex = 0
    if (MAIL.test(t)) out.push('e-mail'); if (PAN.test(t)) out.push('PAN'); if (LONG.test(t)) out.push('number'); return out
  }
  /** a line of the answer → with the real names and amounts, or null when it has a code nobody knows. say: { m, n } */
  const back = (s, say) => {
    let bad = false; const t = String(s).replace(/\[\s*([APN]\s*\d{1,3}(?:\s*(?:,|and|&|to|or|-|–|\/|\+)\s*[APN]\s*\d{1,3})+)\s*\]/gi, (_, x) => x.replace(/([APN])\s*(\d{1,3})/gi, '[$1$2]'))
      .replace(/(?:₹|\bRs\.?\s?|\bINR\s?)?(?:\[\s*([APN])\s*(\d{1,3})\s*\]|\b([APN])(\d{1,3})\b)(\s*(?:rupees|INR))?/gi, (x, k1, i1, k2, i2) => {
        const k = (k1 || k2).toUpperCase(), i = +(i1 || i2) - 1, L = k === 'A' ? A : k === 'P' ? P : N
        if (!k1 && k2 !== k) return x; if (!(i in L)) { bad = true; return x }   // a small letter without brackets (a1) is no code
        return k === 'A' ? say.m(A[i]) : k === 'P' ? say.n(P[i].first) : N[i]
      })
    return bad || /\[\s*[APN]\s*\d+/i.test(t) ? null : t.trim()
  }
  return { a, a0, p, hide, sized: (i) => !plain.has(A[i - 1]), pub: (s) => { const t = String(s || ''); if (t) pub.add(t); return t }, clean, leaks, back, sync, value: (i) => A[i - 1], amounts: A, people: P, words: N }
}
// limits everyone knows: written in full, and never as a code, so that no size can be worked out from them
const PUBLIC = /₹(1\.25 lakh|5 lakh|1\.5 lakh|50,000|2 lakh)/g

// ── the facts ──
/** everything Gemini may know about this family, in codes. C: a coder that has seen F */
export function factsText(F, C) {
  const { a, a0, p, clean, pub } = C, r = F.r, T = r.total, out = [], now = F.now, of = (v) => (T.assets > 0 ? pc(v / T.assets) : '0%'), add = (head, rows) => { const l = rows.filter(Boolean); if (l.length) out.push(`\n${head}`, ...l) }
  out.push(`Today is ${now.getDate()} ${my(now)}. India. The financial year ends on 31 March.`)
  add('PEOPLE', [C.people.map((x, i) => `[P${i + 1}] ${[x.rel && (/self/i.test(x.rel) ? 'keeps these records' : clean(x.rel).toLowerCase()), x.kid == null ? '' : x.kid ? 'under 18' : 'adult'].filter(Boolean).join(', ') || 'in the family'}`).join('; ')])
  add('ALL MONEY', [`Owns ${a(T.assets)} (100%). Owes ${T.owed > 0 ? `${a(T.owed)}, ${of(T.owed)} of what is owned` : 'nothing'}. Net worth ${a(T.net)}.`,
    r.classes.length && `Split: ${r.classes.filter((c) => c.pct >= 0.5).map((c) => `${c.name} ${Math.round(c.pct)}%`).join(', ')}.`, `By kind: ${r.cats.filter((c) => c.value > 0).sort((x, y) => y.value - x.value).map((c) => `${c.name} ${a(c.value)} (${of(c.value)})`).join('; ')}.`,
    T.pct != null && `${T.profit < 0 ? 'Loss' : 'Profit'} so far ${a(T.profit)}, ${trim(Math.abs(T.pct))}% on what was put in.`, (r.persons || []).length > 1 && `By person: ${r.persons.map((x) => `${/no name/i.test(x.name) || x.id === '-' ? 'nobody named' : p(x.name)} ${a(x.value)} (${of(x.value)})`).join('; ')}.`])
  const mf = F.mf?.tot, vs = F.vs?.state === 'ok' && F.vs.byYear ? F.vs : null, fl = F.funds || []
  add('MUTUAL FUNDS: name | type | share of all money | worth | return a year (XIRR) | points a year against its benchmark | below its all-time high', fl.map((x) => [pub(x.name), [x.kind?.type, x.kind?.sub].filter(Boolean).join(', ') || '-', of(x.value), a(x.value), x.xirr != null ? pc(x.xirr) : '-', x.vs?.ahead != null ? sg(x.vs.ahead) : '-', x.below != null ? `${trim(num(x.below))}%` : '-'].join(' | ')))
  if (fl.length) out.push([mf?.xirr != null && `All funds together: ${pc(mf.xirr)} a year (XIRR).`, mf?.sip?.total > 0 && `SIPs: ${a(mf.sip.total)} a month.`, vs && `Over the same dates, a year: these funds ${pc(vs.you)}, ${(vs.pts || []).map((x) => `${x.name} ${pc(x.v)}`).join(', ')}.`].filter(Boolean).join(' '))
  const st = F.stocks?.stocks || [], sT = F.stocks?.tot
  add('STOCKS: name | share of all money | worth | gain since bought | return a year | below its all-time high', st.map((x) => [pub(x.name), of(x.value), a(x.value), x.cost > 0 ? `${sg(x.value / x.cost - 1)}%` : '-', x.xirr != null ? pc(x.xirr) : '-', x.below != null ? `${trim(num(x.below))}%` : '-'].join(' | ')))
  if (st.length && sT?.xirr != null) out.push(`All stocks together: ${pc(sT.xirr)} a year.`)
  const g = F.goals?.all, ban = F.goals?.todo?.banner
  add('GOALS: name | kind | when | has today | needs today to be on track | covered | in equity today | in equity by its plan', (g?.rows || []).map((x) => { const q = x.p.goal, has = num(x.p.has); return [clean(q.goalName), clean(q.goalType || '-'), q.goalType === 'Emergency Fund' ? 'any day' : my(q.targetDate), a(has), a(x.need), x.need > 0 ? pc(Math.min(1, has / x.need)) : '100%', has > 0 ? pc(Math.min(1, num(x.p.att?.equity) / has)) : '-', x.need > 0 ? pc(Math.min(1, num(x.eq) / x.need)) : '-'].join(' | ') }))
  if (g?.rows?.length) out.push(ban ? `To cover every goal: ${a(ban.extraSip)} a month more, or ${a(ban.shortBy)} once. SIPs for goals today: ${a(ban.runningSip)} a month.` : 'With today’s SIPs going on, no goal needs more money.'); else add('GOALS', ['None added yet.'])
  const ret = (g?.rows || []).find((x) => x.p.isRet), R = ret && F.retire?.(ret.p); if (R?.pay > 0) out.push(`Retirement: ${R.retired ? 'started' : `from ${my(ret.p.goal.targetDate)}`} at ${a(R.pay)} a month then${R.today > 0 && !R.retired ? `, ${a(R.today)} in today’s money` : ''}${R.years ? `; the target lasts about ${R.years >= 60 ? '60 years or more' : `${R.years} years`}` : ''}, with prices rising ${pc(R.rise)} a year and 8% a year on the money.`)
  const b = F.budget?.t
  if (b?.income > 0 || b?.out > 0) add('EACH MONTH', [`Income ${a(b.income)}. Living costs, premiums and EMIs ${a(b.out)}${b.income > 0 ? ` (${pc(b.out / b.income)} of income)` : ''}. EMIs ${b.emi > 0 ? `${a(b.emi)}${b.emiShare != null ? ` (${pc(b.emiShare)} of income)` : ''}` : 'none'}. Invested ${a(b.invest)}. Left over ${b.spare < 0 ? 'minus ' : ''}${a(b.spare)}.`])
  const S = F.spend?.list || []; if (S.length) {
    const has = new Set(S.map((e) => e.date.slice(0, 7))); let k = addMonth(thisMonth(now), -1); for (let i = 0; i < 24 && !has.has(k); i++) k = addMonth(k, -1); if (!has.has(k)) k = [...has].sort().pop()
    const v = periodView(S, { from: monthStart(k), to: monthEnd(k) }, now), all = num(v.spent) || 1
    add(`SPENDING IN ${monthName(k).toUpperCase()}, from bank and card statements: kind | amount | share | the month before`, v.cats.filter((c) => c.total > 0).map((c) => `${catOf(c.key).name || c.name} | ${a(c.total)} | ${pc(c.total / all)} | ${c.last > 0 ? a(c.last) : '-'}`)); out.push(`Came in ${a(v.moneyIn)}, spent ${a(v.spent)}${v.oneOff > 0 ? ` (${a(v.oneOff)} of it one-time)` : ''}, invested ${a(Math.max(0, num(v.invested)))}, left ${v.left < 0 ? 'minus ' : ''}${a(v.left)}.`)
  }
  add('LOANS: kind | still owed | interest rate | EMI | months left | interest still to pay', (r.loans || []).map((l) => { const e = l.rate > 0 && l.emi > 0 ? loanEnds(l.value, l.rate, l.emi) : null; return [clean(l.name), a(l.value), l.rate ? `${l.rate}%` : '-', l.emi ? a(l.emi) : '-', e ? e.k : '-', e ? a(e.cost) : '-'].join(' | ') }))
  const s = F.safe; if (s) { const pol = r.policies || []
    add('SAFETY', [s.ef ? `Emergency money ${a(s.ef.has)}; the goal is ${a(s.ef.target)}.` : 'No emergency money set aside.', b?.out > 0 && `One month at home costs ${a(b.out)}${s.ef ? `, so the emergency money lasts ${trim(num(s.ef.has) / b.out)} months` : ''}.`, `Health cover ${num(s.healthCover) > 0 ? `${a0(s.healthCover)}${s.healthLow ? ', small for a family today' : ''}` : 'none in the app'}.`,
      ...(s.terms || []).map((t) => `${p(t.name)} earns ${t.income > 0 ? `${a(t.income)} a month` : 'nothing'}; life cover ${t.none ? 'none' : a0(sum(t.ps || [], (q) => q.sumAssured))}${num(t.tp?.needed) > 1000 ? `; the family would need about ${a0(t.tp.needed)}${t.none ? '' : `, so the cover is ${trim((sum(t.ps || [], (q) => q.sumAssured) / t.tp.needed) * 100, 0)}% of it`}` : ''}.`), F.checks?.pct != null && `Safety plan ${F.checks.pct}% done, ${(F.checks.items || []).filter((i) => i.area === 'safety').length} things still to add.`])
    add('POLICIES: kind | premium | next date', pol.map((x) => [clean(x.type), x.paidUp ? 'all paid' : num(x.premium) > 0 ? a(x.premium) : '-', at(x.due) ? `${at(x.due).getDate()} ${my(x.due)}` : at(x.end) ? `until ${my(x.end)}` : '-'].join(' | '))) }
  const soon = (F.due?.everyone || []).filter((d) => d.days <= 60).slice(0, 12), KIND = { emi: 'loan EMI', premium: 'insurance premium', end: 'policy ends', maturity: 'deposit or bond matures', sip: 'SIP', lent: 'money lent comes back', owe: 'money to pay back', own: 'own reminder' }
  add('DATES IN THE NEXT 60 DAYS', soon.map((d) => `${KIND[d.kind] || 'date'}, ${d.days < 0 ? `${-d.days} days late` : d.days === 0 ? 'today' : `in ${d.days} days`}${d.amount > 0 ? `, ${a(d.amount)} ${d.flow === 'in' ? 'comes in' : 'to pay'}` : ''}`))
  const X = F.tax?.people?.filter((q) => q.long + q.short > 500) || []
  add('TAX IF EQUITY FUNDS ARE SOLD (12.5% on gains over a year above ₹1.25 lakh for each person in a financial year, 20% under a year, before cess): person | gain over a year | gain under a year | tax if all is sold today', X.map((q) => `${p(q.name) || '-'} | ${a0(q.long)} | ${a0(q.short)} | ${a0(q.all)}`))
  if (F.need?.usable > 0) add('CAN BE TAKEN OUT IN A FEW DAYS', [`${a(F.need.usable)} (${of(F.need.usable)}). EPF, PPF, NPS, gold and property are not in it.`])
  add('NEWS FROM SEBI AND RBI ABOUT WHAT IS HELD', (F.news?.mine || []).slice(0, 4).map((x) => `${clean(x.title)} (${my(x.on)})`))
  return out.join('\n')
}

/** the app's own answer, as plain lines */
export const flat = (blocks) => (blocks || []).map((b) => ({ say: () => b.t, p: () => b.t, list: () => b.items.map(([k, t, d]) => `- ${k === 'ok' ? 'good' : 'look at'}: ${t}${d ? ` (${d})` : ''}`).join('\n'), flow: () => `${b.of}: ${b.items.map(([t, , v]) => `${t} ${v}`).join(', ')}`, bars: () => b.items.map(([t, , s]) => `${t} ${s}`).join(', '), prog: () => b.items.map(([t, d, q, s]) => `${t}, ${d}: ${Math.round(q * 100)}%, ${s}`).join('\n'), fall: () => `${b.t}: ${b.now[0]} becomes ${b.then[0]}. ${b.d}`, ways: () => b.items.map(([t, d, c, best]) => `- ${t}: ${d}. Cost: ${c}${best ? `. ${best}` : ''}`).join('\n') }[b.k]?.() || '')).filter(Boolean).join('\n')

export const RULES = `You answer questions inside Capital Friends, an app where a family in India keeps its own money records. You get FACTS from the app, then a QUESTION.

CODES. Amounts and private names are codes: [A1] is an amount in rupees, [P1] is a person of the family, [N1] is a private word such as a bank or a shop. Copy a code exactly, with its brackets. Never explain the codes, never guess what they stand for, never write rupees, lakh, crore or ₹ yourself. SIZES says how big each amount is next to all the money; use it to compare amounts, but do not print it.

HOW TO ANSWER
1. Answer exactly what was asked, in the first line. About this family use only FACTS. If the facts do not have it, say so in one line, and what to add in the app.
2. For a new amount, never work it out yourself: write a CALC line, and the app fills in the result.
3. Explain, compare, and show what each choice costs. Never tell them to buy, sell, switch, stop or start a fund, a stock or a policy, and never predict prices. For "should I" questions give the points on both sides from the facts, and say that the decision is theirs.
4. Mention a serious safety gap (no emergency money, no health or life cover, a late payment) only when it matters to the question.
5. General questions about money words or rules in India: answer shortly from what you know. When a rate or a limit can change, say that it should be checked. You cannot read today's news or live prices.
6. When it is not about money, say in one line that you only help with money.
7. Use the language of the question, in simple words and short sentences. Keep SAY, TEXT and the other line words in English. No greeting, no emoji. At most 110 words in all. Every percentage must come from FACTS.

FORMAT. Write only lines that begin with one of these words:
SAY: the answer in one sentence. Always first, once.
TEXT: one or two short sentences. At most three of these lines.
GOOD: short title | short detail
WATCH: short title | short detail
TABLE: cell | cell | cell. The first TABLE line is the heading. At most 4 columns and 8 rows.
CALC: label | formula | unit
NEXT: two or three short questions they may want to ask next, separated by |

A formula uses codes, numbers, + - * / ( ) and these: grow(monthly, years, rate) what a monthly investment becomes; once(amount, years, rate) what one payment becomes; save(target, years, rate) the monthly amount for a target; emi(loan, years, rate); months(loan, emi, rate) until a loan ends; lasts(amount, monthly, rate, rise) for how many years money lasts. Rates are in % a year. The unit is rupees, percent, years, months or number. Say in a TEXT line which rate you took, and that it is only an example.

EXAMPLE
QUESTION: Can we spend [A7] on a car?
SAY: Yes, but it would use most of the money that is easy to take out.
WATCH: Emergency money is short | It is [A12], and the goal is [A13]
GOOD: EMIs are low | They take 14% of the income
CALC: EMI if you borrow all of it for 5 years at 10% | emi([A7], 5, 10) | rupees
TEXT: 10% is only an example. Ask your bank for its rate.
NEXT: What would a smaller loan cost? | Which goals would be late?`

const ONTOP = 'The person tapped a topic and already sees THE APP’S ANSWER on the screen. Do not repeat its numbers one by one. Say what it means for them: what matters most, why, and one thing to check. Use SAY, then at most three more lines, then NEXT.'
/**
 * One question, ready to go. q: as it was typed; hit: what the app understood ({ key, amount, word, find }) or null; tapped: a topic button;
 * talk: the questions before it [{ out, raw }]. → { rules, text, out (the question in codes), known (every number in it), leak }
 */
export function askFor({ q, F, C, hit, tapped = false, talk = [] }) {
  C.sync(F); const facts = factsText(F, C), out = C.clean(q), own = hit?.key ? answer(hit.key, F, { m: C.a0, n: C.p, open: (v) => `₹${v / 1e5} lakh` }, hit) : null, ready = own && !own.wait && own.blocks?.length ? C.clean(flat(own.blocks), true) : ''
  const before = talk.slice(-3).filter((x) => x.out && x.raw).map((x) => `They asked: ${x.out}\nYou said: ${x.raw.slice(0, 700)}`).join('\n'), top = C.value(1) || 1, sizes = C.amounts.map((v, i) => (C.sized(i + 1) ? `A${i + 1} ${v ? Number(((v / top) * 100).toPrecision(2)) : 0}` : '')).filter(Boolean).join(', ')
  const text = `FACTS\n${facts}${ready ? `\n\nTHE APP’S ANSWER TO THIS, worked out exactly\n${ready}` : ''}\n\nSIZES, in % of [A1]: ${sizes}${before ? `\n\nEARLIER IN THIS CHAT\n${before}` : ''}${tapped ? `\n\n${ONTOP}` : ''}\n\nQUESTION: ${out}`
  return { rules: RULES, text, out, known: [...new Set((text.replace(/SIZES[^\n]*/, '').match(/\d+(?:\.\d+)?/g) || []))], leak: C.leaks(text) }
}

// ── the answer ──
const yr = (x) => x / 100, FN = {
  grow: (m, y, r) => { const i = (1 + yr(r)) ** (1 / 12) - 1, n = y * 12; return i ? m * (((1 + i) ** n - 1) / i) * (1 + i) : m * n }, once: (v, y, r) => v * (1 + yr(r)) ** y, save: (t, y, r) => t / FN.grow(1, y, r),
  emi: (l, y, r) => { const i = r / 1200, n = y * 12; return i ? (l * i * (1 + i) ** n) / ((1 + i) ** n - 1) : l / n }, months: (l, e, r) => loanEnds(l, r, e)?.k ?? NaN,
  lasts: (v, m, r, up = 0) => { const i = (1 + yr(r)) ** (1 / 12) - 1, g = (1 + yr(up)) ** (1 / 12) - 1; let left = v, k = 0; while (k < 720 && left >= m) { left = (left - m) * (1 + i); m *= 1 + g; k++ } return k >= 720 ? 60 : k / 12 },
}
/** a formula of codes and numbers → its value, or NaN. Only what is listed in FN and + - * / ( ) is understood. */
export function calc(src, C) {
  const t = String(src).replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').match(/\[?\s*A\s*\d{1,3}\s*\]?|\d+(?:\.\d+)?%?|[a-z]+|[-+*/(),]|\S/gi) || []; let i = 0
  const eat = (x) => (t[i] === x ? (i++, true) : false), atom = () => {
    const x = t[i++]; if (x == null) return NaN; if (x === '-') return -atom(); if (x === '(') { const v = sumOf(); return eat(')') ? v : NaN }
    const c = /^\[?\s*A\s*(\d{1,3})\s*\]?$/i.exec(x); if (c) return C.value(+c[1]) ?? NaN; if (/^\d/.test(x)) return parseFloat(x)
    const f = FN[x.toLowerCase()]; if (!f || !eat('(')) return NaN; const args = [sumOf()]; while (eat(',')) args.push(sumOf()); return eat(')') ? f(...args) : NaN }
  const prod = () => { let v = atom(); for (;;) { if (eat('*')) v *= atom(); else if (eat('/')) v /= atom(); else return v } }, sumOf = () => { let v = prod(); for (;;) { if (eat('+')) v += prod(); else if (eat('-')) v -= prod(); else return v } }
  const v = sumOf(); return i === t.length && Number.isFinite(v) ? v : NaN
}
const unit = (v, u, say) => (/percent|%/i.test(u) ? `${trim(v)}%` : /year/i.test(u) ? (v >= 60 ? '60 years or more' : `${trim(v)} years`) : /month/i.test(u) ? (v >= 24 ? `${Math.round(v)} months (${trim(v / 12)} years)` : `${Math.round(v)} months`) : /number|times/i.test(u) ? trim(v, 2) : `${v < 0 ? '−' : ''}${say.m(Math.abs(v))}`)
const HEADS = /^(SAY|TEXT|GOOD|WATCH|TABLE|CALC|NEXT)\s*[:：]\s*/i
/** Gemini's words → blocks for the chat: { blocks, next: [question], odd: [numbers that are in nobody's facts] } */
export function readReply(raw, { C, say, known = [] }) {
  const blocks = [], next = [], have = new Set(known), nums = new Set(), used = new Set(), last = (k) => (blocks[blocks.length - 1]?.k === k ? blocks[blocks.length - 1] : null), show = (s) => C.back(s, say), tidy = (s) => s.replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim()
  const inFacts = (x) => have.has(x) || [...have].some((h) => num(h).toFixed((x.split('.')[1] || '').length) === num(x).toFixed((x.split('.')[1] || '').length))
  for (const row of String(raw || '').split(/\r?\n/)) {
    const line = tidy(row.replace(/^\s*(?:[-*•]\s+|#+\s*|\d+[.)]\s+(?=[A-Z]+\s*:))/, '')); if (!line || /^(```|FORMAT|EXAMPLE|QUESTION\b)/.test(line)) continue
    const m = HEADS.exec(line), k = m ? m[1].toUpperCase() : 'TEXT', rest = m ? line.slice(m[0].length) : line, cells = rest.split('|').map((x) => x.trim()); if (!rest) continue
    if (k !== 'CALC' && k !== 'NEXT') for (const x of rest.replace(/\[[^\]]*\]/g, ' ').match(/\d+(?:\.\d+)?(?=\s*(?:%|percent|points|lakh|crore))/gi) || []) nums.add(x)
    if (k === 'CALC') { const v = calc(cells[1] || '', C), label = show(cells[0] || ''); for (const x of (cells[1] || '').match(/\d+(?:\.\d+)?/g) || []) used.add(x); if (!label || !Number.isFinite(v)) continue; const it = [label, unit(v, cells[2] || 'rupees', say)]; const b = last('calc'); if (b) b.items.push(it); else blocks.push({ k: 'calc', items: [it] }); continue }
    if (k === 'NEXT') { for (const x of cells) { const t = show(x); if (t && t.length > 5 && next.length < 3) next.push(t) } continue }
    const c = cells.map(show); if (c.some((x) => x == null)) continue
    if (k === 'GOOD' || k === 'WATCH') { const it = [k === 'GOOD' ? 'ok' : 'mid', c[0], c.slice(1).filter(Boolean).join(', ')], b = last('list'); if (b) b.items.push(it); else blocks.push({ k: 'list', items: [it] }) }
    else if (k === 'TABLE') { if (c.every((x) => /^:?-*:?$/.test(x))) continue; const r = c.filter((x, i) => x || (i > 0 && i < c.length - 1)), b = last('tbl'); if (b) { if (b.rows.length < 12) b.rows.push(r.slice(0, b.head.length)) } else blocks.push({ k: 'tbl', head: r.slice(0, 4), rows: [] }) }
    else { const t = c.filter(Boolean).join(' | '); blocks.push(k === 'SAY' && !blocks.some((b) => b.k === 'say') ? { k: 'say', t } : { k: 'p', t }) }
  }
  const good = blocks.filter((b) => b.k !== 'tbl' || b.rows.length); if (good.length && !good.some((b) => b.k === 'say')) { const i = good.findIndex((b) => b.k === 'p'); if (i >= 0) good[i] = { ...good[i], k: 'say' } }
  return { blocks: good, next, odd: [...nums].filter((x) => !inFacts(x) && !used.has(x)) }
}
