// Family (the menu's Family section): Members & accounts is one page with three tabs (Members, Bank accounts, Investment
// accounts); Insurance, Loans, Income & expenses and the Safety plan are pages of their own. Each keeps its address
// (/accounts/family … /accounts/safety), so old links still open it. Changing tabs replaces the address, so Back leaves
// the page. A phone's tab row slides, the open tab in view. Every page but the Safety plan (which lists it all beside
// its tabs) starts with Keep your details up to date: what the plans still need.
import { useLayoutEffect, useRef } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useFamily } from '../../context/FamilyContext'
import { MEMBER_TABS, useAccountLists } from './accountKit'
import Family from '../family/Family'
import BankAccountsPage from './BankAccountsPage'
import InvestmentAccountsPage from './InvestmentAccountsPage'
import InsurancePage from './InsurancePage'
import LiabilitiesTab from './LiabilitiesTab'
import IncomeExpenses from './IncomeExpenses'
import SafetyPlan from './SafetyPlan'
import './accounts.css'

const PANELS = { family: Family, bank: BankAccountsPage, investment: InvestmentAccountsPage, insurance: InsurancePage, loans: LiabilitiesTab, budget: IncomeExpenses, safety: SafetyPlan }

// the fade on the right of a phone's tab row shows there are more tabs; gone once scrolled to the end
const markEnd = (row) => { if (row.scrollLeft + row.clientWidth >= row.scrollWidth - 2) row.dataset.end = ''; else delete row.dataset.end }

export default function AccountsPage() {
  const { tab } = useParams()
  const lists = useAccountLists()
  const { member } = useFamily()
  const row = useRef(null)

  // bring the open tab into view (a phone shows about three at a time); again after the page has slid in
  useLayoutEffect(() => {
    const el = row.current
    if (!el) return
    const fit = () => {
      const on = el.querySelector('[aria-selected="true"]')
      if (on) el.scrollLeft = Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2)
      markEnd(el)
    }
    fit()
    const id = requestAnimationFrame(fit)
    return () => cancelAnimationFrame(id)
  }, [tab])

  const Panel = PANELS[tab]
  if (!Panel) return <Navigate to="/accounts/family" replace />

  const tabbed = MEMBER_TABS.some(([k]) => k === tab)
  return (
    <div className={`ac-page${tab === 'safety' ? ' wide' : ''}`}>
      {tabbed && <nav ref={row} className="ac-tabs" role="tablist" aria-label="Members & accounts" onScroll={(e) => markEnd(e.currentTarget)}>
        {MEMBER_TABS.map(([k, label]) => (
          <Link key={k} id={`ac-tab-${k}`} role="tab" to={`/accounts/${k}`} replace aria-selected={k === tab} aria-controls="ac-panel">
            {label}{lists[k] && <i className="n">{lists[k].length}</i>}
          </Link>
        ))}
      </nav>}
      <Panel list={lists[tab]} member={member} />
    </div>
  )
}
