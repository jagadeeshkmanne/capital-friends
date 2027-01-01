// Home's "Needs you" (needsModel.js works it out), under the net worth and above the tiles: To do, then To decide, each
// line with its page's icon, what it is, one line of detail and its button. A phone shows two lines a group (the rest
// under "N more"); wider, four, and two to a row on a laptop. Nothing waiting: one quiet line says so.
import { lazy, Suspense, useMemo, useState } from 'react'
import { ShieldCheck, CreditCard, HandCoins, ShieldPlus, PieChart, Gem, Target, LifeBuoy, TreePalm, Bell, ClipboardCheck, TrendingDown, Newspaper, Wheat, ChevronRight, BellRing, CircleCheck } from 'lucide-react'
import Modal from '../../components/Modal'
import { useNews } from '../../hooks/useNews'
import { buildNeeds } from './needsModel'
import './needs-you.css'

const MFRebalanceDialog = lazy(() => import('../../components/forms/MFRebalanceDialog'))
const ICONS = { ShieldCheck, CreditCard, HandCoins, ShieldPlus, PieChart, Gem, Target, LifeBuoy, TreePalm, Bell, ClipboardCheck, TrendingDown, Newspaper, Wheat }

function Line({ r, onOpen }) {
  const Icon = ICONS[r.icon] || Target
  return (
    <button type="button" className="ny-r" style={{ '--c': r.color }} onClick={() => onOpen(r)}>
      <span className="ny-ic" aria-hidden="true"><Icon /></span>
      <span className="ny-tx"><b>{r.title}</b>{r.detail && <small>{r.detail}</small>}</span>
      <span className="ny-go">{r.action}<ChevronRight aria-hidden="true" /></span>
    </button>
  )
}

function Group({ title, tone, rows, onOpen, onMore }) {
  if (!rows.length) return null
  return (
    <div className={`ny-g ${tone}`}>
      <h3 className="ny-gt"><i aria-hidden="true" />{title}<em className="n">{rows.length}</em></h3>
      <div className="ny-l">{rows.slice(0, 4).map((r) => <Line key={r.key} r={r} onOpen={onOpen} />)}</div>
      {rows.length > 2 && (
        <button type="button" className={`ny-more${rows.length > 4 ? '' : ' sm-only'}`} onClick={onMore}>
          <span className="ny-m-lg">{rows.length - 4} more</span><span className="ny-m-sm">{rows.length - 2} more</span><ChevronRight aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export default function NeedsYou({ actions, plan, below, hasMF, hasMoney, navigate }) {
  const { open: news } = useNews(hasMoney)
  const { todo, decide } = useMemo(() => buildNeeds({ actions, plan, below, hasMF, news }), [actions, plan, below, hasMF, news])
  const [dialog, setDialog] = useState(null)
  const open = (r) => (r.dialog ? setDialog(r.dialog) : r.to && navigate(r.to))
  const all = () => navigate('/action-items')
  if (!todo.length && !decide.length) {
    return hasMoney ? <p className="ny-clear"><CircleCheck aria-hidden="true" />Nothing needs you today</p> : null
  }
  return (
    <section className="ny" aria-label="Needs you">
      <header className="ny-h">
        <h2 className="ny-t"><span className="ny-hi" aria-hidden="true"><BellRing /></span>Needs you</h2>
        <button type="button" className="ny-all" onClick={all}>All action items<ChevronRight aria-hidden="true" /></button>
      </header>
      <div className="ny-gs">
        <Group title="To do" tone="todo" rows={todo} onOpen={open} onMore={all} />
        <Group title="To decide" tone="dec" rows={decide} onOpen={open} onMore={all} />
      </div>
      <Modal open={dialog === 'rebalance'} onClose={() => setDialog(null)} title="Target split" wide>
        {dialog === 'rebalance' && <Suspense fallback={null}><MFRebalanceDialog /></Suspense>}
      </Modal>
    </section>
  )
}
