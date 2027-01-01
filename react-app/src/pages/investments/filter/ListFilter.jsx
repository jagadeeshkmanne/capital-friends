// The filter of a list of investments, as in Reports: a button, on a laptop a panel over the side menu, on a phone a sheet, and what is picked as
// tags over the list (a tap takes one away). What is ticked is what is shown, all of it at first (utils/ticks.js), and every tick changes the list at
// once. What can be picked: model.js and groups.js.
//   const filter = useListFilter({ items, groups, kinds, sp, setT, noun }); <ListTools filter={filter} … />
// kinds: a list of funds also has its types and sub-types (two levels, ../mf/useFundExtras.js: ?ty= and ?st=, as older links have them)
import { useRef, useState } from 'react'
import { Blend, Coins, Globe, Landmark, Layers, SlidersHorizontal, TrendingUp, X } from 'lucide-react'
import { Sheet, useIsPhone } from '../../../components/native'
import { Finer, Group, Opens, Row } from '../../reports/filters'
import LeftPanel from '../../reports/LeftPanel'
import '../../reports/reports.css'
import './list-filter.css'
import { daysOf, idsIn, keeper, offers, param, readPicks, tapPick } from './model'
import When from '../../accounts/spending/When'
import '../../accounts/spending/when.css'
import { quickRanges, rangeName } from '../../../utils/spending'
import { NONE, dropTag, dropType, insideOf, setInside, setType, tagsFor, tapInside, typeOn, typeTags } from '../../../utils/ticks'
import { kindParams, pickedKind, typesOf } from '../mf/useFundExtras'

/** each main fund type's icon and colour */
const LOOK = { Equity: [TrendingUp, '#9b8cf8'], Debt: [Landmark, '#7cb4ff'], Hybrid: [Blend, '#5fe0bd'], 'Gold & silver': [Coins, '#f5c04f'], Overseas: [Globe, '#f79ac0'] }
const Face = ({ name, i }) => <i className={`rf-av p${i % 6}`} aria-hidden="true">{String(name || '?')[0]}</i>
const LEAST = 4   // a list shorter than this needs no filter
/** from which day to which, as in Actual spending */
function Days({ g, items, on, onPick }) {
  const [now] = useState(() => new Date()), list = items.map((x) => ({ date: g.day(x) })), { from, to } = daysOf(on)
  return <When from={from} to={to} quick={quickRanges(list, now)} last={list.reduce((m, x) => (x.date > m ? x.date : m), '')} now={now} onPick={onPick} />
}

export function useListFilter({ items, groups, kinds = false, sp, setT, noun }) {
  const [open, setOpen] = useState(false), [at, setAt] = useState(''), btn = useRef(null), phone = useIsPhone()
  const picks = readPicks(groups, items, sp), cur = kinds ? pickedKind(items, sp) : { src: {}, types: [], keep: () => true }, fits = keeper(groups, picks), keep = (x) => cur.keep(x) && fits(x)
  const shown = offers(groups, items, picks, cur.keep), types = kinds ? typesOf(items, items.filter(fits)) : [], subsOf = (t) => types.find((x) => x.name === t)?.subs.map((s) => s.name) || []
  const many = items.filter(keep).length, two = types.length > 1 || types.some((t) => t.subs.length > 1)
  const put = (g, l) => setT({ [g.key]: param(l) }), kind = (src) => setT(kindParams(src)), not = (out, t) => `${out ? 'Without ' : ''}${t}`

  // what is picked, in the fewest words
  const tags = [
    ...(cur.src[NONE] ? [['none', 'No category', () => kind({})]] : typeTags(cur.src, cur.types, subsOf).map((t) => [`${t.type}/${t.id || ''}`, t.id ? not(t.out, t.out || t.alone ? t.id : `${t.type}: ${t.id}`) : t.out ? `Without ${t.type.toLowerCase()}` : `All ${t.type.toLowerCase()}`, () => kind(dropType(cur.src, t, cur.types, subsOf))])),
    ...groups.flatMap((g) => {
      const l = picks[g.key]; if (!l.length) return []
      if (g.day) return [[g.key, rangeName(daysOf(l), true), () => put(g, [])]]
      if (g.one) return [[g.key, `${g.say || ''}${g.one.find(([x]) => x === l[0])[1]}`, () => put(g, [])]]
      const ids = idsIn(g, items), some = tagsFor(l, ids) || []
      return some.length ? some.map((t) => [`${g.key}:${t.id}`, not(t.out, g.name ? g.name(t.id) : t.id), () => put(g, dropTag(l, t, ids))]) : [[g.key, `${g.title}: none`, () => put(g, [])]]
    }),
  ], n = tags.length
  if (!n && (items.length < LEAST || (!shown.length && !two))) return { keep, n: 0 }
  const clear = () => setT(Object.fromEntries([...groups.map((g) => [g.key, null]), ...(kinds ? [['ty', null], ['st', null]] : [])]))
  const close = () => { setOpen(false); btn.current?.focus({ preventScroll: true }) }

  const body = (
    <div className="rf lf">
      {two && <Group title="Category" all={{ on: !Object.keys(cur.src).length, set: (yes) => kind(yes ? {} : { [NONE]: 1 }) }}>{types.map((t) => {
        const [I, c] = LOOK[t.name] || [Layers, '#94a3b8'], on = typeOn(cur.src, t.name), subs = subsOf(t.name), inside = insideOf(cur.src, t.name, subs)
        return <Opens key={t.name} on={!!on} part={Array.isArray(on)} tap={() => kind(setType(cur.src, t.name, on === 1 ? 0 : 1, cur.types))} only={() => kind(setType({ [NONE]: 1 }, t.name, 1, cur.types))} icon={<i className="lf-k" style={{ '--c': c }}><I size={14} /></i>} name={t.name} side={t.n} open={at === t.name} flip={() => setAt(at === t.name ? '' : t.name)}
          lists={[{ title: t.name, items: t.subs.map((s) => ({ id: s.name, name: s.name, side: s.n })), on: (x) => inside.includes(x), odd: (x) => !!on && !!tagsFor(on === 1 ? [] : on, subs)?.some((g) => g.id === x), tap: (x) => kind(tapInside(cur.src, t.name, x, subs, cur.types)), only: (x) => kind(setInside({ [NONE]: 1 }, t.name, [x], subs, cur.types)) }]} />
      })}</Group>}
      {shown.map((g) => { const l = picks[g.key], tap = (id) => put(g, tapPick(g, l, id, items)), only = (id) => put(g, [id])
        return <Group key={g.key} title={g.title} all={g.day || g.one ? null : { on: !l.length, set: (yes) => put(g, yes ? [] : [NONE]) }}>
          {g.day ? <Days g={g} items={items} on={l} onPick={(r) => put(g, r.from ? [`${r.from}..${r.to}`] : [])} />
            : g.one ? <div className={`lf-q${g.rows.length % 2 ? '' : ' three'}`} role="group" aria-label={g.title}><button type="button" aria-pressed={!l.length} onClick={() => put(g, [])}>Any</button>{g.rows.map((r) => <button key={r.id} type="button" aria-pressed={r.on} disabled={!r.n && !r.on} onClick={() => tap(r.id)}>{r.name}<em className="n">{r.n}</em></button>)}</div>
              : g.face ? <div role="group" aria-label={g.title}>{g.rows.map((r, i) => <Row key={r.id} on={r.on} icon={<Face name={r.name} i={i} />} label={r.name} side={r.n} onClick={() => tap(r.id)} only={() => only(r.id)} />)}</div>
                : <Finer x={{ title: g.title, items: g.rows.map((r) => ({ id: r.id, name: r.name, side: r.n })), on: (id) => g.rows.find((r) => r.id === id).on, odd: (id) => g.rows.find((r) => r.id === id).odd, tap, only }} />}
        </Group> })}
    </div>
  )
  return {
    keep, n, clear,
    button: <button ref={btn} type="button" className={`mf-btn lf-b${open ? ' open' : ''}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}><SlidersHorizontal size={16} />Filter{n > 0 && <em>{n}</em>}</button>,
    tags: n > 0 && <div className="rf-tags lf-t">{tags.map(([k, t, off]) => <button key={k} type="button" onClick={off} aria-label={`Remove ${t}`}>{t}<X size={13} /></button>)}{n > 1 && <button type="button" className="clr" onClick={clear}>Clear all</button>}</div>,
    panel: phone
      ? <Sheet open={open} onClose={() => setOpen(false)} title="Filter" footer={<div className="mf-page mf-sheet rp" style={{ paddingBottom: 0 }}><button type="button" className="mf-btn pri w-full justify-center" style={{ height: 46 }} onClick={() => setOpen(false)}>Show {many} {many === 1 ? noun[0] : noun[1]}</button></div>}><div className="mf-page mf-sheet rp">{body}</div></Sheet>
      : open && <LeftPanel onClose={close} label={`Which ${noun[1]} to show`}>{body}</LeftPanel>,
  }
}
