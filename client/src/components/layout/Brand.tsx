import { Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

export function Brand({ compact = false, to = '/' }) {
  return <Link to={to} aria-label="ChallengeForge" className="inline-flex items-center gap-1.5 font-bold text-[16px] sm:gap-2 sm:text-[18px] tracking-[-.045em]">
    <svg aria-hidden="true" viewBox="0 0 32 36" width="29" height="33" fill="currentColor" className="text-accent">
      <path d="M15 1c3 7-1 10-6 15l-6 6C0 14 12 9 15 1Z" opacity=".68"/>
      <path d="M21 0c9 11-3 16-10 25l-1 5c-9-8-1-13 5-19 3-3 5-6 6-11Z"/>
      <path d="M28 10c7 12-8 17-12 26-6-10 9-15 12-26Z" opacity=".85"/>
    </svg>
    {!compact && 'ChallengeForge'}
  </Link>
}

export function ThemeToggle({ label = false }) {
  const [light, setLight] = useState(document.documentElement.dataset.theme === 'light')
  const title = light ? 'Switch to dark mode' : 'Switch to light mode'
  const Icon = light ? Moon : Sun
  function toggle() {
    const mode = light ? 'dark' : 'light'
    document.documentElement.dataset.theme = mode
    try { localStorage.setItem('forge-theme', mode) } catch { /* Session-only in private browsers. */ }
    setLight(!light)
  }
  return <button type="button" title={title} aria-label={title} onClick={toggle}
    className="flex min-h-10 min-w-10 items-center justify-center gap-3 rounded-xl text-sm font-medium text-text-secondary hover:bg-bg-elevated hover:text-text-primary">
    <Icon size={18}/>{label && (light ? 'Dark mode' : 'Light mode')}
  </button>
}
