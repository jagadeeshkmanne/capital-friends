import { createContext, useContext, useEffect } from 'react'

const ThemeContext = createContext()

// Dark only. The light theme is switched off: whatever an earlier visit stored, the app is always dark.
// (`theme` and `toggle` stay in the context so every screen that reads them keeps working; toggle does nothing.)
export function ThemeProvider({ children }) {
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'dark')
    try { localStorage.setItem('cf-theme', 'dark'); localStorage.setItem('cf-theme-choice', 'dark') } catch { /* private mode: the attribute above is enough */ }
  }, [])
  const toggle = () => {}
  return (
    <ThemeContext.Provider value={{ theme: 'dark', toggle }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
