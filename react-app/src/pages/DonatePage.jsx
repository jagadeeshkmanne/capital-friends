import { Navigate } from 'react-router-dom'

// Donate was replaced by Get help (21 Dec 2026): an old /donate link lands on Home
export default function DonatePage() {
  return <Navigate to="/" replace />
}
