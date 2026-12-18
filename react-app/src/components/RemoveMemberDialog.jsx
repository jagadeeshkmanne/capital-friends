// Removing a family member who still has money in the app: what they have, and what happens to it. Move it all to
// another member (after a death, usually the nominee), or keep it as theirs under Former members (it still counts in
// the family's net worth, and can be moved later). Their policies and goals stay as they are. For a former member,
// the same dialog moves their money (move: true). utils/memberHoldings.js lists it and makes the saves.
import { useMemo, useState } from 'react'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { useMask } from '../context/MaskContext'
import { formatINR } from '../data/familyData'
import { FormSelect, FormActions } from './Modal'
import { memberHoldings, moveSteps } from '../utils/memberHoldings'

const first = (s) => String(s || '').trim().split(/\s+/)[0] || 'them'
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

export default function RemoveMemberDialog({ member, moveOnly = false, onDone, onCancel }) {
  const d = useData()
  const { showToast, showBlockUI, hideBlockUI } = useToast()
  const { mv } = useMask()
  const h = useMemo(() => memberHoldings(member?.memberId, d), [member, d])
  const others = (d.activeMembers || []).filter((m) => m.memberId !== member?.memberId)
  const [choice, setChoice] = useState(moveOnly || others.length ? 'move' : 'keep')
  const [to, setTo] = useState(others.find((m) => /spouse|wife|husband/i.test(m.relationship || ''))?.memberId || others[0]?.memberId || '')
  const [busy, setBusy] = useState(false)
  if (!member) return null
  const name = mv(first(member.memberName), 'name')
  const moving = h.groups.filter((g) => g.move), staying = h.groups.filter((g) => !g.move)

  async function run() {
    if (choice === 'move' && !to) return
    setBusy(true)
    try {
      if (choice === 'move') {
        const steps = moveSteps(member.memberId, to, d)
        const save = { bank: d.updateBankAccount, account: d.updateInvestmentAccount, stocks: d.updateStockPortfolio, other: d.updateOtherInvestment, loan: d.updateLiability, reminder: d.updateReminder }
        for (let k = 0; k < steps.length; k++) {
          showBlockUI(`Moving ${k + 1} of ${steps.length}…`)
          await save[steps[k].kind](steps[k].id, steps[k].data)
        }
      }
      if (!moveOnly) { showBlockUI('Removing…'); await d.deleteMember(member.memberId) }
      const toName = first(d.activeMembers?.find((m) => m.memberId === to)?.memberName)
      showToast(choice === 'move' ? `${first(member.memberName)}'s money now shows under ${toName}${moveOnly ? '' : `. ${first(member.memberName)} is removed`}` : `${first(member.memberName)} is removed. Their money is kept under Former members`)
      onDone?.()
    } catch (e) {
      showToast(`${e.message || 'Could not finish'}. Nothing is lost: open it again to finish.`, 'error', 6000)
    } finally { hideBlockUI(); setBusy(false) }
  }

  return (
    <div className="rm space-y-4">
      {moving.length > 0 ? (<>
        <p className="rm-lead">{moveOnly ? `${name}'s money still in the app:` : `${name} still has money in the app:`}</p>
        <ul className="rm-list">
          {moving.map((g) => (
            <li key={g.key}><span>{g.label}</span><small>{plural(g.items.length, 'item', 'items')}</small><b className="n">{g.value ? `${g.value < 0 ? '−' : ''}${formatINR(Math.abs(g.value))}` : ''}</b></li>
          ))}
        </ul>
      </>) : <p className="rm-lead">{name} has no money in the app.</p>}
      {staying.length > 0 && (
        <p className="rm-stay">These stay as they are: {staying.map((g) => plural(g.items.length, g.key === 'policies' ? 'policy' : 'goal', g.key === 'policies' ? 'policies' : 'goals')).join(' and ')}. Open them to claim, close or edit.</p>
      )}
      {moving.length > 0 && (
        <div className="rm-ch" role="radiogroup" aria-label="What happens to it">
          <label className={choice === 'move' ? 'on' : ''}>
            <input type="radio" name="rm" checked={choice === 'move'} onChange={() => setChoice('move')} disabled={!others.length} />
            <span><b>Move it to</b>{choice === 'move' && others.length > 0 && (
              <span className="rm-to"><FormSelect value={to} onChange={setTo} options={others.map((m) => ({ value: m.memberId, label: `${mv(m.memberName, 'name')} (${m.relationship})` }))} /></span>)}
              <small>Every account, investment and loan shows under them from now on. After a death, usually the nominee.</small></span>
          </label>
          {!moveOnly && (
            <label className={choice === 'keep' ? 'on' : ''}>
              <input type="radio" name="rm" checked={choice === 'keep'} onChange={() => setChoice('keep')} />
              <span><b>Keep it as {name}&apos;s</b><small>Listed under Former members and still counted in the family&apos;s net worth. You can move it later.</small></span>
            </label>
          )}
        </div>
      )}
      <FormActions onCancel={onCancel} onSubmit={run} loading={busy} disabled={choice === 'move' && moving.length > 0 && !to}
        submitLabel={moveOnly ? 'Move it' : `Remove ${first(member.memberName)}`} />
    </div>
  )
}
