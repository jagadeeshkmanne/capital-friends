// Stocks on phones (Ionic, Groww style), the same page as on the laptop:
//   portfolio picker (All Portfolios or one), one summary card, Holdings (n) | Transactions (n) tabs,
//   Buy / Sell / Import / New portfolio / Edit / Delete all stocks from the + and ⋮ menus.
//   Pick a portfolio and it opens its own screen (Back returns to All Portfolios) with Buy and Sell at the bottom.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import '../../phone/ionic-setup'
import { IonSegment, IonSegmentButton, IonLabel, IonList, IonItem, IonButton, IonActionSheet, IonListHeader, IonRippleEffect } from '@ionic/react'
import { Plus, MoreVertical, ArrowDownLeft, ArrowUpRight, Eye, EyeOff, BarChart3, ChevronDown, Check } from 'lucide-react'
import { StockLead, PortfolioLead } from '../../phone/LeadIcon'
import PhoneSheet from '../../phone/PhoneSheet'
import { formatINR } from '../../data/familyData'
import { useMask } from '../../context/MaskContext'
import { Screen, FadeIn, setPhoneBar } from '../../components/native'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const signed = (v) => `${v >= 0 ? '+' : '−'}${formatINR(Math.abs(v || 0))}`
const pctTxt = (v) => `${v >= 0 ? '+' : ''}${(v || 0).toFixed(2)}%`
const upCls = (v) => (v >= 0 ? 'text-emerald-400' : 'text-rose-400')
const parseD = (s) => { const d = new Date(s); return Number.isFinite(d.getTime()) ? d : null }
const invOf = (h) => (Number(h.totalInvestment) > 1 ? Number(h.totalInvestment) : Number(h.currentValue) || 0)

function TopTabs({ value, onChange, options }) {
  return (
    <div className="cf-top-tabs-wrap -mx-4 mt-3 mb-1">
      <IonSegment value={value} onIonChange={(e) => onChange(String(e.detail.value))} className="cf-top-tabs" scrollable>
        {options.map(([k, l]) => <IonSegmentButton key={k} value={k}><IonLabel>{l}</IonLabel></IonSegmentButton>)}
      </IonSegment>
    </div>
  )
}
function KV({ k, v, cls = '' }) {
  return <div className="flex items-baseline justify-between gap-3 py-[7px]"><span className="text-[15px] text-[var(--ion-text-color)]">{k}</span><span className={`text-[15px] font-semibold tabular-nums text-right ${cls || 'text-[var(--ion-text-color)]'}`}>{v}</span></div>
}
const Dash = () => <div className="my-2 border-t border-dashed border-[var(--ion-color-step-250)]" />

// the portfolio dropdown of the laptop page: tap to switch between All Portfolios and one portfolio
function PickChip({ label, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-label="Choose portfolio" className="ion-activatable relative mt-1 flex w-full items-center gap-2 overflow-hidden rounded-xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] px-3.5 py-2.5 text-left">
      <BarChart3 size={16} className="shrink-0 text-violet-400" />
      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[var(--ion-text-color)]">{label}</span>
      <ChevronDown size={16} className="shrink-0 text-[var(--ion-color-medium)]" />
      <IonRippleEffect />
    </button>
  )
}

function SummaryCard({ count, s }) {
  const { masked, toggleMask } = useMask()
  return (
    <div className="mt-3 rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] px-4 pt-4 pb-2">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[12px] font-semibold tracking-[0.14em] text-[var(--ion-color-medium)]">STOCKS ({count})</div>
          <div className="mt-0.5 text-[28px] font-bold tracking-tight tabular-nums text-[var(--ion-text-color)]">{formatINR(s.current)}</div>
        </div>
        <button type="button" onClick={toggleMask} aria-label="Hide numbers" className="ion-activatable relative overflow-hidden flex h-10 w-10 items-center justify-center rounded-full border border-[var(--ion-color-step-200)] text-[var(--ion-text-color)]">{masked ? <EyeOff size={18} /> : <Eye size={18} />}<IonRippleEffect /></button>
      </div>
      <Dash />
      <KV k="Total returns" v={`${signed(s.totalPL)} (${pctTxt(s.totalPLPct)})`} cls={upCls(s.totalPL)} />
      <KV k="Invested" v={formatINR(s.invested)} />
      <KV k="Unrealised P&L" v={`${signed(s.unrealizedPL)}${s.unrealizedPLPct != null ? ` (${pctTxt(s.unrealizedPLPct)})` : ''}`} cls={upCls(s.unrealizedPL)} />
      <KV k="Realised P&L" v={signed(s.realizedPL)} cls={upCls(s.realizedPL)} />
    </div>
  )
}

const MODES = [['current', 'Current (Invested)'], ['returns', 'Returns (%)'], ['price', 'Price (Avg)']]
function Rows({ holdings, sub, onBuy }) {
  const [mode, setMode] = useState(() => { try { return localStorage.getItem('cf-stk-col2') || 'current' } catch { return 'current' } })
  const next = () => { const i = MODES.findIndex(([m]) => m === mode); const m = MODES[(i + 1) % MODES.length][0]; setMode(m); try { localStorage.setItem('cf-stk-col2', m) } catch { /* ignore */ } }
  const list = [...holdings].sort((a, b) => (b.currentValue || 0) - (a.currentValue || 0))
  if (!list.length) {
    return (
      <div className="flex flex-col items-center gap-1 py-10 text-center">
        <BarChart3 size={28} className="text-[var(--ion-color-medium)]" />
        <p className="mt-1 text-[14px] text-[var(--ion-color-medium)]">No holdings</p>
        <IonButton fill="clear" color="success" onClick={onBuy}>Buy your first stock</IonButton>
      </div>
    )
  }
  return (
    <>
      <div className="flex items-center justify-between px-1 pt-4 pb-1">
        <span className="text-[13px] text-[var(--ion-color-medium)]">{list.length} stock{list.length === 1 ? '' : 's'}</span>
        <button type="button" onClick={next} className="flex items-center gap-1.5 rounded-full border border-[var(--ion-border-color)] px-3 py-1 text-[13px] font-semibold text-[var(--ion-text-color)]" aria-label="Switch what the numbers show">
          <span className="text-[var(--ion-color-medium)]">‹ ›</span><span>{MODES.find(([m]) => m === mode)?.[1]}</span>
        </button>
      </div>
      <IonList lines="full" className="cf-flat -mx-4">
        {list.map((h) => {
          const inv = invOf(h), pl = (h.currentValue || 0) - inv, plPct = inv > 0 ? (pl / inv) * 100 : 0
          return (
            <IonItem key={`${h.portfolioId}-${h.symbol}`} detail={false} onClick={next}>
              <StockLead name={h.companyName || h.symbol} />
              <IonLabel className="!my-3.5">
                <h3 className="!text-[15px] !font-medium !whitespace-normal !leading-snug">{h.companyName || h.symbol}</h3>
                <p className="!mt-1">{h.quantity} shares · {h.symbol}{sub ? ` · ${sub(h)}` : ''}</p>
              </IonLabel>
              <div slot="end" className="ml-2 shrink-0 text-right tabular-nums">
                {mode === 'returns'
                  ? <><div className="text-[15px] font-semibold text-[var(--ion-text-color)]">{signed(pl)}</div><div className={`mt-0.5 text-[12.5px] font-semibold ${upCls(pl)}`}>({pctTxt(plPct)})</div></>
                  : mode === 'current'
                    ? <><div className="text-[15px] font-semibold text-[var(--ion-text-color)]">{formatINR(h.currentValue)}</div><div className="mt-0.5 text-[12.5px] text-[var(--ion-color-medium)]">({formatINR(inv)})</div></>
                    : <><div className="text-[15px] font-semibold text-[var(--ion-text-color)]">₹{Number(h.currentPrice || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div><div className="mt-0.5 text-[12.5px] text-[var(--ion-color-medium)]">(₹{Number(h.avgBuyPrice || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })})</div></>}
              </div>
            </IonItem>
          )
        })}
      </IonList>
    </>
  )
}

// Transactions: net amount, brokerage, realised P&L on sells and unrealised P&L on buys, notes (all as on the laptop page)
function Activity({ txns, curPrice, sub, onOpen, onBuy }) {
  const [n, setN] = useState(40)
  const groups = useMemo(() => {
    const out = []
    for (const t of txns.slice(0, n)) {
      const d = parseD(t.date)
      const k = d ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : 'Earlier'
      if (!out.length || out[out.length - 1].k !== k) out.push({ k, list: [] })
      out[out.length - 1].list.push({ ...t, d })
    }
    return out
  }, [txns, n])
  if (!txns.length) {
    return (
      <div className="flex flex-col items-center gap-1 py-10 text-center">
        <p className="text-[14px] text-[var(--ion-color-medium)]">No transactions yet</p>
        <IonButton fill="clear" color="success" onClick={onBuy}>Make your first purchase</IonButton>
      </div>
    )
  }
  return (
    <>
      {groups.map((g) => (
        <div key={g.k}>
          <IonListHeader className="!pl-1"><IonLabel className="cf-group">{g.k}</IonLabel></IonListHeader>
          <IonList inset lines="inset" className="cf-inset !mx-0">
            {g.list.map((t, i) => {
              const sell = String(t.type).toUpperCase() === 'SELL'
              const I = sell ? ArrowUpRight : ArrowDownLeft
              const cp = curPrice[`${t.portfolioId}:${t.symbol}`]
              const hasRPL = sell && t.realizedPL != null
              const hasUPL = !sell && cp > 0 && t.pricePerShare > 0 && t.quantity > 0
              const pl = hasRPL ? t.realizedPL : hasUPL ? (cp - t.pricePerShare) * t.quantity : null
              const plPct = hasUPL ? ((cp - t.pricePerShare) / t.pricePerShare) * 100 : null
              return (
                <IonItem key={t.transactionId || i} button={!!onOpen && !!t.transactionId} detail={false} onClick={() => t.transactionId && onOpen?.(t)}>
                  <span slot="start" style={{ marginInlineEnd: 14 }} className={`flex h-10 w-10 items-center justify-center rounded-full ${sell ? 'bg-rose-500/15 text-rose-400' : 'bg-emerald-500/15 text-emerald-400'}`}><I size={18} /></span>
                  <IonLabel className="!my-2.5">
                    <h3 className="!text-[15px] !font-semibold !whitespace-normal">{t.companyName || t.symbol}</h3>
                    <p className="!whitespace-normal">{sell ? 'Sold' : 'Bought'} · {t.d ? `${t.d.getDate()} ${MONTHS[t.d.getMonth()]}` : t.date} · {t.symbol}{sub ? ` · ${sub(t)}` : ''}</p>
                    {t.brokerage > 0 && <p className="!whitespace-normal">Brokerage {formatINR(t.brokerage)}</p>}
                    {t.notes && <p className="!whitespace-normal">{t.notes}</p>}
                  </IonLabel>
                  <div slot="end" className="ml-2 shrink-0 text-right tabular-nums">
                    <p className="text-[15px] font-semibold text-[var(--ion-text-color)]">{formatINR(t.netAmount ?? t.totalAmount)}</p>
                    <p className="text-[12.5px] text-[var(--ion-color-medium)]">{t.quantity} @ ₹{Number(t.pricePerShare || 0).toLocaleString('en-IN')}</p>
                    {pl != null && <p className={`text-[12.5px] font-semibold ${upCls(pl)}`}>P&L {signed(pl)}{plPct != null ? ` (${pctTxt(plPct)})` : ''}</p>}
                  </div>
                </IonItem>
              )
            })}
          </IonList>
        </div>
      ))}
      {txns.length > n && <IonButton expand="block" fill="clear" onClick={() => setN(n + 60)}>Show more</IonButton>}
    </>
  )
}

const sumOf = (list) => {
  const invested = list.reduce((t, p) => t + p.invested, 0), current = list.reduce((t, p) => t + p.current, 0)
  const unrealizedPL = list.reduce((t, p) => t + p.unrealizedPL, 0), realizedPL = list.reduce((t, p) => t + p.realizedPL, 0)
  const totalPL = unrealizedPL + realizedPL
  return { invested, current, unrealizedPL, realizedPL, totalPL, totalPLPct: invested > 0 ? (totalPL / invested) * 100 : 0, unrealizedPLPct: invested > 0 ? (unrealizedPL / invested) * 100 : 0 }
}

// the page body, the same for All Portfolios and for one portfolio
function Body({ p, portfolioData, holdings, txns, curPrice, pname, mv, onPick, onTxn, onBuy }) {
  const [tab, setTab] = useState('holdings')
  const multi = !p && portfolioData.length > 1
  const sub = multi ? (h) => pname[h.portfolioId] : null
  return (
    <div className="pb-6">
      <PickChip label={p ? p.portfolioName : `All Portfolios (${portfolioData.length})`} onClick={onPick} />
      {p && (
        <p className="mt-2 px-1 text-[12.5px] leading-relaxed text-[var(--ion-color-medium)]">
          <span className="font-semibold">Platform:</span> {p.platform} · <span className="font-semibold">Client ID:</span> {mv(p.clientId, 'clientId')} · <span className="font-semibold">Stocks:</span> {p.stockCount}
        </p>
      )}
      <SummaryCard count={holdings.length} s={sumOf(p ? [p] : portfolioData)} />
      <TopTabs value={tab} onChange={setTab} options={[['holdings', `Holdings (${holdings.length})`], ['transactions', `Transactions (${txns.length})`]]} />
      <FadeIn k={tab}>
        {tab === 'holdings' && <Rows holdings={holdings} sub={sub} onBuy={onBuy} />}
        {tab === 'transactions' && <Activity txns={txns} curPrice={curPrice} sub={sub} onOpen={onTxn} onBuy={onBuy} />}
      </FadeIn>
    </div>
  )
}

export default function StocksPhone({ portfolioData, allHoldings, allTxns, setModal, mv, onDeleteTxn, onDeleteAll }) {
  // every import (trade files, CDSL / NSDL statement, holdings file, template) is on the Import stocks page
  const navigate = useNavigate()
  const goImport = () => navigate('/investments/stocks/import-trades')
  const [open, setOpen] = useState(null) // portfolioId, null = All Portfolios
  const [add, setAdd] = useState(false)
  const [pick, setPick] = useState(false)
  const [txn, setTxn] = useState(null)
  useEffect(() => {
    if (open) return undefined
    setPhoneBar({ right: <IonButton className="cf-icon-btn" onClick={() => setAdd(true)} aria-label="Add"><Plus size={24} /></IonButton> })
    return () => setPhoneBar(null)
  }, [open])
  const pname = Object.fromEntries(portfolioData.map((p) => [p.portfolioId, p.portfolioName]))
  const curPrice = useMemo(() => {
    const m = {}
    allHoldings.forEach((h) => { if (h.currentPrice > 0) m[`${h.portfolioId}:${h.symbol}`] = h.currentPrice })
    return m
  }, [allHoldings])
  const p = open ? portfolioData.find((x) => x.portfolioId === open) : null
  const buyIn = () => setModal({ buy: p ? p.portfolioId : true })
  const sellIn = () => setModal({ sell: p ? p.portfolioId : true })

  const sheets = (
    <>
      <IonActionSheet isOpen={add} onDidDismiss={() => setAdd(false)} header="Stocks" buttons={[
        { text: 'Buy (record a purchase)', handler: buyIn },
        (p ? p.holdings.length > 0 : allHoldings.length > 0) && { text: 'Sell (record a sale)', handler: sellIn },
        { text: 'Import stocks', handler: goImport },
        { text: 'New portfolio', handler: () => setModal('addPortfolio') },
        p && { text: 'Edit portfolio', handler: () => setModal({ editPortfolio: p }) },
        portfolioData.length > 0 && onDeleteAll && { text: 'Delete all stocks…', role: 'destructive', handler: onDeleteAll },
        { text: 'Cancel', role: 'cancel' },
      ].filter(Boolean)} />
      <IonActionSheet isOpen={!!txn} onDidDismiss={() => setTxn(null)} header={txn ? `${txn.companyName || txn.symbol}` : ''} buttons={[
        { text: 'Edit transaction', handler: () => setModal({ editTxn: txn }) },
        onDeleteTxn && { text: 'Delete transaction', role: 'destructive', handler: () => onDeleteTxn(txn.transactionId) },
        { text: 'Cancel', role: 'cancel' },
      ].filter(Boolean)} />
      <PhoneSheet open={pick} onClose={() => setPick(false)} title="Portfolio">
        <IonList lines="full" className="cf-flat -mx-4">
          <IonItem button detail={false} onClick={() => { setOpen(null); setPick(false) }}>
            <IonLabel className="!my-3"><h3 className="!text-[15px] !font-semibold">All Portfolios ({portfolioData.length})</h3></IonLabel>
            {!open && <Check slot="end" size={18} className="text-emerald-400" />}
          </IonItem>
          {portfolioData.map((x) => (
            <IonItem key={x.portfolioId} button detail={false} onClick={() => { setOpen(x.portfolioId); setPick(false) }}>
              <PortfolioLead c="#38bdf8" />
              <IonLabel className="!my-3">
                <h3 className="!text-[15px] !font-semibold !truncate">{x.portfolioName}</h3>
                <p className="!truncate">{mv(x.ownerName, 'name')} · {x.platform}</p>
              </IonLabel>
              <div slot="end" className="text-right tabular-nums">
                <div className="text-[14px] font-semibold text-[var(--ion-text-color)]">{formatINR(x.current)}</div>
                <div className={`text-[12.5px] font-semibold ${upCls(x.totalPL)}`}>{x.totalPLPct >= 0 ? '+' : ''}{x.totalPLPct.toFixed(1)}%</div>
              </div>
              {open === x.portfolioId && <Check slot="end" size={18} className="ml-2 text-emerald-400" />}
            </IonItem>
          ))}
        </IonList>
      </PhoneSheet>
    </>
  )

  if (!portfolioData.length) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 pt-20 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-violet-500/15 text-violet-400"><BarChart3 size={30} /></span>
        <p className="text-[17px] font-semibold">No stock portfolios yet</p>
        <p className="text-[14px] text-[var(--ion-color-medium)]">Import your broker's trade history or your CDSL / NSDL statement, or make a portfolio and add your shares.</p>
        <IonButton onClick={() => setModal('addPortfolio')} className="mt-2">Create your first portfolio</IonButton>
        <IonButton fill="clear" onClick={goImport}>Import stocks</IonButton>
        {sheets}
      </div>
    )
  }

  if (p) return <PortfolioScreen p={p} portfolioData={portfolioData} curPrice={curPrice} pname={pname} back={() => setOpen(null)} setModal={setModal} mv={mv} onTxn={setTxn} sheets={sheets} openAdd={() => setAdd(true)} onPick={() => setPick(true)} onBuy={buyIn} onSell={sellIn} />

  const txns = allTxns
  return (
    <>
      <Body key="all" p={null} portfolioData={portfolioData} holdings={allHoldings} txns={txns} curPrice={curPrice} pname={pname} mv={mv} onPick={() => setPick(true)} onTxn={setTxn} onBuy={buyIn} />
      {sheets}
    </>
  )
}

function PortfolioScreen({ p, portfolioData, curPrice, pname, back, setModal, mv, onTxn, sheets, openAdd, onPick, onBuy, onSell }) {
  const right = useMemo(() => <IonButton className="cf-icon-btn" onClick={openAdd} aria-label="More"><MoreVertical size={22} /></IonButton>, [openAdd])
  const txns = useMemo(() => [...(p.txns || [])].sort((a, b) => new Date(b.date) - new Date(a.date)), [p])
  return (
    <Screen k={p.portfolioId} title={p.portfolioName} subtitle={`${mv(p.ownerName, 'name')}${p.platform && p.platform !== '—' ? ` · ${p.platform}` : ''}`} onBack={back} right={right}
      footer={<><IonButton className="cf-soft-btn" disabled={!p.holdings.length} onClick={onSell}>Sell</IonButton><IonButton className="cf-big-btn" onClick={onBuy}>Buy</IonButton></>}>
      <Body key={p.portfolioId} p={p} portfolioData={portfolioData} holdings={p.holdings} txns={txns} curPrice={curPrice} pname={pname} mv={mv} onPick={onPick} onTxn={onTxn} onBuy={onBuy} />
      {sheets}
    </Screen>
  )
}
