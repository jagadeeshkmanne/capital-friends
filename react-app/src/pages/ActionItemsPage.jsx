import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CircleCheck, CircleAlert, LayoutGrid } from 'lucide-react'
import useActionItems, { ACTION_GROUPS, SNOOZE_DAYS, useActionSnooze, markActionsSeen } from '../hooks/useActionItems'
import { useFamily } from '../context/FamilyContext'
import { useToast } from '../context/ToastContext'
import ActionRow from '../components/ActionRow'
import Modal from '../components/Modal'
import MFRebalanceDialog from '../components/forms/MFRebalanceDialog'
import './action-items.css'

// Action Items page (the bell, or "View all" on Home): To do first, then Alerts, most important first in each.
// Chips show one area at a time. Anything but a reminder can be snoozed for 30 days; it comes back then if still true.
// Facts and to-dos only: nothing on this page tells you to buy or sell.
function Section({ kind, title, icon: Icon, note, rows, onOpen, onSnooze }) {
  if (!rows.length) return null
  return (
    <section className="ai-card" aria-label={title}>
      <header className="ai-head">
        <span className={`ai-hic ${kind}`}><Icon /></span>
        <span className="ai-ht"><span>{title}<i className="ai-cnt n">{rows.length}</i></span>{note && <small>{note}</small>}</span>
      </header>
      <div className="ai-rows">
        {rows.map((it) => <ActionRow key={it.key} item={it} onOpen={onOpen} onSnooze={onSnooze} snoozeDays={SNOOZE_DAYS} />)}
      </div>
    </section>
  )
}

export default function ActionItemsPage() {
  const navigate = useNavigate()
  const items = useActionItems()
  const { snoozed, snooze, unsnooze } = useActionSnooze()
  const { selectedMember } = useFamily()
  const { showToast } = useToast()
  const [dialog, setDialog] = useState(null)
  const [pick, setPick] = useState('all')

  // what this page shows counts as seen on this device: the bell stops ringing for it
  useEffect(() => { markActionsSeen(items, selectedMember === 'all') }, [items, selectedMember])

  const open = (it) => (it.dialog ? setDialog(it.dialog) : it.to && navigate(it.to))
  const saved = (p) => Promise.resolve(p).catch(() => showToast("Couldn't save that. Check your connection and try again.", 'error'))
  const onSnooze = (it) => saved(snooze(it.key))
  const groups = ACTION_GROUPS.map((g) => ({ ...g, rows: items.filter((it) => it.group === g.key) })).filter((g) => g.rows.length)
  const area = groups.some((g) => g.key === pick) ? pick : 'all'
  const shown = items.filter((it) => area === 'all' || it.group === area)
  const chips = [{ key: 'all', title: 'All', icon: LayoutGrid, color: '#5fe0bd', rows: items }, ...groups]

  return (
    <>
      <div className="ai-page">
        {items.length === 0 ? (
          <section className="ai-card ai-empty">
            <span className="ai-ok"><CircleCheck /></span>
            <b>All clear</b>
            <p>Nothing needs you right now. Reminders that are due, missing cover, and anything off in your goals or funds will show here.</p>
          </section>
        ) : (
          <>
            {groups.length > 1 && (
              <div className="ai-chips" role="group" aria-label="Show one area">
                {chips.map((g) => {
                  const I = g.icon
                  return (
                    <button type="button" key={g.key} aria-pressed={area === g.key} style={{ '--g': g.color }} onClick={() => setPick(g.key)}>
                      <I />{g.title}<em className="n">{g.rows.length}</em>
                    </button>
                  )
                })}
              </div>
            )}
            <Section kind="todo" title="To do" icon={CircleCheck} rows={shown.filter((it) => it.kind !== 'alert')} onOpen={open} onSnooze={onSnooze} />
            <Section kind="alrt" title="Alerts" icon={CircleAlert} note="Facts, never a tip to buy or sell." rows={shown.filter((it) => it.kind === 'alert')} onOpen={open} onSnooze={onSnooze} />
          </>
        )}
        {snoozed.length > 0 && (
          <details className="ai-snzd">
            <summary>Snoozed<i className="ai-cnt n">{snoozed.length}</i></summary>
            <div className="ai-rows">
              {snoozed.map((it) => <ActionRow key={it.key} item={it} onOpen={open} onShowAgain={(x) => saved(unsnooze(x.key))} />)}
            </div>
          </details>
        )}
      </div>
      <Modal open={dialog === 'rebalance'} onClose={() => setDialog(null)} title="Target split" wide>{dialog === 'rebalance' && <MFRebalanceDialog />}</Modal>
    </>
  )
}
