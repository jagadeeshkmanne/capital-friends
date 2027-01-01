// News (/news): what RBI and SEBI put out, in two lists. About what you hold: each release in plain words, with why it is shown.
// All news: every release our data project keeps (the last 90 days), as RBI and SEBI wrote it. Which of them are theirs is found on
// this device (utils/familyNews.js). Opening the page clears them from Home.
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Coins, Landmark, Percent, Scale, TriangleAlert, ScrollText, PiggyBank, ExternalLink, Newspaper, Eye, CircleCheck } from 'lucide-react'
import './investments/mf/mf.css'
import './news.css'
import { useMask } from '../context/MaskContext'
import { useNews } from '../hooks/useNews'
import { Tabs } from './investments/mf/ui'

const LOOK = { gold: [Coins, '#f5c04f'], bank: [Landmark, '#7cb4ff'], rate: [Percent, '#9b8cf8'], savings: [PiggyBank, '#4fd1a1'], order: [Scale, '#fb923c'], caution: [TriangleAlert, '#f28b9a'], rule: [ScrollText, '#7cb4ff'] }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], day = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return m ? `${d} ${MON[m - 1]}${y === new Date().getFullYear() ? '' : ` ${y}`}` : '' }
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`
const Pic = ({ kind }) => { const [I, c] = LOOK[kind] || [Newspaper, '#94a3b8']; return <i className="nw-i" style={{ '--c': c }}><I size={18} /></i> }
const Go = ({ x }) => <a className="nw-go" href={x.url} target="_blank" rel="noreferrer noopener">Read it at {x.by}<ExternalLink size={13} /></a>

export default function NewsPage() {
  const navigate = useNavigate(), [sp, setSp] = useSearchParams(), { mv } = useMask()
  const { ready, failed, mine, all, held, noRbi, seeAll } = useNews(), [n, setN] = useState(20), tab = sp.get('tab') === 'all' ? 'all' : 'mine'
  useEffect(() => { if (ready && tab === 'mine') seeAll() }, [ready, tab, seeAll])
  const companies = held.companies.filter((c) => c.what === 'shares').length, bonds = held.companies.length - companies, banks = new Set(held.banks.map((b) => b.name.toLowerCase())).size
  const watch = [held.gold.length && many(held.gold.length, 'gold bond'), banks && many(banks, 'bank'), companies && many(companies, 'stock'), bonds && many(bonds, 'bond'), held.homeLoan && 'your home loan', held.funds && 'your fund houses', held.savingsBonds && 'your RBI savings bonds'].filter(Boolean)
  return (
    <div className="mf-page nw">
      <Tabs items={[['mine', 'About what you hold', ready ? mine.length : null, Eye], ['all', 'All news', ready ? all.length + mine.length : null, Newspaper]]} cur={tab} onPick={(k) => setSp(k === 'all' ? { tab: 'all' } : {}, { replace: true })} />
      <div className="mf-tabbody">
        {!ready && <div className="mf-card mf-empty"><span>{failed ? 'The news could not be loaded. Please try again in a while.' : 'Loading the news…'}</span></div>}
        {ready && tab === 'mine' && (<>
          {mine.length > 0 && <div className="nw-l">{mine.map((x) => (
            <article key={x.id} className={`mf-card nw-c${x.act ? ' act' : ''}`}>
              <Pic kind={x.kind} />
              <div><small><em>{x.about}</em>{x.by} · {day(x.on)}</small><b>{x.title}</b><p>{x.text}</p>{x.worth > 0 && <p className="n">Your {mv(String(x.grams), 'units')} g: <strong>{mv(`₹${Math.round(x.worth).toLocaleString('en-IN')}`, 'amount')}</strong></p>}<Go x={x} /></div>
            </article>
          ))}</div>}
          {!mine.length && <div className="mf-card nw-none"><CircleCheck size={26} /><b>Nothing about what you hold</b><span>{watch.length ? 'RBI and SEBI have put out nothing about it in the last 90 days. When they do, it shows here and on Home.' : 'Add your stocks, bonds, gold bonds or bank accounts. News from RBI and SEBI about them then shows here.'}</span>{!watch.length && <button type="button" className="mf-btn pri" onClick={() => navigate('/investments/all')}>Add an investment</button>}</div>}
          {watch.length > 0 && <p className="nw-w"><Eye size={14} /><span>Looking out for news on {watch.length > 1 ? `${watch.slice(0, -1).join(', ')} and ${watch[watch.length - 1]}` : watch[0]}. This is checked on your device: nobody learns what you hold.</span></p>}
        </>)}
        {ready && tab === 'all' && (<>
          <div className="mf-card nw-a">{[...mine.map((x) => ({ ...x, title: x.said || x.title })), ...all].sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0)).slice(0, n).map((x) => <a key={x.id} href={x.url} target="_blank" rel="noreferrer noopener"><Pic kind={x.kind} /><span><b>{x.title}</b><small>{x.by} · {day(x.on)}</small></span><ExternalLink size={14} /></a>)}
            {all.length + mine.length > n && <button type="button" onClick={() => setN(n + 40)}>Older news ({all.length + mine.length - n})</button>}{all.length + mine.length === 0 && <p>No releases in the last 90 days.</p>}</div>
          <p className="nw-w"><Newspaper size={14} /><span>Releases of RBI and SEBI that can matter to a family: gold bonds, banks, interest rates, orders about companies, and warnings. The titles are theirs.</span></p>
        </>)}
        {ready && noRbi && <p className="nw-w amb"><TriangleAlert size={14} /><span>RBI’s news feed is not available just now. Its news shows here by itself when it is back.</span></p>}
      </div>
    </div>
  )
}
