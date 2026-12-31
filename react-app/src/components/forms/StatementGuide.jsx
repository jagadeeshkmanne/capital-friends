// Which statement to upload, and where it is: the NSDL / CDSL statement (e-CAS) brings shares, bonds, gold bonds and NPS
// together. Shown on the import page before a file is chosen, and in its "How to get the file" help.
import { Mail, Download, KeyRound, CandlestickChart, ScrollText, Coins, Umbrella, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import './statement-guide.css'

const BRINGS = [['Shares', '#818cf8', CandlestickChart], ['Bonds', '#60a5fa', ScrollText], ['Gold bonds', '#fbbf24', Coins], ['NPS', '#34d399', Umbrella]]
const A = ({ to, children }) => <a href={to} target="_blank" rel="noreferrer noopener">{children}<ExternalLink size={12} /></a>
const STEPS = [
  [Mail, 'Look in your email', <>Search for <b>NSDL CAS</b> or <b>CDSL CAS</b>. It comes in a month you bought or sold, otherwise in April and October. One statement covers every demat account of that PAN.</>],
  [Download, 'Not there? Download it', <><A to="https://eservices.nsdl.com/">NSDL IDeAS</A> or <A to="https://www.cdslindia.com/eservices/CAS/Login">CDSL e-CAS</A>, with the PAN and the demat account number. Use the one your demat account is with.</>],
  [KeyRound, 'Open it with the PAN', <>The password is usually the <b>PAN in capital letters</b>. The file is read on this device.</>],
]

export default function StatementGuide({ compact }) {
  return (
    <div className={`sg${compact ? ' sm' : ''}`}>
      <div className="sg-b" aria-label="What it brings"><span>One statement brings</span>{BRINGS.map((b) => { const Icon = b[2]; return <em key={b[0]} style={{ '--c': b[1] }}><Icon size={14} />{b[0]}</em> })}</div>
      <ol>{STEPS.map((s, i) => { const Icon = s[0]; return <li key={s[1]}><i><Icon size={18} /></i><div><b><small>{i + 1}</small>{s[1]}</b><p>{s[2]}</p></div></li> })}</ol>
      <p className="sg-n"><b>NPS</b> is in the statement only after you agree to it once on the NPS site. <b>Mutual funds</b> come from the CAMS statement: <Link to="/import">import it here</Link>.</p>
    </div>
  )
}
