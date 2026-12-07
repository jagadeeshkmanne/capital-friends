import { ACTION_GROUPS } from '../hooks/useActionItems'
import './action-row.css'

const GROUP = Object.fromEntries(ACTION_GROUPS.map((g) => [g.key, g]))
const day = (ms) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

/**
 * One thing that needs you, the same on Home and on the Action Items page: its area's icon, what it is in one line,
 * and where it is done. The whole row opens it (a phone shows a chevron, a wider screen a button saying what it does).
 * On the Action Items page a row can be snoozed (`onSnooze`), and a snoozed one brought back (`onShowAgain`).
 */
export default function ActionRow({ item, onOpen, onSnooze, onShowAgain, snoozeDays = 30 }) {
  const g = GROUP[item.group] || ACTION_GROUPS[0]
  const Icon = g.icon
  const asleep = item.until != null && !!onShowAgain
  const line = asleep ? `Snoozed. Back on ${day(item.until)} if still true.` : item.description
  return (
    <div className="ai-row" style={{ '--g': g.color }}>
      <button type="button" className="ai-open" onClick={() => onOpen(item)} aria-label={`${item.title}. ${item.action}`} />
      <span className="ai-ic" aria-hidden="true"><Icon /></span>
      <span className="ai-t"><b>{item.title}</b>{line && <small className="n">{line}</small>}</span>
      {asleep
        ? <button type="button" className="ai-snz" onClick={() => onShowAgain(item)}>Show again</button>
        : onSnooze && !item.fixed && <button type="button" className="ai-snz" onClick={() => onSnooze(item)}>Snooze {snoozeDays} days</button>}
      <span className="ai-chev" aria-hidden="true">›</span>
      <span className="ai-go" aria-hidden="true">{item.action} ›</span>
    </div>
  )
}
