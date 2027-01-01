// Ask AI with Google's Gemini: what leaves the app for one question, and how the answer comes back.
// Out: the question and the facts, with every rupee amount, every name of the family and every private word (a bank, a lender, an insurer, a shop, a
// person who was paid) written as a code: [A1], [P1], [N1]. Names of funds, stocks and goals, percentages and dates go as they are.
// Back: the codes become the real amounts and names on this screen, before anything is shown. A line with a code nobody knows is left out.
// Nothing is sent when the last check (leaks) still finds a name, a rupee amount or the number of an account.
import { addMonth, byMonth, catOf, inOf, invOf, lastMonths, monthEnd, monthName, monthStart, periodView, thisMonth } from './spending.js'
import { amountIn, answer, loanEnds, named, parts } from './ask.js'
import { HEALTH_KINDS, coversOf, deductibleOf, dynOf, healthKind } from './insurance.js'
import { everyWord } from './deposits.js'
import { isHealth, isLife } from '../data/insuranceEmergency.js'

const num = (v) => Number(v) || 0, sum = (l, f) => l.reduce((s, x) => s + num(f(x)), 0), DAY = 864e5, MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const at = (v) => { if (v == null || v === '') return null; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v)); const d = v instanceof Date ? v : m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v); return Number.isNaN(d.getTime()) ? null : d }
const my = (v) => { const d = at(v); return d ? `${MON[d.getMonth()]} ${d.getFullYear()}` : '' }, trim = (x, d = 1) => x.toFixed(d).replace(/\.0+$/, ''), pc = (v) => `${trim(v * 100)}%`, sg = (v) => `${v < 0 ? '-' : '+'}${trim(Math.abs(v * 100))}`, dmy = (v) => { const d = at(v); return d ? `${d.getDate()} ${my(d)}` : '' }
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

/** Keeps the codes of one chat: the same amount or name has the same code from the first question to the last. was: an earlier chat's save(), to go on with it */
export function coder(was) {
  const A = [...(was?.a || [])], aOf = new Map(A.map((v, i) => [v, i])), plain = new Set(was?.x), P = (was?.p || []).map((x) => ({ ...x })), N = [...(was?.n || [])], nOf = new Map(N.map((w, i) => [w.toLowerCase(), i])), pub = new Set(); let names = [], quiet = []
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
    for (const h of F.r?.holdings || []) if (!['mf', 'stocks', 'bonds'].includes(h.cat)) { put(h.name); put(bare(h.name)) } for (const e of F.spend?.list || []) { put(e.name); for (const w of parts(e.name)) if (w.length > 3 && !/\d/.test(w) && !SHOP.has(w) && !PLAIN.has(w) && !catOf(e.cat).name?.toLowerCase().includes(w)) W.add(w[0].toUpperCase() + w.slice(1)) }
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
  return { a, a0, p, hide, sized: (i) => !plain.has(A[i - 1]), pub: (s) => { const t = String(s || ''); if (t) pub.add(t); return t }, clean, leaks, back, sync, value: (i) => A[i - 1], amounts: A, people: P, words: N, save: () => ({ a: A, x: [...plain], p: P, n: N }) }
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
    const M = byMonth(S, lastMonths(k, 6)).filter((x) => x.any).map((x) => { const q = S.filter((e) => e.date.startsWith(x.month)); return { ...x, moneyIn: sum(q, inOf), invested: sum(q, invOf) } }); if (M.length > 1) add('MONTH BY MONTH: month | came in | spent | invested', M.map((x) => `${monthName(x.month, true)} | ${a(x.moneyIn)} | ${a(x.spent)} | ${a(Math.max(0, num(x.invested)))}`))
  }
  add('LOANS: kind | still owed | interest rate | EMI | months left | interest still to pay', (r.loans || []).map((l) => { const e = l.rate > 0 && l.emi > 0 ? loanEnds(l.value, l.rate, l.emi) : null; return [clean(l.name), a(l.value), l.rate ? `${l.rate}%` : '-', l.emi ? a(l.emi) : '-', e ? e.k : '-', e ? a(e.cost) : '-'].join(' | ') }))
  const s = F.safe; if (s) { const pol = r.policies || []
    add('SAFETY', [s.ef ? `Emergency money ${a(s.ef.has)}; the goal is ${a(s.ef.target)}.` : 'No emergency money set aside.', b?.out > 0 && `One month at home costs ${a(b.out)}${s.ef ? `, so the emergency money lasts ${trim(num(s.ef.has) / b.out)} months` : ''}.`, `Health cover ${num(s.healthCover) > 0 ? `${a0(s.healthCover)}${s.healthLow ? ', small for a family today' : ''}` : 'none in the app'}.`,
      ...(s.terms || []).map((t) => `${p(t.name)} earns ${t.income > 0 ? `${a(t.income)} a month` : 'nothing'}; life cover ${t.none ? 'none' : a0(sum(t.ps || [], (q) => q.sumAssured))}${num(t.tp?.needed) > 1000 ? `; the family would need about ${a0(t.tp.needed)}${t.none ? '' : `, so the cover is ${trim((sum(t.ps || [], (q) => q.sumAssured) / t.tp.needed) * 100, 0)}% of it`}` : ''}.`), F.checks?.pct != null && `Safety plan ${F.checks.pct}% done, ${(F.checks.items || []).filter((i) => i.area === 'safety').length} things still to add.`])
    add('POLICIES: kind | covers | pays at most | premium | dates', pol.map((x) => { const P = x.p || {}, h = isHealth(P.policyType), low = h ? deductibleOf(P) : 0, who = x.p && !(h && !Array.isArray(dynOf(P).covers)) ? coversOf(P).map((id) => (F.people || []).find((m) => m.id === id)?.name).filter(Boolean).map(p) : []
      return [`${clean(x.type)}${h ? `, ${HEALTH_KINDS[healthKind(P)][0].toLowerCase()}` : ''}${low > 0 ? `, pays only above ${a0(low)}` : ''}`, who.join(', ') || 'whom it covers is not in the app', num(P.sumAssured) > 0 ? a0(P.sumAssured) : '-', x.paidUp ? 'all paid' : num(x.premium) > 0 ? `${a(x.premium)} ${OFTEN[P.premiumFrequency] || 'a year'}` : '-', [at(x.due) && `${isLife(P.policyType || x.type) ? 'next premium' : 'valid until'} ${dmy(x.due)}`, at(x.end) && `ends ${my(x.end)}`].filter(Boolean).join(', ') || '-'].join(' | ') })) }
  add('EPF, PPF, NPS, DEPOSITS, BONDS, GOLD, PROPERTY', othersText(F, C))
  const soon = (F.due?.everyone || []).filter((d) => d.days <= 60).slice(0, 12), KIND = { emi: 'loan EMI', premium: 'insurance premium', end: 'policy ends', maturity: 'deposit or bond matures', sip: 'SIP', lent: 'money lent comes back', owe: 'money to pay back', own: 'own reminder' }
  add('DATES IN THE NEXT 60 DAYS', soon.map((d) => `${KIND[d.kind] || 'date'}, ${d.days < 0 ? `${-d.days} days late` : d.days === 0 ? 'today' : `in ${d.days} days`}${d.amount > 0 ? `, ${a(d.amount)} ${d.flow === 'in' ? 'comes in' : 'to pay'}` : ''}`))
  const X = F.tax?.people?.filter((q) => q.long + q.short > 500) || []
  add('TAX IF EQUITY FUNDS ARE SOLD (12.5% on gains over a year above ₹1.25 lakh for each person in a financial year, 20% under a year, before cess): person | gain over a year | gain under a year | tax if all is sold today', X.map((q) => `${p(q.name) || '-'} | ${a0(q.long)} | ${a0(q.short)} | ${a0(q.all)}`))
  add('TAX-FREE GAIN STILL LEFT THIS FINANCIAL YEAR, until 31 March: units held over a year with that much gain can be sold and the same bought back (tax harvesting). person | gain it can take | tax it avoids later | sell and buy back', (F.harvest || []).filter((q) => q.plan.rows.length).map((q) => `${p(q.name) || '-'} | ${a0(q.plan.gain)} | ${a0(q.plan.later)} | ${q.plan.rows.map((x) => `${a0(x.amount)} of ${x.p.kind === 'fund' ? pub(x.p.name) : clean(x.p.name)}`).join(', ')}`))
  if (F.need?.usable > 0) add('CAN BE TAKEN OUT IN A FEW DAYS', [`${a(F.need.usable)} (${of(F.need.usable)}). EPF, PPF, NPS, gold and property are not in it.`])
  add('NEWS FROM SEBI AND RBI ABOUT WHAT IS HELD', (F.news?.mine || []).slice(0, 4).map((x) => `${clean(x.title)} (${my(x.on)})`))
  return out.join('\n')
}

const rt = (x) => String(Number(num(x).toFixed(2)))
const OFTEN = { Annual: 'a year', Yearly: 'a year', Monthly: 'a month', Quarterly: 'a quarter', 'Half-Yearly': 'every six months', 'Half Yearly': 'every six months', 'One time': 'once' }
/** every other investment in a line: its rate, when it ends and what can be taken out. Limits and weights are left out or have no size, because both are public and would give the amounts away */
export function othersText(F, C) {
  const { a, a0, p, clean } = C, nps = (F.r.classEach || []).find((x) => x.cat === 'nps'), rows = [...(F.others || [])].filter((r) => r.value > 0).sort((x, y) => y.value - x.value), line = (r) => {
    const of = r.whoName ? ` of ${p(r.whoName)}` : '', put = r.noCost || !(r.invested > 1) ? '' : `, put in ${a(r.invested)}`, rate = r.rate > 0 ? `, ${rt(r.rate)}% a year` : '', own = clean(r.name), name = own && own.toLowerCase() !== String(r.type).toLowerCase() ? `${own} (${r.type})` : r.type, ends = at(r.matures) ? `, matures ${dmy(r.matures)}` : '', q = r.ppf, d = r.dep
    if (r.kind === 'epf') return `${r.type}${of}: ${a(r.value)}${put}${rate}${r.xirr ? `, return so far ${pc(r.xirr)} a year` : ''}${r.monthly > 0 ? `, ${a(r.monthly)} added a month` : ''}.`
    if (r.kind === 'ppf' && q?.ok) return [`PPF${of}: ${a(r.value)}${put}, ${rt(q.rate)}% a year, tax-free. Opened ${my(q.opened)}, ${q.matured ? 'its 15 years are over and it goes on for 5 years at a time, now until' : 'matures'} ${dmy(q.next)}.`, q.thisYear.closed ? '' : `This financial year ${q.thisYear.put > 0 ? `${a0(q.thisYear.put)} was put in` : 'nothing was put in yet'}, ${q.thisYear.left > 0 ? `${a0(q.thisYear.left)} more is possible` : 'which is the most allowed'}.`, q.take.amount > 0 ? `${a(q.take.amount)} can be taken out now.` : q.take.amount == null ? 'A part of it can be taken out; how much is not known here.' : q.take.from ? `Nothing can be taken out before ${dmy(q.take.from)}.` : '', q.ahead?.atEnd > 0 ? `If it goes on as now, it comes to ${a(q.ahead.atEnd)} on that day.` : ''].filter(Boolean).join(' ')
    if (r.kind === 'ppf') return `${r.type}${of}: ${a(r.value)}${put}${rate}, tax-free${ends}. Its opening date or its deposits are not in the app, so when it matures and what can be taken out are not known.`
    if (r.kind === 'nps') return `NPS${of}: ${a(r.value)}${put}${r.xirr ? `, ${pc(r.xirr)} a year (XIRR)` : ''}${r.monthly > 0 ? `, ${a(r.monthly)} added a month` : ''}${nps?.total > 0 ? `, in ${Object.entries(nps.by).map(([k, v]) => `${k.toLowerCase()} ${pc(v / nps.total)}`).join(', ')}` : ''}.`
    if (d?.ok) return `${name}${of}: ${a(r.value)} today, put in ${a(d.putIn)}, ${rt(d.t.rate)}% a year, interest ${everyWord(d.t)}. Matures ${dmy(d.t.end)} with ${a(d.atEnd)}.`
    if (r.kind === 'bonds') return `Bond ${own}${of}: ${a(r.value)}${put}${rate}${r.income > 0 ? `, pays ${a(r.income)} a year${r.payout ? `, ${r.payout.toLowerCase()}` : ''}` : ''}${ends}${r.back > 0 ? ` with ${a(r.back)}` : ''}.`
    return `${name}${of}: ${a(r.value)}${put}${rate}${ends}${r.loan > 0 ? `, with a loan of ${a(r.loan)} on it` : ''}.`
  }
  const rest = rows.slice(14); return [...rows.slice(0, 14).map(line), ...(rest.length ? [`${rest.length} more, together ${a(sum(rest, (r) => r.value))}.`] : [])]
}

/** What a typed question names (a fund, a share, a shop, a kind of spending), in detail. The main facts go with every question, these only when asked for */
export function detailsOf(q, F, C) {
  const hit = named(F, q); if (!hit) return ''
  const { a, a0, p, clean, pub } = C, out = [], gain = (x) => `worth ${a(x.value)}, put in ${a(x.cost)}, ${x.value >= x.cost ? 'gain' : 'loss'} ${a(x.value - x.cost)}${x.cost > 0 ? ` (${sg(x.value / x.cost - 1)}%)` : ''}`
  const held = (ports, pos) => (pos || []).map((y) => { const q = (ports || []).find((o) => o.id === y.pid); return q ? `${q.owner ? p(q.owner) : 'nobody named'} ${a(y.value)} in ${hide(q.name)}` : '' }).filter(Boolean).join('; '), hide = (w) => (String(w || '').trim() ? C.hide(w) : 'a portfolio')
  for (const id of hit.type === 'fund' ? hit.ids.slice(0, 4) : []) {
    const x = (F.funds || []).find((f) => f.code === id), m = (F.mf?.funds || []).find((f) => f.code === id), t = F.tax?.funds?.[id]; if (!x) continue
    const sip = sum(m?.pos || [], (y) => (y.sip?.running ? y.sip.perMonth : 0)), v = x.vs
    out.push([`${pub(x.name)}: ${[x.kind?.type, x.kind?.sub, m?.plan && `${m.plan} plan`].filter(Boolean).join(', ')}; ${gain(x)}${x.xirr != null ? `; ${pc(x.xirr)} a year (XIRR)` : ''}${at(m?.since) ? `; first bought ${my(m.since)}` : ''}; ${sip > 0 ? `SIP ${a(sip)} a month` : 'no SIP now'}${x.below != null ? `; ${trim(num(x.below))}% below its all-time high` : ''}.`,
      v?.ahead != null ? `Against its benchmark (${v.name || 'index'}): ${sg(v.ahead)} points a year${v.side?.value > 0 ? `; the same payments in the benchmark would be worth ${a(v.side.value)} today` : ''}.` : 'Too new to compare with its benchmark.', t ? `If all is sold today: ${a0(t.long)} of gain from over a year, ${a0(t.short)} from under a year.` : '', m?.pos?.length ? `Held by: ${held(F.mf?.ports, m.pos)}.` : ''].filter(Boolean).join(' '))
  }
  for (const id of hit.type === 'stock' ? hit.ids.slice(0, 4) : []) {
    const x = (F.stocks?.stocks || []).find((f) => f.code === id); if (!x) continue; const first = (x.txns || []).map((t) => at(t.date)).filter(Boolean).sort((m, n) => m - n)[0]
    out.push([`${pub(x.name)}${x.sector ? ` (${x.sector})` : ''}: ${gain(x)}${x.xirr != null ? `; ${pc(x.xirr)} a year (XIRR)` : ''}${first ? `; first bought ${my(first)}` : ''}${x.below != null ? `; ${trim(num(x.below))}% below its all-time high` : ''}${x.yr != null ? `; ${trim(num(x.yr))}% below its high of the last year` : ''}.`, x.vs?.ahead != null ? `Against ${x.vs.name || 'its index'}: ${sg(x.vs.ahead)} points a year.` : '', (x.pos || []).length > 1 ? `Held by: ${held(F.stocks?.ports, x.pos)}.` : ''].filter(Boolean).join(' '))
  }
  if (hit.type === 'shop' || hit.type === 'cat') {
    const mine = (F.spend?.list || []).filter((e) => (hit.type === 'cat' ? e.cat === hit.ids[0] : hit.ids.includes(e.name)) && catOf(e.cat).is === 'out'), months = lastMonths(thisMonth(F.now), 12), of = (k) => -sum(mine.filter((e) => e.date.startsWith(k)), (e) => e.amount), big = [...mine].sort((x, y) => x.amount - y.amount).slice(0, 3), fy = `${F.now.getFullYear() - (F.now.getMonth() < 3 ? 1 : 0)}-04-01`
    if (mine.length) out.push(`${hit.type === 'cat' ? `Spending on ${catOf(hit.ids[0]).name}` : hit.ids.map(clean).join(', ')}: ${a(-sum(mine, (e) => e.amount))} in ${mine.length} payments in the statements, ${a(-sum(mine.filter((e) => e.date >= fy), (e) => e.amount))} since April. By month: ${months.filter((k) => of(k) > 0).map((k) => `${monthName(k, true)} ${a(of(k))}`).join(', ') || 'none in the last 12'}. Largest: ${big.map((e) => `${a(e.amount)} on ${dmy(e.date)}${hit.type === 'cat' && e.name ? ` at ${clean(e.name)}` : ''}`).join(', ')}.`)
  }
  return out.join('\n')
}

const LOOK = /^\s*LOOK\s*[:：]\s*(.+)$/im
/** Gemini may ask the app once for more of the records: LOOK: spending | groceries | 2026-01 | 2026-12. → what it asked for, in codes; '' when the answer needs nothing */
export function lookUp(raw, F, C) {
  const hit = LOOK.exec(raw || ''); if (!hit || /^\s*SAY\s*[:：]/im.test(raw)) return ''
  const { a, clean, pub } = C, [what = '', name = '', from = '', to = ''] = hit[1].split('|').map((x) => x.trim()), month = (x) => (/^(20\d{2})-(0[1-9]|1[0-2])/.exec(x) || [])[0]?.slice(0, 7), code = /\[\s*N\s*(\d{1,3})\s*\]/i.exec(name), word = (code ? C.words[code[1] - 1] : name) || '', low = word.toLowerCase(), now = thisMonth(F.now)
  let k1 = month(to) || now, k0 = month(from) || addMonth(k1, -11); if (k0 > k1) [k0, k1] = [k1, k0]; if (k0 < addMonth(k1, -35)) k0 = addMonth(k1, -35)
  const range = k0 === k1 ? monthName(k0) : `${monthName(k0)} to ${monthName(k1)}`, inside = (d) => d && d.slice(0, 7) >= k0 && d.slice(0, 7) <= k1, money = (e) => Math.abs(num(e.amount))
  if (/fund|stock|share/i.test(what)) {
    const fund = /fund/i.test(what), pool = fund ? F.funds || [] : F.stocks?.stocks || [], own = pool.find((x) => x.name.toLowerCase() === low) || pool.find((x) => parts(word).length && parts(word).every((w) => parts(x.name).includes(w))); if (!own) return `No ${fund ? 'fund' : 'stock'} of this name is held.`
    const list = (fund ? (F.mfTxns || []).filter((t) => String(t.fundCode) === String(own.code)) : own.txns || []).map((t) => ({ on: at(t.date), out: /sell|redeem|switch.?out|withdraw/i.test(`${t.type} ${t.transactionType || ''}`), v: Math.abs(num(t.netAmount) || num(t.totalAmount)) })).filter((t) => t.on && t.v > 0).sort((x, y) => x.on - y.on), years = [...new Set(list.map((t) => t.on.getFullYear()))]
    return list.length ? `${pub(own.name)}, every payment: ${years.map((y) => { const l = list.filter((t) => t.on.getFullYear() === y), i = l.filter((t) => !t.out), o = l.filter((t) => t.out); return `${y} put in ${a(sum(i, (t) => t.v))} in ${i.length}${o.length ? `, taken out ${a(sum(o, (t) => t.v))} in ${o.length}` : ''}` }).join('; ')}. First on ${dmy(list[0].on)}. The last ones: ${list.slice(-8).map((t) => `${dmy(t.on)} ${t.out ? 'out' : 'in'} ${a(t.v)}`).join(', ')}.` : `${pub(own.name)}: no payments with dates are in the app.`
  }
  const all = (F.spend?.list || []).filter((e) => catOf(e.cat).is === 'out' && e.amount < 0); if (!all.length) return 'No bank or card statements are in the app.'
  const dates = all.map((e) => e.date).sort(), cats = [...new Set(all.map((e) => e.cat))], any = !low || /^(all|everything|total)$/.test(low), cat = any ? null : cats.find((c) => catOf(c).name.toLowerCase() === low) || cats.find((c) => parts(catOf(c).name).some((w) => parts(low).includes(w)) || (low.length > 3 && catOf(c).name.toLowerCase().includes(low)))
  const mine = all.filter((e) => inside(e.date) && (any || (cat ? e.cat === cat : String(e.name).toLowerCase().includes(low) || (parts(low).length > 0 && parts(low).every((w) => parts(e.name).includes(w)))))), title = any ? 'All spending' : cat ? `Spending on ${catOf(cat).name}` : `Spending at ${clean(word)}`, by = (f) => { const m = new Map(); for (const e of mine) m.set(f(e), (m.get(f(e)) || 0) + money(e)); return [...m] }
  return `${title}, ${range}: ${mine.length ? `${a(sum(mine, money))} in ${mine.length} payments. By month: ${by((e) => e.date.slice(0, 7)).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([k, v]) => `${monthName(k, true)} ${a(v)}`).join(', ')}.${any ? ` By kind: ${by((e) => e.cat).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([c, v]) => `${catOf(c).name} ${a(v)}`).join(', ')}.` : ''} Largest: ${[...mine].sort((x, y) => money(y) - money(x)).slice(0, 8).map((e) => `${a(money(e))} on ${dmy(e.date)}${e.name ? ` at ${clean(e.name)}` : ''}`).join(', ')}.` : 'nothing found.'} The statements in the app go from ${dmy(dates[0])} to ${dmy(dates[dates.length - 1])}.`
}

/** a text in an older chat's codes → the same text in this chat's codes */
export const recode = (text, from, to) => String(text || '').replace(/\{[^}]*\}/g, '').replace(/\[\s*([APN])\s*(\d{1,3})\s*\]/gi, (_, k, i) => { const K = k.toUpperCase(), n = +i - 1; if (K === 'A') { const v = from.value(+i); return v == null ? '' : from.sized(+i) ? to.a(v) : to.a0(v) } if (K === 'P') return from.people[n] ? to.p(from.people[n].full) : ''; return from.words[n] ? to.hide(from.words[n]) : '' }).replace(/\s+/g, ' ').trim()

// money at the start of every month for k months, or once, at a yearly return r; what is left of it after 12.5% tax on the gain
const sip = (m, k, r) => { const i = (1 + r) ** (1 / 12) - 1; return k > 0 ? (i ? m * (((1 + i) ** k - 1) / i) * (1 + i) : m * k) : 0 }, net = (v, put) => v - Math.max(0, v - put) * 0.125
/**
 * One loan, and x more a month than its EMI. Way 1: x goes on the loan, and when it is paid the EMI and x are invested. Way 2: x is invested from now.
 * Both pay out the same every month until the loan of way 2 ends. → the difference on that day at a yearly return r, after tax: above 0 when way 2 is ahead.
 */
export function loanOrInvest(l, x, r) {
  const i = l.rate / 1200, g = (1 + r) ** (1 / 12) - 1, has = l.emi + x, w = [{ b: l.value, pay: has, v: 0, put: 0 }, { b: l.value, pay: l.emi, v: 0, put: 0 }]
  for (let k = 0; k < 720 && w[1].b > 0.005; k++) for (const q of w) { const due = q.b * (1 + i), paid = Math.min(due, q.pay); q.b = due - paid; q.v = q.v * (1 + g) + has - paid; q.put += has - paid }
  return net(w[1].v, w[1].put) - net(w[0].v, w[0].put)
}
const round = (v) => { const u = v >= 50000 ? 5000 : v >= 10000 ? 1000 : 500; return Math.max(u, Math.round(v / u) * u) }
/** results for the questions people ask most, worked out exactly: loan or invest, emergency money, a bad year, funds behind their index */
export function whatIf(F, C) {
  const { a, a0, clean, pub } = C, r = F.r, T = r.total, b = F.budget?.t, spare = num(b?.spare), out = [], usable = num(F.need?.usable)
  for (const l of [...(r.loans || [])].filter((x) => x.rate > 0 && x.emi > 0).sort((x, y) => y.value - x.value).slice(0, 2)) {
    const e = loanEnds(l.value, l.rate, l.emi); if (!e || e.k < 3) continue
    out.push(`${clean(l.name)} at ${l.rate}%: closing it today needs ${a(l.value)}${usable > 0 ? `, ${pc(l.value / usable)} of what can be taken out in a few days` : ''}. It saves the ${a(e.cost)} of interest still to pay and frees ${a(l.emi)} a month. Left running, it ends in ${e.k} months.`)
    const ten = round(l.emi * 0.1), all = spare > ten * 1.5 ? round(Math.min(spare * 0.95, l.value / 6)) : 0
    for (const [x, why] of [[ten, 'a tenth of the EMI'], [all, 'about what is left over each month']]) { if (!(x > 0)) continue
      const f = loanEnds(l.value, l.rate, l.emi + x), k = e.k - f.k; if (k < 1) continue
      let lo = 0, hi = 0.4; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (loanOrInvest(l, x, m) > 0) hi = m; else lo = m }
      out.push(`${a(x)} more a month (${why}). On the loan: it ends ${k} months sooner and saves ${a(e.cost - f.cost)} of interest, for sure. Invested instead for the ${e.k} months: ${[0.06, 0.1, 0.12].map((q) => `${a(sip(x, e.k, q))} at ${pc(q)}`).join(', ')}. Both ways compared on the day the loan would have ended, after 12.5% tax on gains (way 1: pay the loan, then invest the EMI and the extra; way 2: invest the extra from now): ${[0.06, 0.08, 0.1, 0.12].map((q) => { const d = loanOrInvest(l, x, q); return `at ${pc(q)} a year ${d >= 0 ? 'investing' : 'paying the loan'} is ahead by ${a(d)}` }).join('; ')}. They are level when investments make about ${pc(hi)} a year.`) }
  }
  const s = F.safe, want = num(s?.ef?.target) || num(b?.out) * 6, has = num(s?.ef?.has)
  if (s && want > has * 1.05 && want > 0) out.push(`Emergency money: ${a(want - has)} is missing for ${s.ef ? 'the goal' : 'six months at home'}.${spare > 1000 ? ` With all that is left over each month (${a(spare)}), it takes ${Math.ceil((want - has) / spare)} months.` : ''}`)
  const eq = num(r.classes.find((c) => c.name === 'Equity')?.value); if (eq > 0) out.push(`If equity falls 30%, as in a bad year: ${a(eq * 0.3)} less, ${pc((eq * 0.3) / T.assets)} of all the money. If it falls 50%, as in 2008: ${a(eq * 0.5)} less.`)
  const late = (F.funds || []).filter((x) => x.vs?.ahead != null && x.vs.ahead <= -0.01 && x.value > 1000 && x.vs.side?.value > 0).sort((x, y) => x.vs.ahead - y.vs.ahead).slice(0, 4)
  for (const x of late) { const yrs = (F.now - x.vs.side.from * 1000) / DAY / 365.25, t = F.tax?.funds?.[x.code]; out.push(`${pub(x.name)}: behind its benchmark (${x.vs.name || 'index'}) by ${trim(-x.vs.ahead * 100)} points a year over ${trim(yrs)} years; the same payments in the benchmark would be worth ${a(x.vs.side.value - x.value)} ${x.vs.side.value >= x.value ? 'more' : 'less'} today.${t ? ` Selling all of it today books ${a0(t.long)} of gain from over a year and ${a0(t.short)} from under a year.` : ''}`) }
  const big = [...(F.funds || []).map((x) => ({ n: pub(x.name), v: x.value })), ...(F.stocks?.stocks || []).map((x) => ({ n: pub(x.name), v: x.value }))].sort((x, y) => y.v - x.v).slice(0, 3); if (big.length && T.assets > 0) out.push(`Largest single holdings: ${big.map((x) => `${x.n} ${pc(x.v / T.assets)}`).join(', ')} of all the money.`)
  return out.join('\n')
}

/** the app's own answer, as plain lines */
export const flat = (blocks) => (blocks || []).map((b) => ({ say: () => b.t, p: () => b.t, list: () => b.items.map(([k, t, d]) => `- ${k === 'ok' ? 'good' : 'look at'}: ${t}${d ? ` (${d})` : ''}`).join('\n'), flow: () => `${b.of}: ${b.items.map(([t, , v]) => `${t} ${v}`).join(', ')}`, bars: () => b.items.map(([t, , s]) => `${t} ${s}`).join(', '), prog: () => b.items.map(([t, d, q, s]) => `${t}, ${d}: ${Math.round(q * 100)}%, ${s}`).join('\n'), fall: () => `${b.t}: ${b.now[0]} becomes ${b.then[0]}. ${b.d}`, ways: () => b.items.map(([t, d, c, best]) => `- ${t}: ${d}. Cost: ${c}${best ? `. ${best}` : ''}`).join('\n') }[b.k]?.() || '')).filter(Boolean).join('\n')

export const RULES = `You are the financial planner inside Capital Friends, an app where a family in India keeps its own money records. You get FACTS from the app, results it has WORKED OUT, then a QUESTION. Answer as a careful planner does: the answer, the calculation, the reasons, the risks, and the steps in order. Everything comes from this family's own numbers. An answer that would fit any family is a failure.

CODES. Amounts and private names are codes: [A1] is an amount in rupees, [P1] a person of the family, [N1] a private word such as a bank or a shop. Copy a code exactly, with its brackets. Never explain the codes, and never write rupees, lakh, crore or ₹ yourself.
UNITS puts every amount on one scale: all the money, [A1], is 10,000 units. Think, compare and calculate in units. Never show them or speak of them.

BEFORE YOU WRITE, work it out:
1. The question may be short or badly written. Turn it into the full question this family needs answered, and answer that one. Collect every fact that changes the answer: rates, months left, returns, tax, the money left each month, safety, goals and their dates.
2. Compare the choices over the same time and with the same money. Interest saved on a loan is certain, a return is not. Equity gains over a year are taxed at 12.5% above ₹1.25 lakh a year for each person; interest on deposits is taxed at the person's own rate.
3. Find where the answer turns: the return, the amount or the date at which the other choice wins.
4. What must come first, or can go wrong? No emergency money, no health or life cover, a goal that is near, too much in one place.
When WORKED OUT has the numbers, use them. They are exact.

MORE RECORDS. FACTS has the main figures, not every payment. Only when this question cannot be answered well without more of the records, write this one line and nothing else, and the app sends them and asks you again: LOOK: spending | groceries | 2026-01 | 2026-12. The first word is spending, fund or stock. The second is a kind of spending, the code of a shop, the name of a fund or a stock, or all. Then the first and the last month.

FORMAT. Write only lines that begin with one of these words, in this order:
SAY: the answer in one or two sentences, with its condition. Always first, once.
TABLE: cell | cell | cell. The first TABLE line is the heading. At most 4 columns and 8 rows.
CALC: label | formula | unit
WHY: reason in a few words | the number behind it, and what it changes for them
GOOD: what is fine | its number
WATCH: what can go wrong or must come first | its number
DO: step in a few words | how much, and by when
TEXT: one or two short sentences, only for what fits nowhere else
NEXT: two or three short questions they may want to ask next, separated by |

Which lines to use:
- One fact (how much, when, which): SAY, one TABLE or CALC when it helps, one WHY.
- A review (how are we doing, what could go wrong, how are my funds): SAY, two to four GOOD, three to five WATCH with the most important first, two to four DO.
- A choice or a plan (is it better, should we, can we, how do we): SAY, a TABLE with a column for each way, two to four WHY, one to three WATCH, two to four DO.
- Never more than 320 words in all.

HOW TO WRITE
- SAY gives a clear result, such as: On your numbers investing ends ahead, but only if the funds make more than about 9% a year.
- The TABLE has rows for the result in rupees, what it costs or saves, the time, how sure it is, and the money left each month. Show a good and a poor case.
- Rupees are a code, or a formula in braces that the app fills in, anywhere in a line: {grow([A5], 10, 12)}. For another unit: {months([A2], [A9] + [A5], 8.5) : months}. Never work out rupees yourself.
- Every WHY, GOOD, WATCH and DO has a number of this family. Two lines never say the same thing.
- DO is about amounts, order and dates in their own plan: emergency money, paying more on a loan, a bigger monthly amount for a goal, missing cover, a missing entry in the app. It never names a fund, a stock or a policy to buy, sell, switch or stop. For those, say what the numbers show and what to check.
- Do not predict the market. Name the return you took as an example.
- Leave out empty lines such as: the decision is yours, ask an adviser, it depends on your risk appetite. The app says these itself.
- When something important is missing in FACTS, one DO says exactly what to add in the app.
- Money words and rules in India: explain them with this family's numbers where you can, and say when a rate or a limit should be checked. You cannot read today's news or live prices.
- Not about money: say in one SAY line that you only help with money.
- Use the language of the question, in simple words and short sentences, without jargon. Keep SAY, WHY and the other line words in English. No greeting, no emoji.

A formula has codes, numbers, + - * / ( ) and these. grow(monthly, years, return): what a monthly investment becomes. once(amount, years, return): what one payment becomes. save(target, years, return): the monthly amount for a target. emi(loan, years, rate). months(loan, emi, rate): until a loan ends. saved(loan, emi, rate, extra): the interest saved by paying extra every month. sooner(loan, emi, rate, extra): how many months sooner it ends. aftertax(value, put in): after 12.5% tax on the gain. lasts(amount, monthly, return, rise): how many years money lasts. Returns and rates are in % a year. Units: rupees (when none is given), percent, years, months, number.

EXAMPLE
QUESTION: Should we pay [A9] more a month on the car loan, or start a SIP with it?
SAY: On your numbers the loan wins. It saves a sure 11% a year, and a SIP would have to make about 12.4% to beat it.
TABLE: | Pay the loan | Start a SIP
TABLE: Result | {saved([A4], [A6], 11, [A9])} less interest | {grow([A9], 3, 12)} at 12%, {grow([A9], 3, 6)} at 6%
TABLE: Loan ends | {sooner([A4], [A6], 11, [A9]) : months} sooner | on its own date
TABLE: How sure | certain | can be down when you need it
WHY: The loan is costly | 11% a year is more than your funds made, 9.8% a year
WHY: It ends soon | then [A6] a month is free for your goals
WATCH: Emergency money is short | it covers 0.5 months at home, and six months need [A12]
DO: Fill the emergency money first | [A9] a month for {([A12] - [A11]) / [A9] : months}
DO: Then put the same amount on the loan | it ends {sooner([A4], [A6], 11, [A9]) : months} sooner
DO: Start the SIP when the loan is over | [A6] + [A9] a month, which is {[A6] + [A9]}
NEXT: What if we pay half of it? | How long until six months of safety are ready?`

/**
 * One question, ready to go. q: as it was typed; hit: what the app understood, or the topic that was tapped ({ key, amount, word, find }), or null;
 * talk: the questions before it [{ out, raw }]. → { rules, text, out (the question in codes), known (every number in it), leak }
 */
export function askFor({ q, F, C, hit, talk = [], past = [], extra = '' }) {
  C.sync(F); const facts = factsText(F, C), more = whatIf(F, C), out = C.clean(q), own = hit?.key && hit.key !== 'find' ? answer(hit.key, F, { m: C.a0, n: C.p, open: (v) => `₹${v / 1e5} lakh` }, hit) : null, ready = own && !own.wait && own.blocks?.length ? C.clean(flat(own.blocks), true) : '', close = detailsOf(q, F, C)
  const old = past.filter((x) => x.out && x.raw).map((x) => { const d = Math.round((F.now - new Date(x.at)) / DAY); return `${d < 1 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`} they asked: ${recode(x.out, x.code, C).slice(0, 200)} You said: ${recode((/SAY\s*[:：]\s*([^\n]*)/i.exec(x.raw) || [])[1] || '', x.code, C).slice(0, 260)}` }).join('\n')
  const before = talk.slice(-3).filter((x) => x.out && x.raw).map((x) => `They asked: ${x.out}\nYou said: ${x.raw.slice(0, 700)}`).join('\n'), top = C.value(1) || 1, units = C.amounts.map((v, i) => (C.sized(i + 1) ? `A${i + 1}=${v ? Number(((v / top) * 10000).toPrecision(3)) : 0}` : '')).filter(Boolean).join(', ')
  const text = `FACTS\n${facts}${more ? `\n\nWORKED OUT BY THE APP (exact)\n${more}` : ''}${ready ? `\n\nWORKED OUT BY THE APP FOR THIS QUESTION (exact; the person does not see it, so use what matters in it)\n${ready}` : ''}${close ? `\n\nDETAILS OF WHAT IS ASKED ABOUT\n${close}` : ''}${extra ? `\n\nDETAILS YOU ASKED FOR (there is no more; answer now, without LOOK)\n${extra}` : ''}\n\nUNITS ([A1] is 10,000): ${units}${old ? `\n\nEARLIER CHATS, newest first (their amounts are of that day; today’s are in FACTS)\n${old}` : ''}${before ? `\n\nEARLIER IN THIS CHAT\n${before}` : ''}\n\nQUESTION: ${out}`
  return { rules: RULES, text, out, known: [...new Set((text.replace(/UNITS \([^\n]*/, '').match(/\d+(?:\.\d+)?/g) || []))], leak: C.leaks(text) }
}

// ── the answer ──
const yr = (x) => x / 100, FN = {
  grow: (m, y, r) => { const i = (1 + yr(r)) ** (1 / 12) - 1, n = y * 12; return i ? m * (((1 + i) ** n - 1) / i) * (1 + i) : m * n }, once: (v, y, r) => v * (1 + yr(r)) ** y, save: (t, y, r) => t / FN.grow(1, y, r),
  emi: (l, y, r) => { const i = r / 1200, n = y * 12; return i ? (l * i * (1 + i) ** n) / ((1 + i) ** n - 1) : l / n }, months: (l, e, r) => loanEnds(l, r, e)?.k ?? NaN,
  saved: (l, e, r, x) => { const a = loanEnds(l, r, e), b = loanEnds(l, r, e + x); return a && b ? a.cost - b.cost : NaN }, sooner: (l, e, r, x) => { const a = loanEnds(l, r, e), b = loanEnds(l, r, e + x); return a && b ? a.k - b.k : NaN }, aftertax: (v, put) => net(v, put),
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
const HEADS = /^(SAY|TEXT|WHY|GOOD|WATCH|DO|TABLE|CALC|NEXT)\s*[:：]\s*/i, KIND = { WHY: ['why', 'Why'], GOOD: ['ok', 'What is good'], WATCH: ['mid', 'Be careful'], DO: ['do', 'What you can do'] }
/** Gemini's words → blocks for the chat: { blocks, next: [question], odd: [numbers that are in nobody's facts] } */
export function readReply(raw, { C, say, known = [] }) {
  const blocks = [], next = [], have = new Set(known), nums = new Set(), used = new Set(), last = (k) => (blocks[blocks.length - 1]?.k === k ? blocks[blocks.length - 1] : null), sumsOf = (s) => { let bad = false; const t = s.replace(/\{([^{}]*)\}/g, (_, x) => { const m = /^(.*?)(?:\s*:\s*([a-z%]+))?$/i.exec(x.trim()), v = calc(m[1], C); for (const y of m[1].match(/\d+(?:\.\d+)?/g) || []) used.add(y); if (!Number.isFinite(v)) { bad = true; return '' } return unit(v, m[2] || 'rupees', say) }); return bad || /[{}]/.test(t) ? null : t }, show = (s) => { const t = sumsOf(s); return t == null ? null : C.back(t, say) }, tidy = (s) => s.replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim()
  const inFacts = (x) => have.has(x) || [...have].some((h) => num(h).toFixed((x.split('.')[1] || '').length) === num(x).toFixed((x.split('.')[1] || '').length))
  for (const row of String(raw || '').split(/\r?\n/)) {
    const line = tidy(row.replace(/^\s*(?:[-*•]\s+|#+\s*|\d+[.)]\s+(?=[A-Z]+\s*:))/, '')); if (!line || /^(```|FORMAT|EXAMPLE|QUESTION\b|LOOK\s*[:：])/.test(line)) continue
    const m = HEADS.exec(line), k = m ? m[1].toUpperCase() : 'TEXT', rest = m ? line.slice(m[0].length) : line, cells = rest.split('|').map((x) => x.trim()); if (!rest) continue
    if (k !== 'CALC' && k !== 'NEXT') for (const x of rest.replace(/\{[^}]*\}|\[[^\]]*\]/g, ' ').match(/\d+(?:\.\d+)?(?=\s*(?:%|percent|points|lakh|crore))/gi) || []) nums.add(x)
    if (k === 'CALC') { const v = calc(cells[1] || '', C), label = show(cells[0] || ''); for (const x of (cells[1] || '').match(/\d+(?:\.\d+)?/g) || []) used.add(x); if (!label || !Number.isFinite(v)) continue; const it = [label, unit(v, cells[2] || 'rupees', say)]; const b = last('calc'); if (b) b.items.push(it); else blocks.push({ k: 'calc', head: last('tbl') ? '' : 'The numbers', items: [it] }); continue }
    if (k === 'NEXT') { for (const x of cells) { const t = show(x); if (t && t.length > 5 && next.length < 3) next.push(t) } continue }
    const c = cells.map(show); if (k === 'TABLE' ? c.every((x) => !x) : c.some((x) => x == null)) continue
    if (KIND[k]) { const [tone, head] = KIND[k], it = [tone, c[0], c.slice(1).filter(Boolean).join(', ')], b = blocks.find((q) => q.head === head); if (b) b.items.push(it); else blocks.push({ k: 'list', head, items: [it] }) }
    else if (k === 'TABLE') { if (c.every((x) => /^:?-*:?$/.test(x))) continue; const edge = c.length > 2 && c[0] === '' && c[c.length - 1] === '', r = (edge ? c.slice(1, -1) : c).map((x) => (x == null ? '–' : x)), b = last('tbl'); if (b) { if (b.rows.length < 12) b.rows.push(r.slice(0, b.head.length)) } else blocks.push({ k: 'tbl', top: last('calc') ? '' : 'The numbers', head: r.slice(0, 4), rows: [] }) }
    else { const t = c.filter(Boolean).join(' | '); blocks.push(k === 'SAY' && !blocks.some((b) => b.k === 'say') ? { k: 'say', t } : { k: 'p', t }) }
  }
  const good = blocks.filter((b) => b.k !== 'tbl' || b.rows.length); if (good.length && !good.some((b) => b.k === 'say')) { const i = good.findIndex((b) => b.k === 'p'); if (i >= 0) good[i] = { ...good[i], k: 'say' } }
  return { blocks: good, next, odd: [...nums].filter((x) => !inFacts(x) && !used.has(x)) }
}
