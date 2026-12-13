// Where the index names go under the "vs index" line in the summary card, so that no two ever touch.
// Each name sits centred under its own dot. Dots so close that their names would touch share one label:
// side by side ("Midcap 150 20.6% · Smallcap 250 20.9%") when that fits, else one under the other, lined up.
// A label never slides off its own dots; when the line is too short for that, neighbours share a label too.
//
// items: [{ px, lw }] in order along the line (px: where the dot is, lw: how wide its name is), w: the line's width.
// Returns the labels: [{ m: [indexes into items], stack, left, width, align: 'left' | 'center' | 'right' }]
export function benchLayout(items, w, { gap = 12, sep = 15 } = {}) {
  if (!items.length) return []
  let gs = []
  items.forEach((it, i) => {
    const g = gs[gs.length - 1], p = g && items[g.m[g.m.length - 1]]
    if (p && it.px - p.px < (p.lw + it.lw) / 2 + gap) g.m.push(i)
    else gs.push({ m: [i], stack: false })
  })
  const width = (g) => (g.stack ? Math.max(...g.m.map((i) => items[i].lw))
    : g.m.reduce((s, i) => s + items[i].lw, 0) + sep * (g.m.length - 1))
  const mid = (g) => (items[g.m[0]].px + items[g.m[g.m.length - 1]].px) / 2
  const out = (L, W) => gs.map((g, i) => {
    const left = Math.max(0, L[i]), at = (mid(g) - left) / W[i]
    const align = !g.stack ? 'left' : at < 0.34 ? 'left' : at > 0.66 ? 'right' : 'center'
    return { m: g.m, stack: g.stack, left, width: W[i], align }
  })
  for (let guard = 0; guard < 4 * items.length + 4; guard++) {
    const W = gs.map(width)
    // centred under its dots and inside the line, pushed apart from the left, then back from the right end
    const L = gs.map((g, i) => Math.min(Math.max(0, mid(g) - W[i] / 2), Math.max(0, w - W[i])))
    for (let i = 1; i < gs.length; i++) L[i] = Math.max(L[i], L[i - 1] + W[i - 1] + gap)
    for (let i = gs.length - 1; i >= 0; i--) L[i] = Math.min(L[i], (i === gs.length - 1 ? w : L[i + 1] - gap) - W[i])
    // the first label that starts before the line or has slid off its own dots, and the neighbour that pushed it
    let bad = -1, nb = -1
    for (let i = 0; i < gs.length && bad < 0; i++) {
      const c = mid(gs[i])
      if (L[i] < -0.5) { bad = i; nb = i + 1 < gs.length ? i + 1 : i - 1 }
      else if (c < L[i] - 2) { bad = i; nb = i > 0 ? i - 1 : i + 1 }
      else if (c > L[i] + W[i] + 2) { bad = i; nb = i + 1 < gs.length ? i + 1 : i - 1 }
    }
    if (bad < 0 || gs.length < 2 && gs[0].stack) return out(L, W)
    // fix it: a shared label goes one under the other first; else the two neighbours share one label
    const pair = [gs[bad], gs[nb]].filter(Boolean)
    const wide = pair.filter((g) => !g.stack && g.m.length > 1).sort((a, b) => width(b) - width(a))[0]
    if (wide) { wide.stack = true; continue }
    if (gs.length < 2) { gs[0].stack = true; continue }
    const a = Math.min(bad, nb)
    gs = [...gs.slice(0, a), { m: [...gs[a].m, ...gs[a + 1].m], stack: false }, ...gs.slice(a + 2)]
  }
  // no room at all (a very short line): everything as one list, one under the other
  const all = { m: items.map((_, i) => i), stack: true }
  gs = [all]
  const W = [width(all)]
  return out([Math.min(Math.max(0, mid(all) - W[0] / 2), Math.max(0, w - W[0]))], W)
}
