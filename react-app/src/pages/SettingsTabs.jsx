// The tabs of Settings, on phones and laptops: each has its own address (/settings/account … /settings/alerts), so a
// refresh, a shared link or a guide opens that tab. Changing tabs replaces the address, so Back leaves the page.
// Styled like the Family & accounts tabs (.ac-tabs in accounts/accounts.css). Under them, on every tab: the second address of the app, to write down.
import { Link } from 'react-router-dom'
import SecondAddress from '../components/SecondAddress'
import './accounts/accounts.css'

export const SETTINGS_TABS = [['account', 'Account'], ['data', 'Data & sync'], ['email', 'Email reports'], ['alerts', 'Alerts']]

export default function SettingsTabs({ tab }) {
  return (
    <>
      <nav className="ac-tabs" role="tablist" aria-label="Settings">
        {SETTINGS_TABS.map(([k, label]) => (
          <Link key={k} role="tab" to={`/settings/${k}`} replace aria-selected={k === tab}>{label}</Link>
        ))}
      </nav>
      <SecondAddress />
    </>
  )
}
