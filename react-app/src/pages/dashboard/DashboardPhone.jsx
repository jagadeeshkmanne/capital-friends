// Home on phones (Ionic, Groww-style): net worth, quick actions, action items, where the money is, goals,
// signals, top gainers and losers, reminders. Same numbers as the desktop Dashboard (it passes everything in).
import { useState, Fragment } from 'react'
import { InstallBanner } from '../../components/InstallApp'
import '../../phone/ionic-setup'
import { IonCard, IonCardContent, IonList, IonItem, IonLabel, IonListHeader, IonNote, IonButton, IonRippleEffect } from '@ionic/react'
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts'
import { FileUp, Wallet, Target, HeartPulse, AlertTriangle, AlertCircle, Info, TrendingDown, Scale, Bell, TrendingUp, ChevronRight, ChevronDown, Trophy } from 'lucide-react'
import { formatINR } from '../../data/familyData'

const TONE = { critical: ['#fb7185', AlertCircle], warning: ['#f59e0b', AlertTriangle], info: ['#60a5fa', Info] }
const pct1 = (v) => (v < 1 ? v.toFixed(1) : v.toFixed(0))

/** One fund list on Home (Top gainers or Top losers): name, portfolios, value now and return. Nothing when empty. */
function FundGroup({ label, funds, mt }) {
  if (!funds?.length) return null
  return (
    <>
      <IonListHeader className="!pl-5"><IonLabel className="cf-group">{label}</IonLabel></IonListHeader>
      <IonList inset lines="inset" className="cf-inset !mt-0">
        {funds.map((f) => (
          <IonItem key={f.fundName}>
            <span slot="start" className={`flex h-9 w-9 items-center justify-center rounded-xl ${f.pl >= 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>{f.pl >= 0 ? <TrendingUp size={18} /> : <TrendingDown size={18} />}</span>
            <IonLabel><h3 className="!text-[15px] !font-semibold">{f.fundName}</h3><p>{f.portfolios.map((p) => mt(p)).join(', ')}</p></IonLabel>
            <div slot="end" className="text-right tabular-nums"><div className="text-[15px] font-semibold text-[var(--ion-text-color)]">{formatINR(f.currentValue)}</div><div className={`text-[12px] font-semibold ${f.pl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{f.pl >= 0 ? '+' : ''}{f.plPct.toFixed(1)}%</div></div>
          </IonItem>
        ))}
      </IonList>
    </>
  )
}

/** One figure of the net worth card: label left, value right, so the two columns line up. */
const Stat = ({ k, cls = 'text-[var(--ion-text-color)]', children }) => (
  <div className="flex items-baseline justify-between gap-2"><span className="text-[var(--ion-color-medium)]">{k}</span><b className={`font-semibold ${cls}`}>{children}</b></div>
)

export default function DashboardPhone({ data, actionItems, upcomingReminders, goalCards, goalTodos, navigate, mt, onRebalance, onBuyOpp, emptyApp }) {
  const [all, setAll] = useState(false)
  const [openRb, setOpenRb] = useState({})   // which portfolios are open in Rebalance needed
  const items = all ? actionItems : actionItems.slice(0, 4)
  // net worth split: the 3 biggest classes, everything else (gold, commodities, cash, other...) as one "Others" so the card stays clean
  const split = (() => {
    const l = [...(data.assetClassList || [])].sort((a, b) => b.pct - a.pct)
    const top = l.slice(0, 3), rest = l.slice(3)
    const restPct = rest.reduce((t, a) => t + a.pct, 0)
    return restPct >= 0.5 ? [...top, { name: rest.length === 1 ? rest[0].name : 'Others', pct: restPct, fill: rest.length === 1 ? rest[0].fill : '#64748b' }] : top
  })()
  const quick = [
    ['Import CAMS', FileUp, '/import', '#a78bfa'],
    ['Funds', Wallet, '/investments/mutual-funds', '#34d399'],
    ['Goals', Target, '/goals', '#38bdf8'],
    ['Health check', HeartPulse, '/health-check', '#fb7185'],
  ]
  return (
    <div className="-mx-4 pb-4">
      {/* net worth */}
      <IonCard className="cf-card">
        <IonCardContent>
          <div className="text-[13px] text-[var(--ion-color-medium)]">Net worth</div>
          <div className="text-[32px] leading-tight font-bold tracking-tight text-[var(--ion-text-color)] tabular-nums">{formatINR(data.netWorth)}</div>
          {/* the same figures as the laptop's summary card: returns, total assets, liabilities (loans), invested, monthly EMI */}
          {data.totalInvested > 0 && (
            <div className={`mt-0.5 flex items-center gap-1.5 text-[14px] font-semibold tabular-nums ${data.totalPL >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {data.totalPL >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
              <span>{data.totalPL >= 0 ? '+' : '−'}{formatINR(Math.abs(data.totalPL))} ({data.plPct >= 0 ? '+' : ''}{(data.plPct || 0).toFixed(1)}%)</span>
              <span className="font-normal text-[var(--ion-color-medium)]">returns</span>
            </div>
          )}
          <div className="mt-2.5 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] tabular-nums">
            <Stat k="Assets">{formatINR(data.totalAssets)}</Stat>
            {data.totalLiabilities > 0 && <Stat k={`Loans${data.activeLiabilities?.length ? ` (${data.activeLiabilities.length})` : ''}`} cls="text-rose-400">{formatINR(data.totalLiabilities)}</Stat>}
            {data.totalInvested > 0 && <Stat k="Invested">{formatINR(data.totalInvested)}</Stat>}
            {data.totalEMI > 0 && <Stat k="EMI" cls="text-rose-400">{formatINR(data.totalEMI)}<span className="font-normal text-[var(--ion-color-medium)]">/mo</span></Stat>}
          </div>
          {split.length > 0 && (
            <>
              <div className="mt-4 flex h-2 rounded-full overflow-hidden gap-[3px]">{split.map((a) => <span key={a.name} style={{ width: `${a.pct}%`, background: a.fill }} />)}</div>
              <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2">
                {split.map((a) => (
                  <div key={a.name} className="flex items-center gap-2 text-[13px]">
                    <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: a.fill }} />
                    <span className="flex-1 truncate text-[var(--ion-color-medium)]">{a.name}</span>
                    <b className="tabular-nums text-[var(--ion-text-color)]">{Math.round(a.pct)}%</b>
                  </div>
                ))}
              </div>
            </>
          )}
        </IonCardContent>
      </IonCard>
      <InstallBanner />

      {/* quick actions, like the icon row in broker apps */}
      <div className="grid grid-cols-4 gap-2 px-4 mt-3">
        {quick.map(([l, I, to, c]) => (
          <button key={l} type="button" onClick={() => navigate(to)} className="ion-activatable relative overflow-hidden flex flex-col items-center justify-start gap-1.5 rounded-2xl border border-[var(--ion-border-color)] bg-[var(--ion-item-background)] px-1 py-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${c}22`, color: c }}><I size={20} /></span>
            <span className="text-center text-[12px] font-medium leading-tight text-[var(--ion-text-color)]">{l}</span>
            <IonRippleEffect />
          </button>
        ))}
      </div>

      {/* a new app: the fastest start is one CAMS statement (as on the laptop) */}
      {emptyApp && (
        <IonCard className="cf-card" style={{ borderColor: 'rgba(16,185,129,0.35)' }}>
          <IonCardContent>
            <div className="text-[16px] font-bold text-[var(--ion-text-color)]">Fastest way to start: import your CAMS statement</div>
            <p className="mt-1 text-[13.5px] leading-snug text-[var(--ion-color-medium)]">One PDF brings in every mutual fund and transaction. The app adds the people on the statement to Family and creates their accounts and portfolios by itself. Nothing to set up first.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <IonButton color="success" onClick={() => navigate('/import')}>Import statement</IonButton>
              <IonButton fill="outline" color="medium" onClick={() => navigate('/family')}>Add family by hand</IonButton>
            </div>
          </IonCardContent>
        </IonCard>
      )}

      {/* signals */}
      {(data.buyOpportunities.length > 0 || data.rebalanceItems.length > 0) && (
        <div className="grid grid-cols-2 gap-3 px-4 mt-3">
          {data.buyOpportunities.length > 0 && (
            <button type="button" onClick={onBuyOpp} className="ion-activatable relative overflow-hidden text-left rounded-2xl border border-sky-500/25 bg-sky-500/10 p-3">
              <TrendingDown size={20} className="text-sky-400" />
              <div className="mt-1.5 text-[22px] font-bold text-[var(--ion-text-color)] leading-none">{data.buyOpportunities.length}</div>
              <div className="text-[12px] text-[var(--ion-color-medium)] mt-0.5">Below their high</div>
              <IonRippleEffect />
            </button>
          )}
          {data.rebalanceItems.length > 0 && (
            <button type="button" onClick={onRebalance} className="ion-activatable relative overflow-hidden text-left rounded-2xl border border-violet-500/25 bg-violet-500/10 p-3">
              <Scale size={20} className="text-violet-300" />
              <div className="mt-1.5 text-[22px] font-bold text-[var(--ion-text-color)] leading-none">{data.rebalanceItems.length}</div>
              <div className="text-[12px] text-[var(--ion-color-medium)] mt-0.5">Funds to rebalance</div>
              <IonRippleEffect />
            </button>
          )}
        </div>
      )}

      {/* action required */}
      {actionItems.length > 0 && (
        <>
          <IonListHeader className="!pl-5"><IonLabel className="cf-group">Action required · {actionItems.length}</IonLabel></IonListHeader>
          <IonList inset lines="inset" className="cf-inset">
            {items.map((a, i) => {
              const [c, I] = TONE[a.type] || TONE.info
              return (
                <IonItem key={i} button detail onClick={() => a.navigateTo && navigate(a.navigateTo)}>
                  <span slot="start" className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `${c}22`, color: c }}><I size={19} /></span>
                  <IonLabel className="!my-2.5"><h3 className="!text-[15px] !font-semibold !whitespace-normal">{a.title}</h3><p className="!whitespace-normal !line-clamp-2">{a.description}</p></IonLabel>
                </IonItem>
              )
            })}
          </IonList>
          {actionItems.length > 4 && <IonButton fill="clear" size="small" className="ml-3" onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${actionItems.length}`}</IonButton>}
        </>
      )}

      {/* where the money is: the donut, then every type with its amount and share, then the loans (the laptop's Asset Allocation) */}
      {data.allocByType.length > 0 && (
        <>
          <IonListHeader className="!pl-5"><IonLabel className="cf-group">Where your money is</IonLabel></IonListHeader>
          <IonCard className="cf-card !mt-0">
            <IonCardContent>
              <div className="relative mx-auto" style={{ width: 132, height: 132 }}>
                <ResponsiveContainer><PieChart><Pie data={data.allocByType} dataKey="value" innerRadius={44} outerRadius={64} paddingAngle={2} stroke="none">{data.allocByType.map((d) => <Cell key={d.name} fill={d.fill} />)}</Pie></PieChart></ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-[11px] text-[var(--ion-color-medium)]">Assets</span><span className="text-[15px] font-bold tabular-nums text-[var(--ion-text-color)]">{formatINR(data.totalAssets)}</span></div>
              </div>
              <div className="mt-3 divide-y divide-[var(--ion-border-color)]">
                {data.allocByType.map((d) => (
                  <div key={d.name} className="flex items-center gap-2.5 py-2.5 text-[14px]">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.fill }} />
                    <span className="min-w-0 flex-1 truncate text-[var(--ion-text-color)]">{d.name}</span>
                    <span className="font-semibold tabular-nums text-[var(--ion-text-color)]">{formatINR(d.value)}</span>
                    <span className="min-w-[44px] rounded-md px-1.5 py-0.5 text-center text-[12.5px] font-semibold tabular-nums text-[var(--ion-text-color)]" style={{ background: `color-mix(in srgb, ${d.fill} 20%, transparent)` }}>{pct1(d.pct)}%</span>
                  </div>
                ))}
                {data.totalLiabilities > 0 && (
                  <div className="flex items-center gap-2.5 py-2.5 text-[14px]">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-400" />
                    <span className="min-w-0 flex-1 truncate text-red-400">{data.activeLiabilities?.length || 0} {data.activeLiabilities?.length === 1 ? 'Loan' : 'Loans'}</span>
                    <span className="font-semibold tabular-nums text-red-400">−{formatINR(data.totalLiabilities)}</span>
                    <span className="min-w-[44px]" />
                  </div>
                )}
              </div>
            </IonCardContent>
          </IonCard>
        </>
      )}

      {/* goals */}
      {goalCards.length > 0 && (
        <>
          <IonListHeader className="!pl-5"><IonLabel className="cf-group">Goals</IonLabel><IonButton size="small" fill="clear" onClick={() => navigate('/goals')}>Open <ChevronRight size={16} /></IonButton></IonListHeader>
          {goalTodos.length > 0 && (
            <IonCard button className="cf-card !mt-0 !mb-2" style={{ '--background': 'rgba(245,158,11,0.10)', borderColor: 'rgba(245,158,11,0.3)' }} onClick={() => navigate('/goals')}>
              <IonCardContent className="!py-3"><b className="text-amber-400 text-[14px]">{goalTodos.length} thing{goalTodos.length > 1 ? 's' : ''} to do</b><div className="text-[13px] text-[var(--ion-text-color)] mt-0.5 line-clamp-2">{goalTodos[0]}</div></IonCardContent>
            </IonCard>
          )}
          <IonList inset lines="inset" className="cf-inset !mt-0">
            {goalCards.map((p) => {
              const pct = p.target > 0 ? Math.min(100, Math.round((p.has / p.target) * 100)) : 0
              const due = p.state === 'due' && !p.isRet
              const tone = due ? '#60a5fa' : p.state === 'short' ? '#f59e0b' : '#10b981'
              const label = due ? 'Ready' : p.state === 'short' ? 'Short' : 'On track'
              const r = 16, c = 2 * Math.PI * r
              return (
                <IonItem key={p.goal.goalId} button detail onClick={() => navigate(`/goals/plan/${encodeURIComponent(p.goal.goalId)}`)}>
                  <span slot="start" className="relative" style={{ width: 42, height: 42 }}>
                    <svg width="42" height="42" viewBox="0 0 42 42"><circle cx="21" cy="21" r={r} fill="none" stroke="var(--ion-color-step-150)" strokeWidth="4" /><circle cx="21" cy="21" r={r} fill="none" stroke={tone} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 21 21)" /></svg>
                    <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-[var(--ion-text-color)]">{pct}%</span>
                  </span>
                  <IonLabel className="!my-2.5"><h3 className="!text-[15px] !font-semibold">{mt(p.goal.goalName)}</h3><p>{formatINR(Math.round(p.has))} of {formatINR(Math.round(p.target))}</p></IonLabel>
                  <IonNote slot="end" className="!text-[12px] !font-semibold" style={{ color: tone }}>{label}</IonNote>
                </IonItem>
              )
            })}
          </IonList>
        </>
      )}

      {/* funds up 5% or more and funds down 5% or more, as two lists like the laptop's Fund performance */}
      <FundGroup label="Top gainers" funds={data.topGainers} mt={mt} />
      <FundGroup label="Top losers" funds={data.topLosers} mt={mt} />

      {/* portfolios: best and weakest returns (the laptop's Portfolio performance) */}
      {data.portfolioLeaderboard?.length > 0 && (
        <>
          <IonListHeader className="!pl-5"><IonLabel className="cf-group">Portfolio performance</IonLabel></IonListHeader>
          <IonList inset lines="inset" className="cf-inset !mt-0">
            {data.portfolioLeaderboard.slice(0, 5).map((p, i) => (
              <IonItem key={p.portfolioId} button detail onClick={() => navigate(`/investments/mutual-funds?p=${encodeURIComponent(p.portfolioId)}`)}>
                <span slot="start" className={`flex h-9 w-9 items-center justify-center rounded-xl text-[13px] font-bold ${i === 0 && p.plPct > 0 ? 'bg-amber-500/15 text-amber-400' : 'bg-[var(--ion-color-step-150)] text-[var(--ion-color-medium)]'}`}>{i === 0 && p.plPct > 0 ? <Trophy size={17} /> : i + 1}</span>
                <IonLabel><h3 className="!text-[15px] !font-semibold !truncate">{mt(p.portfolioName)}</h3><p className="!truncate">{p.ownerName ? `${mt(p.ownerName)} · ` : ''}{formatINR(p.invested)} in</p></IonLabel>
                <div slot="end" className="text-right tabular-nums"><div className={`text-[15px] font-semibold ${p.plPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{p.plPct >= 0 ? '+' : ''}{p.plPct.toFixed(1)}%</div><div className="text-[12px] text-[var(--ion-color-medium)]">{p.pl >= 0 ? '+' : '−'}{formatINR(Math.abs(p.pl))}</div></div>
              </IonItem>
            ))}
          </IonList>
        </>
      )}

      {/* funds furthest below their own high (top 5, the rest on the Mutual Funds page) */}
      {data.buyOpportunities?.length > 0 && (
        <>
          <IonListHeader className="!pl-5"><IonLabel className="cf-group">Below their high · {data.buyOpportunities.length}</IonLabel></IonListHeader>
          <IonList inset lines="inset" className="cf-inset !mt-0">
            {data.buyOpportunities.slice(0, 5).map((f) => (
              <IonItem key={f.fundName} button detail onClick={() => navigate('/investments/mutual-funds')}>
                <span slot="start" className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400"><TrendingDown size={18} /></span>
                <IonLabel><h3 className="!text-[15px] !font-semibold !whitespace-normal">{f.fundName}</h3></IonLabel>
                <IonNote slot="end" className="!text-[12.5px] !font-semibold !text-sky-400">{f.belowATHPct.toFixed(1)}% below</IonNote>
              </IonItem>
            ))}
            {data.buyOpportunities.length > 5 && <IonItem button detail onClick={() => navigate('/investments/mutual-funds')}><IonLabel className="!text-[14px] !font-semibold !text-violet-400">+{data.buyOpportunities.length - 5} more in Mutual Funds</IonLabel></IonItem>}
          </IonList>
        </>
      )}

      {/* funds at or near their all-time high (the laptop's Near peak) */}
      {data.nearATHFunds?.length > 0 && (
        <>
          <IonListHeader className="!pl-5"><IonLabel className="cf-group">Near their high · {data.nearATHFunds.length}</IonLabel></IonListHeader>
          <IonList inset lines="inset" className="cf-inset !mt-0">
            {data.nearATHFunds.map((f) => (
              <IonItem key={f.fundName} button detail onClick={() => navigate('/investments/mutual-funds')}>
                <span slot="start" className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400"><TrendingUp size={18} /></span>
                <IonLabel><h3 className="!text-[15px] !font-semibold !whitespace-normal">{f.fundName}</h3><p>At or close to its all-time high NAV</p></IonLabel>
                <IonNote slot="end" className="!text-[12.5px] !font-semibold !text-amber-400">{f.isAtATH ? 'At its high' : `${f.belowATHPct.toFixed(1)}% below`}</IonNote>
              </IonItem>
            ))}
          </IonList>
        </>
      )}

      {/* rebalance needed: each portfolio, and the funds that drifted from their target (the laptop's Rebalance Needed list) */}
      {data.rebalancePortfolios?.length > 0 && (
        <>
          <IonListHeader className="!pl-5">
            <IonLabel className="cf-group">Rebalance needed · {data.rebalancePortfolios.reduce((t, p) => t + p.items.length, 0)}</IonLabel>
            <IonButton size="small" fill="clear" onClick={onRebalance}>Rebalance <ChevronRight size={16} /></IonButton>
          </IonListHeader>
          <IonList inset lines="inset" className="cf-inset !mt-0">
            {data.rebalancePortfolios.map((p, i) => (
              <Fragment key={p.label || i}>
                <IonItem button detail={false} onClick={() => setOpenRb((o) => ({ ...o, [i]: !o[i] }))} aria-expanded={!!openRb[i]}>
                  <span slot="start" className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300"><Scale size={18} /></span>
                  <IonLabel><h3 className="!text-[15px] !font-semibold !whitespace-normal">{mt(String(p.portfolioName || '').replace(/^PFL-/, ''))}</h3><p>{p.items.length} {p.items.length === 1 ? 'fund' : 'funds'}</p></IonLabel>
                  <ChevronDown slot="end" size={18} className={`text-[var(--ion-color-medium)] transition-transform ${openRb[i] ? 'rotate-180' : ''}`} />
                </IonItem>
                {openRb[i] && p.items.map((it, j) => {
                  const over = it.drift > 0, mx = Math.max(it.currentPct, it.targetPct, 1)
                  return (
                    <IonItem key={j} lines="none">
                      <IonLabel className="!my-1.5">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="!text-[14px] !font-medium !whitespace-normal">{it.fundName}</h3>
                          <span className="shrink-0 text-[12.5px] tabular-nums text-[var(--ion-color-medium)]">{it.currentPct}% → {it.targetPct}%</span>
                        </div>
                        <div className="relative mt-1.5 h-4 overflow-hidden rounded bg-[var(--ion-color-step-100)]">
                          <div className="absolute inset-y-0 left-0 rounded" style={{ width: `${(it.currentPct / mx) * 100}%`, background: over ? 'rgba(251,146,60,0.35)' : 'rgba(96,165,250,0.35)' }} />
                          <div className="absolute inset-y-0 w-0.5 bg-violet-400/80" style={{ left: `${(it.targetPct / mx) * 100}%` }} />
                          <div className="absolute inset-0 flex items-center justify-center text-[10.5px] font-medium text-[var(--ion-text-color)]">{over ? `${Math.abs(it.drift)}% over` : `${Math.abs(it.drift)}% under`}</div>
                        </div>
                      </IonLabel>
                    </IonItem>
                  )
                })}
              </Fragment>
            ))}
          </IonList>
        </>
      )}

      {/* reminders */}
      {upcomingReminders.length > 0 && (
        <>
          <IonListHeader className="!pl-5"><IonLabel className="cf-group">Coming up</IonLabel></IonListHeader>
          <IonList inset lines="inset" className="cf-inset !mt-0">
            {upcomingReminders.map((r) => (
              <IonItem key={r.reminderId} button detail onClick={() => navigate('/reminders')}>
                <span slot="start" className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400"><Bell size={18} /></span>
                <IonLabel><h3 className="!text-[15px] !font-semibold">{mt(r.title)}</h3><p>{new Date(r.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p></IonLabel>
                <IonNote slot="end" className={`!text-[12px] !font-semibold ${r.days <= 7 ? '!text-rose-400' : ''}`}>{r.days === 0 ? 'Today' : `${r.days} days`}</IonNote>
              </IonItem>
            ))}
          </IonList>
        </>
      )}
    </div>
  )
}
