// Mutual Funds on phone and laptop (the laptop shows the same screens in its frame). MutualFundsPage passes the data
// and the dialogs in; this picks the screen from the URL. Screens not redesigned yet (Fund breakdown) still come from
// MutualFundsPhone.
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom'
import { useIsPhone } from '../../../components/native'
import { keepScroll } from '../../../utils/scrollKeep'
import './mf.css'
import { useMFView } from './model'
import { useFundExtras } from './useFundExtras'
import { useData } from '../../../context/DataContext'
import { MFHome, MFPortfolio, MFFund, MFStops, MFBelow } from './screens'
import { MFDrifted, MFRebalance, MFTargets } from './rebal'
import { MFClosed, MFSold } from './txns'
import { SubState } from './ui'

const Older = lazy(() => import('../MutualFundsPhone'))

export default function MutualFundsNew(props) {
  const { setSelectedPortfolioId } = props
  const [sp, setSp] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const pid = sp.get('p'), fkey = sp.get('f'), fcode = sp.get('fund'), view = sp.get('v'), tab = sp.get('tab'), sold = sp.get('sold')
  useEffect(() => { setSelectedPortfolioId(pid || 'all') }, [pid, setSelectedPortfolioId])
  const v0 = useMFView({ portfolioData: props.portfolioData })
  const { mfTransactions } = useData()
  const x = useFundExtras(v0, mfTransactions)   // each fund's type, and the same money in its index
  const v = useMemo(() => ({ ...v0, x }), [v0, x])
  const phone = useIsPhone()
  // Drifted, Rebalance, Targets, Fund house stops and Below high open as a dialog over the page they came from (like Add
  // family: a window on a laptop, a page sliding up on a phone); the page keeps its place while it opens and closes
  const SUB = ['rebal', 'targets', 'stops', 'below']
  const keepFor = (q) => { const s = new URLSearchParams(q).toString(); keepScroll(location.pathname + (s ? `?${s}` : '')) }
  // Back goes one level up: fund → its portfolio → all portfolios (or wherever we came from)
  const back = () => {
    const win = SUB.includes(view)
    if (location.state?.cfFrom != null) {
      if (win) keepFor(location.state.cfFrom)
      return navigate(-1)
    }
    const up = view && (fkey || fcode) ? (fcode ? { fund: fcode } : { p: pid, f: fkey }) : (fkey || view) && pid ? { p: pid } : {}
    if (win) keepFor(up)
    setSp(up, { replace: true })
  }
  const open = (q) => {
    if (SUB.includes(q.v)) keepFor(q)
    setSp(q, { state: { cfFrom: sp.toString() } })
  }
  // a fund page switching between its portfolios (All / one portfolio): the same page, so Back does not walk through each
  const swap = (q) => setSp(q, { replace: true, state: location.state })
  // to a portfolio's page from a fund page: when that is the page the fund was opened from, go back to it instead of
  // opening it again, so Back never walks a loop (portfolio → fund → the same portfolio → fund …)
  const toPortfolio = (portfolioId) => {
    const from = new URLSearchParams(location.state?.cfFrom ?? '-')
    if (location.state?.cfFrom != null && from.get('p') === portfolioId && !from.get('f') && !from.get('fund') && !from.get('v')) return navigate(-1)
    open({ p: portfolioId })
  }
  // the Portfolios tab on a portfolio's page: back to the list where it was left, or the list itself
  const toList = () => {
    const from = location.state?.cfFrom
    if (from != null && !['p', 'f', 'fund', 'v', 'tab', 'sold'].some((k) => new URLSearchParams(from).get(k))) return navigate(-1)
    setSp({}, { replace: true })
  }

  // the dialog for a URL (null when the URL has none)
  const subFor = (s) => {
    const p = s.get('p'), fk = s.get('f'), fc = s.get('fund'), vw = s.get('v'), qq = p ? v.portBy(p) : null
    if (vw === 'rebal' && !fk && !fc) return qq ? <MFRebalance key={'rb' + p} q={qq} v={v} props={props} open={open} back={back} /> : <MFDrifted key="drifted" v={v} props={props} open={open} back={back} />
    if (vw === 'targets' && qq) return <MFTargets key={'tg' + p} q={qq} props={props} back={back} />
    if (vw === 'stops' && qq) return <MFStops key={'st' + p} q={qq} v={v} props={props} back={back} />
    if (vw === 'below' && (qq || !p)) return <MFBelow key={'bh' + (p || '')} q={qq} v={v} props={props} open={open} back={back} />
    return null
  }
  const sub = subFor(sp)
  // phones: after Back the dialog slides down like Add family does, so the last one stays until it has gone
  const subUrl = sub ? sp.toString() : ''
  const [held, setHeld] = useState('')
  if (subUrl && subUrl !== held) setHeld(subUrl)
  const closing = phone && !sub && held ? subFor(new URLSearchParams(held)) : null
  const gone = useCallback(() => setHeld(''), [])
  const isClosing = !!closing
  const subState = useMemo(() => ({ closing: isClosing, gone }), [isClosing, gone])
  // a dialog opening or closing over the same page (also with the phone's Back gesture) leaves that page where it was
  const pageId = fcode ? `fund:${fcode}` : pid ? `p:${pid}:${fkey || ''}` : 'home'
  const last = useRef({ pageId, sub: !!sub })
  useLayoutEffect(() => {
    if ((sub || last.current.sub) && last.current.pageId === pageId) keepScroll(location.pathname + location.search)
    last.current = { pageId, sub: !!sub }
  }, [location.pathname, location.search])   // eslint-disable-line react-hooks/exhaustive-deps

  // the older links (?v=history, ?v=growth) are tabs of the page now
  const asTab = { history: 'txns', growth: 'insights' }[view]
  useEffect(() => {
    if (!asTab) return
    const n = new URLSearchParams(sp); n.delete('v'); n.set('tab', asTab)
    setSp(n, { replace: true, state: location.state })
  }, [asTab])   // eslint-disable-line react-hooks/exhaustive-deps
  if (asTab) return null

  if (sold) return <MFSold key={'sd' + sold} code={sold} v={v} props={props} open={open} back={back} />
  const q = pid ? v.portBy(pid) : null
  const closed = pid && !q && !fkey && !view ? v.closed.find((c) => c.portfolioId === pid) : null
  if (closed) return <MFClosed key={'cl' + pid} c={closed} v={v} props={props} open={open} back={back} />
  if (!sub && (view || tab === 'breakdown')) return <Suspense fallback={null}><Older {...props} /></Suspense>
  // the page itself (under the dialog)
  let page = null
  if (fcode) { const f = v.fundBy(fcode); if (f) page = <MFFund key={'all' + fcode} f={f} pid={null} v={v} props={props} open={open} swap={swap} toPortfolio={toPortfolio} back={back} /> }
  if (!page && fkey && pid) {
    const x = q?.pos.find((y) => y.code === fkey || y.key === fkey || `${y.pid}::${y.code}` === fkey || y.h.holdingId === fkey)
    const f = x && v.fundBy(x.code)
    if (f) page = <MFFund key={fkey} f={f} pid={pid} v={v} props={props} open={open} swap={swap} toPortfolio={toPortfolio} back={back} />
  }
  if (!page && q) page = <MFPortfolio key={pid} q={q} v={v} props={props} open={open} back={back} toList={toList} />
  // a portfolio not loaded yet: the older screens know how to wait for it
  if (!page && (pid || fkey)) page = <Suspense fallback={null}><Older {...props} /></Suspense>
  if (!page) page = <MFHome v={v} props={props} open={open} />
  // the same shape with or without the dialog, so neither the page under it nor the dialog is built again when it opens or closes
  return <>{page}<SubState.Provider value={subState}>{sub || closing}</SubState.Provider></>
}
