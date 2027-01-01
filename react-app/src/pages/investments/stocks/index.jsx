// Stocks on phone and laptop: the same screens as Mutual Funds, picked from the URL (?p= a portfolio, ?p=…&s= a stock in it,
// ?s= a stock over every portfolio, ?sold= one no longer held). StocksPage passes the data and the dialogs in.
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom'
import '../mf/mf.css'
import { useIndexes } from '../../../utils/benchmarks'
import { cleanStock, loadStockCaps } from '../../../utils/fundStocks'
import { buildStocks, BENCH_IDS } from './model'
import { StocksHome, StockPortfolio, StockPage, StockSold } from './screens'

export default function Stocks(props) {
  const { portfolioData, highs } = props
  const bench = useIndexes(BENCH_IDS)
  const v = useMemo(() => buildStocks({ portfolioData, highs, bench }), [portfolioData, highs, bench])
  const [sp, setSp] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const pid = sp.get('p'), code = sp.get('s'), sold = sp.get('sold')
  // Back goes to the page this one was opened from, else one level up: stock → its portfolio → all of them
  const back = () => (location.state?.cfFrom != null ? navigate(-1) : setSp(pid && code ? { p: pid } : {}, { replace: true }))
  const open = (q) => setSp(q, { state: { cfFrom: sp.toString() } })
  // the Portfolios tab on a portfolio's page: back to the list where it was left, or the list itself
  const many = v.ports.length > 1
  const toList = () => {
    const from = location.state?.cfFrom != null ? new URLSearchParams(location.state.cfFrom) : null
    if (from && !['p', 's', 'sold'].some((k) => from.get(k)) && (from.get('tab') || (many ? 'portfolios' : 'stocks')) === 'portfolios') return navigate(-1)
    setSp(many ? {} : { tab: 'portfolios' }, { replace: true })
  }
  // each company's size, for the filter: it comes a moment after the page, and is kept in this browser
  const [caps, setCaps] = useState(null), any = v.stocks.length > 3
  useEffect(() => { let on = true; if (any) loadStockCaps().then((m) => { if (on) setCaps(m) }).catch(() => { /* the filter has no sizes then */ }); return () => { on = false } }, [any])
  const sizeOf = caps?.size ? (name) => caps.get(cleanStock(name).toLowerCase()) || 'Others' : null
  const all = { v, props: { ...props, sizeOf }, open, back }
  const gone = sold ? v.sold.find((o) => o.code === sold) : null
  if (gone) return <StockSold key={'sd' + sold} o={gone} {...all} />
  const q = pid ? v.portBy(pid) : null
  const x = code ? (q ? q.pos.find((y) => y.code === code) : v.stockBy(code)) : null
  if (x) return <StockPage key={(pid || 'all') + code} x={x} {...all} />
  if (q) return <StockPortfolio key={pid} q={q} {...all} toList={toList} />
  return <StocksHome v={v} props={all.props} open={open} />
}
