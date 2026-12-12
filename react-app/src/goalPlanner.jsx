// Entry for the goal planner frame (goal-planner/app/index.html, a second Vite page, see vite.config.js). The page
// people open is /goal-planner/ (public/goal-planner/index.html, made by seo/gen.py): it shows this in a frame.
import React from 'react'
import { createRoot } from 'react-dom/client'
import { MaskProvider } from './context/MaskContext'
import { ToastProvider } from './context/ToastContext'
import { ConfirmProvider } from './context/ConfirmContext'
import { GuestDataProvider } from './context/DataContext'
import './index.css'
import GoalPlannerPage from './pages/GoalPlannerPage'

const framed = window.parent !== window
// opened on its own (a bookmark, a search result): the planner lives on /goal-planner/
if (!framed) window.location.replace('/goal-planner/')

document.documentElement.setAttribute('data-theme', 'dark')   // the app's own look; no theme provider here
// The app's base CSS pins <body> for the phone app and stops the page from passing a scroll on (overscroll-behavior:
// none). In the frame the page around it does the scrolling: the frame is as tall as the planner, never scrolls
// itself, and a wheel or a swipe over it scrolls the page around it.
const st = document.createElement('style')
st.textContent = 'html,body{position:static!important;height:auto!important;max-height:none!important;transform:none!important;overscroll-behavior:auto!important}html{overflow:hidden!important}body{overflow:visible!important;margin:0}'
document.head.appendChild(st)

const root = document.getElementById('root')
// tell the page around the frame how tall the planner is, every time it changes (a tab, a step of the form), counting
// an open date picker too: it hangs below its field without making the planner's own box taller
let last = 0
const post = () => {
  let b = root.getBoundingClientRect().bottom
  document.querySelectorAll('.react-datepicker-popper').forEach((e) => { b = Math.max(b, e.getBoundingClientRect().bottom + 8) })
  const h = Math.ceil(b) + 2
  if (h === last) return
  last = h
  try { window.parent.postMessage({ cfgp: 'h', h }, window.location.origin) } catch { /* not framed */ }
}
if (framed) {
  if ('ResizeObserver' in window) new ResizeObserver(post).observe(root)
  new MutationObserver(() => requestAnimationFrame(post)).observe(root, { childList: true, subtree: true })
  window.addEventListener('load', post)
}

createRoot(root).render(
  <React.StrictMode>
    <MaskProvider>
      <ToastProvider>
        <ConfirmProvider>
          <GuestDataProvider>
            <GoalPlannerPage />
          </GuestDataProvider>
        </ConfirmProvider>
      </ToastProvider>
    </MaskProvider>
  </React.StrictMode>
)
