// Family & accounts: one page with a tab for each part: Family, Bank Accounts, Investment Accounts, Insurance, Loans,
// Income & expenses.
// Each tab has its own address (/accounts/family … /accounts/loans), so a refresh, a shared link or the menu opens that
// tab. Changing tabs replaces the address, so Back leaves the page. A phone's tab row slides, the open tab in view.
import { useLayoutEffect, useRef } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useFamily } from '../../context/FamilyContext'
import { ACCOUNT_TABS, useAccountLists } from './accountKit'
import Family from '../family/Family'
import BankAccountsPage from './BankAccountsPage'
import InvestmentAccountsPage from './InvestmentAccountsPage'
import InsurancePage from './InsurancePage'
import LiabilitiesTab from './LiabilitiesTab'
import BudgetTab from './BudgetTab'
import './accounts.css'

const PANELS = { family: Family, bank: BankAccountsPage, investment: InvestmentAccountsPage, insurance: InsurancePage, loans: LiabilitiesTab, budget: BudgetTab }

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

  return (
    <div className="ac-page">
      <nav ref={row} className="ac-tabs" role="tablist" aria-label="Family & accounts" onScroll={(e) => markEnd(e.currentTarget)}>
        {ACCOUNT_TABS.map(([k, label]) => (
          <Link key={k} id={`ac-tab-${k}`} role="tab" to={`/accounts/${k}`} replace aria-selected={k === tab} aria-controls="ac-panel">
            {label}{lists[k] && <i className="n">{lists[k].length}</i>}
          </Link>
        ))}
      </nav>
      <Panel list={lists[tab]} member={member} />
    </div>
  )
}
