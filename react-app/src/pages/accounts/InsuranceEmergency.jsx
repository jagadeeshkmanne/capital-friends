// A policy's "In an emergency" page, for the family: whom to call (with a Call button), where the papers are, the
// holder's own note, and the plain steps for this kind of policy. Nothing here is specific to one insurer.
import { Phone, Copy, ExternalLink, FileText, Pencil } from 'lucide-react'
import { formatINR } from '../../data/familyData'
import { useMask } from '../../context/MaskContext'
import { useToast } from '../../context/ToastContext'
import { copyText } from './accountKit'
import { emergencyOf, stepsFor, telOf, linkOf, noNumberText } from '../../data/insuranceEmergency'
import { OrderSteps } from './InsuranceHelp'

export default function InsuranceEmergency({ policy, nominee, holder, onEdit, covered, order }) {
  const { mv } = useMask()
  const { showToast } = useToast()
  const e = emergencyOf(policy)
  const { title, steps } = stepsFor(policy.policyType)
  const calls = [
    e.agentPhone && { who: e.agentName ? `${mv(e.agentName, 'name')} · agent` : 'Agent', num: e.agentPhone },
    e.helpline && { who: `${policy.company || 'Insurer'} · claim helpline`, num: e.helpline },
  ].filter(Boolean)
  const link = linkOf(e.papersAt)
  const copy = async (label, text) => {
    if (await copyText(String(text))) showToast(`${label} copied`)
    else showToast('Could not copy. Select the text and copy it instead.', 'error')
  }
  const facts = [
    ['Insured', (covered || policy.insuredMember) && mv(covered || policy.insuredMember, 'name')],
    ['Cover', Number(policy.sumAssured) > 0 && formatINR(Number(policy.sumAssured))],
    ['Nominee', nominee && mv(nominee, 'name')],
    ['Policy no.', policy.policyNumber && mv(policy.policyNumber, 'policy'), policy.policyNumber],
  ].filter(([, v]) => v)

  return (
    <div className="ie">
      <dl className="ie-facts">
        {facts.map(([k, v, c]) => (
          <div key={k}><dt>{k}</dt><dd>{v}{c && <button type="button" className="ie-cp" onClick={() => copy(k, c)} aria-label={`Copy ${k}`}><Copy /></button>}</dd></div>
        ))}
      </dl>

      <section>
        <h3>Call first</h3>
        {calls.length ? calls.map((c) => (
          <div key={c.who} className="ie-call">
            <span className="ie-ci"><Phone /></span>
            <span className="ie-ct"><b>{mv(c.num, 'mobile')}</b><small>{c.who}</small></span>
            <button type="button" className="ie-cp" onClick={() => copy('Number', c.num)} aria-label={`Copy ${c.who} number`}><Copy /></button>
            <a className="ie-go" href={telOf(c.num)}>Call</a>
          </div>
        )) : <p className="ie-none">{noNumberText(policy.company, policy.policyType)}</p>}
      </section>

      {order && order.steps.length > 1 && (
        <section>
          <h3>Which cover to use first</h3>
          <OrderSteps order={order} here={policy.policyId} />
        </section>
      )}

      <section>
        <h3>Where the papers are</h3>
        {link
          ? <a className="ie-doc" href={link} target="_blank" rel="noopener noreferrer"><FileText /><span>Open the policy papers</span><ExternalLink /></a>
          : e.papersAt ? <p className="ie-text">{e.papersAt}</p> : <p className="ie-none">Not added yet.</p>}
      </section>

      {e.familyNote && (
        <section>
          <h3>{holder ? `A note from ${mv(holder, 'name')}` : 'A note for the family'}</h3>
          <blockquote className="ie-note">{e.familyNote}</blockquote>
        </section>
      )}

      <section>
        <h3>{title}</h3>
        <ol className="ie-steps">{steps.map((s) => <li key={s}>{s}</li>)}</ol>
      </section>

      {onEdit && (
        <button type="button" className="ie-edit" onClick={onEdit}><Pencil />{calls.length || e.papersAt ? 'Change who to call and where the papers are' : 'Add who to call and where the papers are'}</button>
      )}
    </div>
  )
}
