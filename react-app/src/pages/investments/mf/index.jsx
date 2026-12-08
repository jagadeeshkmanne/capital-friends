// Mutual Funds on phone and laptop (the laptop shows the same screens in its frame). MutualFundsPage passes the data
// and the dialogs in; this picks the screen from the URL. Screens not redesigned yet (Fund breakdown) still come from
// MutualFundsPhone.
import { lazy, Suspense, useEffect } from 'react'
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom'
import { useIsPhone } from '../../../components/native'
import { keepScroll } from '../../../utils/scrollKeep'
import './mf.css'
import { useMFView } from './model'
import { MFHome, MFPortfolio, MFFund, MFStops, MFBelow } from './screens'
import { MFDrifted, MFRebalance, MFTargets } from './rebal'
import { MFClosed, MFSold } from './txns'

const Older = lazy(() => import('../MutualFundsPhone'))

export default function MutualFundsNew(props) {
  const { setSelectedPortfolioId } = props
  const [sp, setSp] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const pid = sp.get('p'), fkey = sp.get('f'), fcode = sp.get('fund'), view = sp.get('v'), tab = sp.get('tab'), sold = sp.get('sold')
  useEffect(() => { setSelectedPortfolioId(pid || 'all') }, [pid, setSelectedPortfolioId])
  const v = useMFView({ portfolioData: props.portfolioData })
  const phone = useIsPhone()
  // on a laptop these open as a window over the page they came from, which keeps its place while it opens and closes
  const SUB = ['rebal', 'targets', 'stops', 'below']
  const keepFor = (q) => { const s = new URLSearchParams(q).toString(); keepScroll(location.pathname + (s ? `?${s}` : '')) }
  // Back goes one level up: fund → its portfolio → all portfolios (or wherever we came from)
  const back = () => {
    const win = !phone && SUB.includes(view)
    if (location.state?.cfFrom != null) {
      if (win) keepFor(location.state.cfFrom)
      return navigate(-1)
    }
    const up = view && (fkey || fcode) ? (fcode ? { fund: fcode } : { p: pid, f: fkey }) : (fkey || view) && pid ? { p: pid } : {}
    if (win) keepFor(up)
    setSp(up, { replace: true })
  }
  const open = (q) => {
    if (!phone && SUB.includes(q.v)) keepFor(q)
    setSp(q, { state: { cfFrom: sp.toString() } })
  }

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
  // Drifted, Rebalance, Targets, Fund house stops, Below high: the whole screen on a phone, a window on a laptop
  let sub = null
  if (view === 'rebal' && !fkey && !fcode) sub = q ? <MFRebalance key={'rb' + pid} q={q} v={v} props={props} open={open} back={back} /> : <MFDrifted v={v} props={props} open={open} back={back} />
  else if (view === 'targets' && q) sub = <MFTargets key={'tg' + pid} q={q} props={props} back={back} />
  else if (view === 'stops' && q) sub = <MFStops q={q} v={v} props={props} back={back} />
  else if (view === 'below' && (q || !pid)) sub = <MFBelow key={'bh' + (pid || '')} q={q} v={v} props={props} open={open} back={back} />
  if (sub && phone) return sub
  if (!sub && (view || tab === 'breakdown')) return <Suspense fallback={null}><Older {...props} /></Suspense>
  // the page itself (under the window, on a laptop)
  let page = null
  if (fcode) { const f = v.fundBy(fcode); if (f) page = <MFFund key={'all' + fcode} f={f} pid={null} v={v} props={props} open={open} back={back} /> }
  if (!page && fkey && pid) {
    const x = q?.pos.find((y) => y.key === fkey || `${y.pid}::${y.code}` === fkey || y.h.holdingId === fkey)
    const f = x && v.fundBy(x.code)
    if (f) page = <MFFund key={fkey} f={f} pid={pid} v={v} props={props} open={open} back={back} />
  }
  if (!page && q) page = <MFPortfolio key={pid} q={q} v={v} props={props} open={open} back={back} />
  // a portfolio not loaded yet: the older screens know how to wait for it
  if (!page && (pid || fkey)) page = <Suspense fallback={null}><Older {...props} /></Suspense>
  if (!page) page = <MFHome v={v} props={props} open={open} />
  // the same shape with or without the window, so the page under it is not built again when it opens or closes
  return <>{page}{sub}</>
}
