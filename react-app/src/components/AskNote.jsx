// The note at the top of a form opened from "Finish your family's plan" (?ask=<item>): what the plan needs from this
// record, in the list's own words ("Who is the nominee on the HDFC Life policy? The person who receives the money").
// Once it is filled in and saved, the item is done and the note goes. A document asked for (doc~...) is marked in the
// form's Documents section instead (DocUploads.jsx).
import { useState } from 'react'
import { ListChecks } from 'lucide-react'
import { usePlanChecks } from '../hooks/usePlanChecks'
import { useMaskText } from '../hooks/useMaskText'
import './doc-uploads.css'

const paramsOf = () => (typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search))

/** id: the record this form is for: the note shows only on the form the list opened (?edit=<id>) */
export default function AskNote({ id }) {
  const [q] = useState(paramsOf)
  const ask = q.get('ask') || ''
  return ask && id && q.get('edit') === String(id) && !ask.startsWith('doc~') ? <Note k={ask} id={String(id)} /> : null
}

function Note({ k, id }) {
  const { items } = usePlanChecks()
  const mt = useMaskText()
  const it = items.find((x) => x.key === k)
  // only the record the item is about (its form link names it)
  if (!it || !String(it.to || '').includes(`edit=${id}&`)) return null
  return <p className="du-ask fm-ask"><ListChecks /><span><b>{mt(it.title)}</b>{it.detail ? ` ${mt(it.detail)}.` : ''}</span></p>
}
