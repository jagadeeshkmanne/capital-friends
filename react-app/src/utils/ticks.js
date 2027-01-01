// One rule for every filter of the app: what is ticked is what is shown. Everything is ticked at first. Picks that are empty
// are all of it, so what the family adds later is in it too; [NONE] is nothing. ids: everything a list has, in its order.
// Tests: ticks.test.js
export const NONE = '-'
export const isOn = (now, id) => !now?.length || now.includes(id)
/** the ones ticked */
export const ticked = (now, ids) => (now?.length ? ids.filter((x) => now.includes(x)) : ids)
/** what to keep when exactly these are ticked */
export const keepTicked = (on, ids) => { const l = ids.filter((x) => on.includes(x)); return l.length === ids.length ? [] : l.length ? l : [NONE] }
export const tapTick = (now, id, ids) => { const on = ticked(now, ids); return keepTicked(on.includes(id) ? on.filter((x) => x !== id) : [...on, id], ids) }

/** it in the fewest tags: what is in, or what is left out ({ id, out }). null: all of it, [] nothing */
export function tagsFor(now, ids) {
  const on = ticked(now, ids), off = ids.filter((x) => !on.includes(x))
  return !off.length ? null : off.length < on.length ? off.map((id) => ({ id, out: true })) : on.map((id) => ({ id, out: false }))
}
/** a tag taken away: what was left out is back; after the last one that was in, all of it */
export const dropTag = (now, { id, out }, ids) => { const on = ticked(now, ids), next = out ? [...on, id] : on.filter((x) => x !== id); return next.length ? keepTicked(next, ids) : [] }

// ── types with things inside (investments and their portfolios, fund types and their sub-types) ──
// src: { [type]: 1 (all of it) or [ids] (some of it) }; {} is every type, { [NONE]: 1 } none
/** 1, [ids] or 0 (not ticked) */
export const typeOn = (src, type) => (Object.keys(src).length ? src[type] || 0 : 1)
export function setType(src, type, v, types) {
  const all = { ...Object.fromEntries(types.map((t) => [t, typeOn(src, t)])), [type]: v }, on = types.filter((t) => all[t])
  return !on.length ? { [NONE]: 1 } : on.length === types.length && on.every((t) => all[t] === 1) ? {} : Object.fromEntries(on.map((t) => [t, all[t]]))
}
/** the ones ticked inside a type */
export const insideOf = (src, type, ids) => { const v = typeOn(src, type); return v === 1 ? ids : ids.filter((x) => (v || []).includes(x)) }
/** exactly these ticked inside it: none of them is the type itself off */
export const setInside = (src, type, on, ids, types) => { const l = ids.filter((x) => on.includes(x)); return setType(src, type, l.length === ids.length ? 1 : l.length ? l : 0, types) }
export const tapInside = (src, type, id, ids, types) => { const on = insideOf(src, type, ids); return setInside(src, type, on.includes(id) ? on.filter((x) => x !== id) : [...on, id], ids, types) }
/** the same as tagsFor: [{ type, out } or { type, id, out }]. A type ticked in part says what is in it */
export function typeTags(src, types, idsOf) {
  const whole = tagsFor(Object.keys(src).length ? types.filter((t) => src[t]).concat(NONE) : [], types)
  return whole && !whole.length ? [] : [...(whole || []).filter((t) => t.out || src[t.id] === 1).map((t) => ({ type: t.id, out: t.out })), ...types.filter((t) => Array.isArray(src[t])).flatMap((t) => (tagsFor(src[t], idsOf(t)) || []).map((x) => ({ ...x, type: t, alone: !!whole?.every((w) => !w.out) })))]
}
export function dropType(src, { type, id, out }, types, idsOf) {
  const next = id === undefined ? setType(src, type, out ? 1 : 0, types) : out ? tapInside(src, type, id, idsOf(type), types) : setInside(src, type, insideOf(src, type, idsOf(type)).filter((x) => x !== id), idsOf(type), types)
  return next[NONE] ? {} : next
}
