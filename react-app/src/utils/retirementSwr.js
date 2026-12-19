// Safe withdrawal rate for a retirement goal: how much of the money can be spent in the first year, by how long it
// must last (life expectancy 85). The goal form sets a retirement goal's target from it (12 × monthly expenses ÷ rate,
// grown with inflation to the retirement date), and the retirement buckets read the spending that target was set for.
// Plain JS (no React): the goals engine also runs on the server (gas-webapp/GoalsEngine.js).

export const LIFE_EXPECTANCY = 85

export function getSWR(retirementAge) {
  const postRet = Math.max(5, LIFE_EXPECTANCY - (Number(retirementAge) || 60))
  if (postRet >= 40) return { rate: 0.030, pct: '3.0', multiplier: 33, label: 'Very early retirement' }
  if (postRet >= 35) return { rate: 0.033, pct: '3.3', multiplier: 30, label: 'Early retirement' }
  if (postRet >= 25) return { rate: 0.040, pct: '4.0', multiplier: 25, label: '30-year planning baseline' }
  if (postRet >= 18) return { rate: 0.050, pct: '5.0', multiplier: 20, label: 'Late retirement' }
  return { rate: 0.060, pct: '6.0', multiplier: 17, label: 'Very late retirement' }
}
