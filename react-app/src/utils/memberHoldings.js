// What a family member still has in the app: what removing them would leave behind. Money (funds, stocks, other
// investments, money they lent, bank accounts, loans) can move to another member in one go; their policies and goals
// stay as they are (a policy belongs to the person it covers: claim it or close it; a goal is closed or edited by hand).
// Plain data in, plain data out (pages/family/Family.jsx, components/RemoveMemberDialog.jsx).
import { isFamilyLoan, loanLabel } from './moneyLent'

const num = (v) => Number(v) || 0
const held = (i) => !i?.status || i.status === 'Active'
const open = (r) => r && r.status !== 'Inactive' && r.status !== 'Closed'

/**
 * @returns { groups: [{ key, label, move, items: [{ id, name, value? }], value }], value (all the money that moves), count }
 *   key: 'accounts' (fund and demat accounts: their funds and stocks go with them) | 'stocks' | 'other' | 'banks' |
 *        'loans' | 'reminders' | 'policies' | 'goals'
 */
export function memberHoldings(memberId, d = {}) {
  if (!memberId) return { groups: [], value: 0, count: 0 }
  const mine = (r, key) => r && r[key] === memberId
  const mfValue = (portfolioId) => (d.mfHoldings || []).filter((h) => h.portfolioId === portfolioId && num(h.units) > 0).reduce((t, h) => t + num(h.currentValue), 0)
  const stValue = (portfolioId) => (d.stockHoldings || []).filter((h) => h.portfolioId === portfolioId && num(h.quantity) > 0).reduce((t, h) => t + num(h.currentValue), 0)
  const accounts = (d.investmentAccounts || []).filter((a) => open(a) && mine(a, 'memberId'))
  const accountIds = new Set(accounts.map((a) => a.accountId))
  const funds = (d.mfPortfolios || []).filter((p) => p.status !== 'Inactive' && (accountIds.has(p.investmentAccountId) || mine(p, 'ownerId')))
  const stocks = (d.stockPortfolios || []).filter((p) => p.status !== 'Inactive' && mine(p, 'ownerId'))
  const groups = [
    { key: 'accounts', label: 'Fund and demat accounts', move: true,
      items: accounts.map((a) => {
        const value = funds.filter((p) => p.investmentAccountId === a.accountId).reduce((t, p) => t + mfValue(p.portfolioId), 0)
        return { id: a.accountId, name: a.accountName || a.platformBroker || 'Account', value }
      }) },
    { key: 'stocks', label: 'Stock portfolios', move: true, items: stocks.map((p) => ({ id: p.portfolioId, name: p.portfolioName || 'Stocks', value: stValue(p.portfolioId) })) },
    { key: 'other', label: 'Other investments and money lent', move: true,
      items: (d.otherInvList || []).filter((i) => held(i) && mine(i, 'familyMemberId')).map((i) => ({ id: i.investmentId, name: i.investmentName || i.investmentType, value: num(i.currentValue) })) },
    { key: 'banks', label: 'Bank accounts', move: true, items: (d.banks || []).filter((b) => open(b) && mine(b, 'memberId')).map((b) => ({ id: b.accountId, name: b.accountName || b.bankName || 'Bank account' })) },
    { key: 'loans', label: 'Loans', move: true,
      items: (d.liabilityList || []).filter((l) => l.status === 'Active' && mine(l, 'familyMemberId')).map((l) => ({ id: l.liabilityId, name: isFamilyLoan(l) ? loanLabel(l) : `${l.liabilityType || 'Loan'}${l.lenderName ? ` · ${l.lenderName}` : ''}`, value: -num(l.outstandingBalance) })) },
    { key: 'reminders', label: 'Reminders', move: true,
      items: (d.reminderList || []).filter((r) => r.isActive !== false && r.status !== 'Completed' && mine(r, 'familyMemberId')).map((r) => ({ id: r.reminderId, name: r.title })) },
    { key: 'policies', label: 'Insurance policies', move: false,
      items: (d.insurancePolicies || []).filter((p) => (p.status || 'Active') === 'Active' && mine(p, 'memberId')).map((p) => ({ id: p.policyId, name: p.policyName || p.policyType || 'Policy' })) },
    { key: 'goals', label: 'Goals', move: false,
      items: (d.goalList || []).filter((g) => g.isActive !== false && g.status !== 'Achieved' && mine(g, 'familyMemberId')).map((g) => ({ id: g.goalId, name: g.goalName })) },
  ].filter((g) => g.items.length).map((g) => ({ ...g, value: g.items.reduce((t, x) => t + num(x.value), 0) }))
  const moving = groups.filter((g) => g.move)
  return { groups, value: moving.reduce((t, g) => t + g.value, 0), count: moving.reduce((t, g) => t + g.items.length, 0) }
}

/**
 * Every save that moves a member's money to another member, in order (the accounts before the funds and stocks that
 * follow them): [{ kind, id, data }] — data is the record as its form saves it, with the new member.
 */
export function moveSteps(memberId, toId, d = {}) {
  const h = memberHoldings(memberId, d), ids = (key) => new Set((h.groups.find((g) => g.key === key)?.items || []).map((x) => x.id))
  const steps = []
  const acc = ids('accounts'), st = ids('stocks'), oi = ids('other'), bk = ids('banks'), ln = ids('loans'), rm = ids('reminders')
  for (const b of (d.banks || []).filter((x) => bk.has(x.accountId))) steps.push({ kind: 'bank', id: b.accountId, data: { ...b, memberId: toId } })
  for (const a of (d.investmentAccounts || []).filter((x) => acc.has(x.accountId))) steps.push({ kind: 'account', id: a.accountId, data: { ...a, memberId: toId } })
  for (const p of (d.stockPortfolios || []).filter((x) => st.has(x.portfolioId))) steps.push({ kind: 'stocks', id: p.portfolioId, data: { ...p, ownerId: toId } })
  for (const i of (d.otherInvList || []).filter((x) => oi.has(x.investmentId))) steps.push({ kind: 'other', id: i.investmentId, data: { ...i, familyMember: toId, familyMemberId: toId } })
  for (const l of (d.liabilityList || []).filter((x) => ln.has(x.liabilityId))) steps.push({ kind: 'loan', id: l.liabilityId, data: { ...l, familyMember: toId, familyMemberId: toId } })
  for (const r of (d.reminderList || []).filter((x) => rm.has(x.reminderId))) steps.push({ kind: 'reminder', id: r.reminderId, data: { ...r, familyMemberId: toId } })
  return steps
}
