// Family & accounts: what its six tabs share. The records of each tab, the add / edit / deactivate steps, copy to the
// clipboard, badge colours, and the sums the cards show (a policy's premium for a year, when a loan ends).
import { useMemo, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useData } from '../../context/DataContext'
import { useFamily } from '../../context/FamilyContext'
import { useToast } from '../../context/ToastContext'
import { useConfirm } from '../../context/ConfirmContext'
import { formatINR } from '../../data/familyData'
import { coversPerson, paidUp } from '../../utils/insurance'

// the tabs in menu order: [address, name]. /accounts/<address> opens a tab.
export const ACCOUNT_TABS = [['family', 'Family'], ['bank', 'Bank Accounts'], ['investment', 'Investment Accounts'], ['insurance', 'Insurance'], ['loans', 'Loans'], ['budget', 'Income & expenses']]
/** the tabs of Members & accounts; Insurance, Loans, Income & expenses and the Safety plan are pages of their own in the menu */
export const MEMBER_TABS = [['family', 'Members'], ['bank', 'Bank accounts'], ['investment', 'Investment accounts']]

/** Each tab's records: the active ones, and only that person's while "Viewing as" is one person (Family lists everyone).
    A list is null while it is still loading. */
export function useAccountLists() {
  const { members, banks, investmentAccounts, insurancePolicies, liabilityList } = useData()
  const { selectedMember } = useFamily()
  return useMemo(() => {
    const live = (rows) => (rows ? rows.filter((r) => r.status !== 'Inactive') : null)
    const whose = (rows, key) => (rows && selectedMember !== 'all' ? rows.filter((r) => r[key] === selectedMember) : rows)
    return {
      family: live(members),
      bank: whose(live(banks), 'memberId'),
      investment: whose(live(investmentAccounts), 'memberId'),
      insurance: insurancePolicies && selectedMember !== 'all' ? live(insurancePolicies).filter((p) => coversPerson(p, selectedMember)) : live(insurancePolicies),   // a floater is each of its people's
      loans: whose(live(liabilityList), 'familyMemberId'),
    }
  }, [members, banks, investmentAccounts, insurancePolicies, liabilityList, selectedMember])
}

/** Add, edit and deactivate one record with its form in a dialog: the same steps and messages on every tab.
    noun: 'bank account' gives "Bank account added", "Deactivate this bank account?"; short names the confirm dialog.
    addedToast(result) can return [message, type, ms] for a different message after adding. */
/** "?edit=<id>" in the address ("Open" on one record in Keep your details up to date): opens that record's form, once a
    visit (the page may already be open). list: every record (not the member filter's), idKey: its id field. */
export function useEditLink(list, idKey, open, param = 'edit') {
  const [params] = useSearchParams()
  const loc = useLocation()
  const id = params.get(param)
  const [seen, setSeen] = useState(null)
  if (id && list && seen !== loc.key) {
    setSeen(loc.key)
    const rec = list.find((x) => x && String(x[idKey]) === id)
    if (rec) open(rec)
  }
}

export function useEditor({ add, update, remove, id, noun, short, addedToast }) {
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const confirm = useConfirm()
  const [modal, setModal] = useState(null)   // null, 'add' or { edit: record }
  const editing = modal?.edit || null
  const Noun = noun.charAt(0).toUpperCase() + noun.slice(1)

  async function save(data) {
    showBlockUI('Saving...')
    try {
      if (editing) {
        await update(editing[id], data)
        showToast(`${Noun} updated`)
      } else {
        const res = await add(data)
        const custom = addedToast?.(res)
        if (custom) showToast(...custom); else showToast(`${Noun} added`)
      }
      setModal(null)
    } catch (err) {
      showToast(err.message || `Failed to save ${noun}`, 'error')
    } finally {
      hideBlockUI()
    }
  }

  async function deactivate() {
    if (!editing || !(await confirm(`Deactivate this ${noun}?`, { title: `Deactivate ${short}`, confirmLabel: 'Deactivate' }))) return
    showBlockUI('Deactivating...')
    try {
      await remove(editing[id])
      showToast(`${Noun} deactivated`)
      setModal(null)
    } catch (err) {
      showToast(err.message || `Failed to deactivate ${noun}`, 'error')
    } finally {
      hideBlockUI()
    }
  }

  return { open: !!modal, editing, add: () => setModal('add'), edit: (rec) => setModal({ edit: rec }), close: () => setModal(null), save, deactivate }
}

/** Copy text to the clipboard. Falls back to a hidden text box where the clipboard API is missing (a phone opening the
    app on an http:// address). Returns true when it worked. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch { /* try the older way */ }
  try {
    const box = document.createElement('textarea')
    box.value = text
    box.setAttribute('readonly', '')
    box.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.appendChild(box)
    box.select()
    const ok = document.execCommand('copy')
    box.remove()
    return ok
  } catch {
    return false
  }
}

// ── badges: a colour for each person, bank and platform ──
const PALETTE = ['#60a5fa', '#a78bfa', '#34d399', '#fb923c', '#f472b6', '#22d3ee', '#fbbf24', '#38bdf8']
const colourOf = (s) => { let h = 0; for (const ch of String(s || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length] }
const letters = (s) => String(s || '?').trim().split(/\s+/)[0].slice(0, 2).toUpperCase()
export const personColour = (i) => PALETTE[i % PALETTE.length]

const BANKS = [[/hdfc/i, '#3b82f6'], [/axis/i, '#e11d48'], [/icici/i, '#f97316'], [/\bsbi\b|state bank/i, '#38bdf8', 'SB'], [/kotak/i, '#ef4444'],
  [/idfc/i, '#a78bfa'], [/yes bank/i, '#60a5fa'], [/indusind/i, '#fbbf24'], [/canara/i, '#fbbf24'], [/baroda/i, '#fb923c']]
export function bankBadge(name) {
  const hit = BANKS.find(([re]) => re.test(name || ''))
  return { text: hit?.[2] || letters(name), color: hit?.[1] || colourOf(name) }
}

const PLATFORMS = [[/rp wealth/i, '#a78bfa'], [/groww/i, '#5fcf9e'], [/zerodha|kite|coin\b/i, '#38bdf8'], [/kuvera/i, '#f472b6'], [/upstox/i, '#a78bfa'],
  [/angel/i, '#fb923c'], [/paytm/i, '#60a5fa'], [/icici/i, '#f97316'], [/hdfc/i, '#3b82f6'], [/direct/i, '#94a3b8']]
export function platformBadge(name) {
  const hit = PLATFORMS.find(([re]) => re.test(name || ''))
  return { text: letters(name), color: hit?.[1] || colourOf(name) }
}

// ── values the cards show ──
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "12 Mar 1985" from 1985-03-12, 12/03/1985 or a full date; anything else as it is. */
export function dateText(v) {
  const s = String(v ?? '').trim()
  if (!s) return ''
  const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})$/), dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  const d = ymd ? new Date(+ymd[1], +ymd[2] - 1, +ymd[3]) : dmy ? new Date(+dmy[3], +dmy[2] - 1, +dmy[1]) : new Date(s)
  return isNaN(d.getTime()) ? s : `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`
}

/** An interest rate as people write it: 7.15%, 8.5%, 9%. */
export const rateText = (r) => `${(Number(r) || 0).toFixed(2).replace(/\.?0+$/, '')}%`

/** An amount as people know it: exact below a lakh (₹65,000, ₹1,850), then in lakhs and crores (₹1.25 L). */
export const exactINR = (n) => (Math.abs(n) < 100000 ? `₹${Math.round(n).toLocaleString('en-IN')}` : formatINR(n))

// a policy's premium for one year, and as people say it ("₹12,500 a year")
const PER_YEAR = { Monthly: 12, Quarterly: 4, 'Half-Yearly': 2, 'Half Yearly': 2, Annual: 1, Yearly: 1, 'One time': 0 }
const EVERY = { Monthly: 'a month', Quarterly: 'a quarter', 'Half-Yearly': 'every 6 months', 'Half Yearly': 'every 6 months', 'One time': 'paid once' }
/** 0 once every premium of a policy paid for a fixed number of years is paid */
export const yearlyPremium = (p) => (paidUp(p) ? 0 : (Number(p.premium) || 0) * (PER_YEAR[p.premiumFrequency] ?? 1))
export function premiumText(p) {
  const n = Number(p.premium) || 0
  return n > 0 ? `${exactINR(n)} ${EVERY[p.premiumFrequency] || 'a year'}` : null
}

/** Months to clear a loan at its EMI, counting the interest (each EMI pays the month's interest first, the rest cuts
    the balance). null when the balance or EMI is missing; Infinity when the EMI does not cover the month's interest. */
export function loanMonthsLeft(balance, emi, ratePct) {
  const b = Number(balance) || 0, e = Number(emi) || 0, r = (Number(ratePct) || 0) / 1200
  if (b <= 0 || e <= 0) return null
  if (r <= 0) return Math.ceil(b / e)
  const x = 1 - (r * b) / e
  return x <= 0 ? Infinity : Math.ceil(-Math.log(x) / Math.log(1 + r))
}
/** "Jun 2051": the month a loan ends, n months from now */
export function monthFromNow(n, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth() + n, 1)
  return `${MON[d.getMonth()]} ${d.getFullYear()}`
}
/** "24 yrs 6 mo" */
export function spanText(n) {
  const y = Math.floor(n / 12), m = n % 12
  return [y ? `${y} yr${y === 1 ? '' : 's'}` : '', m ? `${m} mo` : ''].filter(Boolean).join(' ') || 'less than a month'
}
