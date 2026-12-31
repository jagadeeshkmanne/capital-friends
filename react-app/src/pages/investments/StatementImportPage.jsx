// Import a statement (/investments/import-statement): the NSDL / CDSL statement brings shares, bonds, gold bonds and NPS
// together. First which statement and where it is (StatementGuide), then the file (ImportDematForm). Opened from the Bonds,
// NPS and Gold pages and from Add; ?from= says where to go back to.
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import ImportDematForm from '../../components/forms/ImportDematForm'
import StatementGuide from '../../components/forms/StatementGuide'
import { kindByKey, kindPath, ALL_PATH } from '../../utils/otherKinds'

export default function StatementImportPage() {
  const [sp] = useSearchParams(), navigate = useNavigate()
  const [read, setRead] = useState(false)     // a statement has been read: the guide makes room for what was found
  const k = kindByKey(sp.get('from')), back = k ? kindPath(k.key) : ALL_PATH
  return (
    <div className="si">
      {!read && <section className="si-card"><h2>Which statement, and where it is</h2><StatementGuide /></section>}
      <section className="si-card"><ImportDematForm bare onRead={() => setRead(true)} onCancel={() => navigate(back)} /></section>
    </div>
  )
}
