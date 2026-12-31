// The row of icons on top of every investment page: all of them together, mutual funds, stocks, then each kind the family
// holds (EPF, PPF, NPS, deposits, gold …), and Add. One tap goes from one to another, on a laptop and a phone alike. It stays at
// the top while the page is scrolled, as one slim line.
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { LayoutGrid, PieChart, CandlestickChart, Plus } from 'lucide-react'
import { useData } from '../context/DataContext'
import { isHeld } from '../utils/held'
import { kindsHeld, kindPath, ALL_PATH, at } from '../utils/otherKinds'
import { KIND_ICON } from './kindIcons'
import './invest-tabs.css'

const FIRST = [
  { to: ALL_PATH, also: ['/investments/other'], name: 'All', color: '#5fe0bd', I: LayoutGrid },
  { to: '/investments/mutual-funds', also: ['/investments/funds'], name: 'Mutual Funds', color: '#9b8cf8', I: PieChart },
  { to: '/investments/stocks', name: 'Stocks', color: '#818cf8', I: CandlestickChart },
]

export default function InvestTabs() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { otherInvList } = useData()
  const row = useRef(null), mark = useRef(null)
  const [slim, setSlim] = useState(false)       // the page is scrolled: icon and name on one line
  useEffect(() => {
    if (!mark.current || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver((e) => setSlim(!e[e.length - 1].isIntersecting))
    io.observe(mark.current)
    return () => io.disconnect()
  }, [])
  // the page open now stays in sight when the row slides sideways
  useEffect(() => { const el = row.current?.querySelector('[aria-current="page"]'); if (el) row.current.scrollLeft = Math.max(0, el.offsetLeft - row.current.clientWidth / 2 + el.offsetWidth / 2) }, [pathname, slim])
  const held = kindsHeld(otherInvList, isHeld).map((k) => ({ to: kindPath(k.key), name: k.name, color: k.color, I: KIND_ICON[k.key] }))
  const items = [...FIRST, ...held]
  return (
    <><i ref={mark} className="iv-mark" aria-hidden="true" />
    <div className={`iv-w${slim ? ' slim' : ''}`}><nav className="iv" aria-label="Investments" ref={row}>
      {items.map((x) => {
        const { to, also, name, color } = x, Icon = x.I
        const on = [to, ...(also || [])].some((p) => at(pathname, p))
        return <button key={to} type="button" className={`iv-it${on ? ' on' : ''}`} style={{ '--c': color }} aria-current={on ? 'page' : undefined} onClick={() => { if (!on || pathname !== to) navigate(to) }}><i><Icon size={19} /></i><span>{name}</span></button>
      })}
      <button type="button" className="iv-it add" style={{ '--c': '#94a3b8' }} onClick={() => navigate(`${ALL_PATH}?add=1`)}><i><Plus size={19} /></i><span>Add</span></button>
    </nav></div></>
  )
}
