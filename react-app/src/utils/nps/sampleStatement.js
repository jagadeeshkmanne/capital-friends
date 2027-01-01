// Made-up NPS Transaction Statements in the layout of the NPS site's file (one tier and one financial year each), for the tests only.
// Every month `each` rupees go in on the 5th, split over the schemes; a small charge every quarter.
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], two = (n) => String(n).padStart(2, '0')
const dmy = (y, m, d) => `${two(d)}-${MON[m - 1]}-${y}`, rs = (n, sign = '') => `"${sign}${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}"`
export const E1 = 'HDFC PENSION FUND MANAGEMENT LIMITED SCHEME E - TIER I', C1 = 'HDFC PENSION FUND MANAGEMENT LIMITED SCHEME C - TIER I', G1 = 'HDFC PENSION FUND MANAGEMENT LIMITED SCHEME G - TIER I', E2 = 'HDFC PENSION FUND MANAGEMENT LIMITED SCHEME E - TIER II'

/** schemes: [{ name, nav (on the first day), grow (a year), share }]; from: '2023-04'; upto: '2026-12'. Returns { files: [{ fy, name, text }], paid: [[date, amount]], units: { name: n }, value } */
export function npsStatements({ tier = 1, who = 'RAVI KUMAR VERMA', pran = '110012345678', schemes, each = 5000, boss = 0, from = '2023-04', upto = '2026-12', out = null, wide = false }) {
  const [y1, m1] = from.split('-').map(Number), [y2, m2] = upto.split('-').map(Number), files = [], paid = [], units = {}, T = tier === 2 ? 'II' : 'I'
  schemes.forEach((s) => { units[s.name] = 0 })
  let all = 0, gone = 0, charges = 0
  for (let fy = m1 < 4 ? y1 - 1 : y1; fy <= (m2 < 4 ? y2 - 1 : y2); fy++) {
    const lines = Object.fromEntries(schemes.map((s) => [s.name, [[dmy(fy, 4, 1), 'Opening balance', '', '', units[s.name].toFixed(4)]]])), money = []
    let last = [fy, 4, 30]
    for (let k = 0; k < 12; k++) {
      const m = ((3 + k) % 12) + 1, y = m < 4 ? fy + 1 : fy
      if (y * 12 + m < y1 * 12 + m1 || y * 12 + m > y2 * 12 + m2) continue
      last = [y, m, new Date(y, m, 0).getDate()]
      const nav = (s) => s.nav * (1 + s.grow) ** ((y * 12 + m - y1 * 12 - m1) / 12)
      money.push([dmy(y, m, 5), `For ${MON[m - 1]} ${y}`, '"eNPS - Online (5000682), 1st Floor, Times Tower"', rs(each), rs(boss), rs(each + boss)]); paid.push([`${y}-${two(m)}-05`, each + boss]); all += each + boss
      schemes.forEach((s) => { const a = (each + boss) * s.share, u = Number((a / nav(s)).toFixed(4)); units[s.name] += u; lines[s.name].push([dmy(y, m, 5), 'By Voluntary Contributions', rs(a), nav(s).toFixed(4), u.toFixed(4)]) })
      if (m % 3 === 0) schemes.forEach((s) => { const u = Number((3 / nav(s)).toFixed(4)); units[s.name] -= u; charges += 3; lines[s.name].push([dmy(y, m, 25), `"Billing for Q${m / 3}, ${fy}-${fy + 1}"`, `(${(3).toFixed(2)})`, nav(s).toFixed(4), `(${u.toFixed(4)})`]) })
      if (out && out.on === `${y}-${two(m)}`) { const s = schemes[0], u = Number((out.a / nav(s)).toFixed(4)); units[s.name] -= u; gone += out.a; paid.push([`${y}-${two(m)}-20`, -out.a]); lines[s.name].push([dmy(y, m, 20), 'To Withdrawal due to Partial Withdrawal', rs(-out.a, '-'), nav(s).toFixed(4), `-${u.toFixed(4)}`]) }
    }
    const [y, m, d] = last, nav = (s) => s.nav * (1 + s.grow) ** ((y * 12 + m - y1 * 12 - m1 + 0.8) / 12), val = (s) => units[s.name] * nav(s), value = schemes.reduce((t, s) => t + val(s), 0), asOf = `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${d}, ${y}`
    schemes.forEach((s) => lines[s.name].push([dmy(y, m, d), 'Closing Balance', '', '', units[s.name].toFixed(4)]))
    const text = [`NPS Transaction Statement for Tier ${T} Account`, `,,,,Statement Generation Date : ${asOf.replace(',', '')} 10:15 AM`, `PRAN,'${pran}`, `Subscriber Name,SHRI ${who}`, 'Address,"12, Lake View Road, Hyderabad - 500081"', 'Scheme Choice - ACTIVE CHOICE', '', 'Investment Summary',
      `"Value of your Holdings (Investments) as on ${asOf} (in Rs)",No of Contributions,"Total Contribution in your account as on ${asOf} (in Rs)","Total Withdrawal as on ${asOf} (in Rs)","Total Notional Gain/Loss as on ${asOf} (in Rs)","Withdrawal/ deduction in units towards intermediary charges (in Rs)","Return on Investment (XIRR)"`,
      `${rs(value).replace('"', '"Rs ')},${paid.filter((x) => x[1] > 0).length},${rs(all).replace('"', '"Rs ')},${rs(gone).replace('"', '"Rs ')},${rs(value - all + gone).replace('"', '"Rs ')},${rs(charges).replace('"', '"Rs ')},9.12%`, '',
      'Investment Details - Scheme Wise Summary',
      ...(wide ? [['Particulars', 'References', ...schemes.map((s) => s.name)].join(','), ['Scheme wise Value of your Holdings (Investments) (in Rs)', 'E=U*N', ...schemes.map((s) => rs(val(s)))].join(','), ['Total Units', 'U', ...schemes.map((s) => units[s.name].toFixed(4))].join(','), [`NAV as on ${dmy(y, m, d)}`, 'N', ...schemes.map((s) => nav(s).toFixed(4))].join(',')]
        : [`Particulars,"Scheme wise Value of your Holdings (Investments) (in Rs)",Total Units,NAV as on ${dmy(y, m, d)}`, ...schemes.map((s) => [s.name, rs(val(s)), units[s.name].toFixed(4), nav(s).toFixed(4)].join(',')), `Total,${rs(value)}`]), '',
      'Contribution/Redemption Details during the selected period', "Date,Particulars,Uploaded By,Employee Contribution(Rs),Employer's Contribution(Rs),Total(Rs)", ...money.map((r) => r.join(',')), '',
      'Transaction Details',
      ...(wide ? [['Date', 'Particulars', 'Withdrawal/ deduction in units towards intermediary charges (Rs)', ...schemes.flatMap((s) => [`${s.name} Amount (Rs)`, `${s.name} NAV (Rs)`, `${s.name} Units`])].join(','), ...lines[schemes[0].name].map((r, i) => [r[0], r[1], '', ...schemes.flatMap((s) => lines[s.name][i].slice(2))].join(','))]
        : schemes.flatMap((s) => [s.name, 'Date,Description,Amount (in Rs),NAV,Units', ...lines[s.name].map((r) => r.join(',')), '']))].join('\r\n')
    files.push({ fy, name: `NPS_Tier${T}_${fy}-${two((fy + 1) % 100)}.csv`, text, value })
  }
  return { files, paid, units, value: files[files.length - 1].value, all, gone }
}
