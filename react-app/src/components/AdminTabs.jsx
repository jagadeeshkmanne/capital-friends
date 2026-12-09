import { NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ADMIN_PAGES, RESEARCH_PAGES } from './SideNav'

/** The admin pages are one item in the laptop menu; this row on top of them switches between them. */
export default function AdminTabs() {
  const { isAdmin, isResearch } = useAuth()
  const pages = isAdmin ? ADMIN_PAGES : isResearch ? RESEARCH_PAGES : []
  if (pages.length < 2) return null
  return (
    <nav className="adm-tabs" aria-label="Admin pages">
      {pages.map(([to, label, Icon]) => (
        <NavLink key={to} to={to} className={({ isActive }) => `adm-tab${isActive ? ' on' : ''}`}><Icon size={15} />{label}</NavLink>
      ))}
    </nav>
  )
}
