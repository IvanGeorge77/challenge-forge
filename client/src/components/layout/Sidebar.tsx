import { challengeColor } from '../../lib/constants'
import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Archive, History, Calendar, ChartNoAxesColumn, LogOut, Menu, PanelLeft, Plus, Settings, X } from 'lucide-react'
import { useClerk } from '@clerk/clerk-react'
import { useAuthContext } from '../../context/AuthProvider'
import api from '../../lib/api'
import type { Challenge, DashboardData } from '../../types'
import { Brand, ThemeToggle } from './Brand'

const items = [
  { to: '/dashboard', label: 'Today', icon: Calendar },
  { to: '/analytics', label: 'Analytics', icon: ChartNoAxesColumn },
  { to: '/history', label: 'History', icon: History },
  { to: '/archive', label: 'Archive', icon: Archive },
]
export default function Sidebar({ dashboard, renamed }: { dashboard: DashboardData | null; renamed?: { id: string; name: string } }) {
  const { pathname } = useLocation()
  const { signOut } = useClerk()
  const { userName, userImageUrl, userEmail } = useAuthContext()
  const [open, setOpen] = useState(false)
  const [compact, setCompact] = useState(false)
  const [list, setChallenges] = useState<Challenge[] | null>(null)
  const onDashboard = pathname.replace(/\/+$/, '').toLowerCase() === '/dashboard'
  const challenges = onDashboard && dashboard
    ? [...dashboard.tasks.map(g => ({ id: g.challengeId, name: g.challengeName })), ...dashboard.upcoming]
    : list
  const small = compact && !open

  useEffect(() => {
    setOpen(false)
    if (onDashboard) return
    let active = true
    api.getChallenges('ACTIVE').then(list => {
      if (active) setChallenges(list.reverse())
    }).catch(() => { if (active) setChallenges(null) })
    return () => { active = false }
  }, [pathname, onDashboard])

  useEffect(() => {
    function escape(e: KeyboardEvent) { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])

  const displayed = challenges?.map(c =>
    renamed?.id === c.id && pathname === '/challenges/' + c.id ? renamed : c)

  const nav = ({ isActive }: { isActive: boolean }) =>
    'flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium text-[15px] ' +
    (isActive ? 'bg-accent-muted text-accent' : 'text-text-secondary hover:bg-bg-elevated hover:text-text-primary')

  return <>
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-bg-secondary px-4 lg:hidden">
      <Brand to="/dashboard"/>
      <button aria-expanded={open} aria-label="Open navigation" className="p-2" onClick={() => setOpen(true)}><Menu/></button>
    </header>
    {open && <button aria-label="Close menu" className="fixed inset-0 z-40 bg-black/45 lg:hidden" onClick={() => setOpen(false)}/>}
    <aside className={`fixed inset-y-0 left-0 z-40 h-dvh flex-col border-r border-border bg-bg-secondary px-4 py-5 lg:sticky lg:top-0 lg:flex ${open ? 'flex' : 'hidden'} ${small ? 'w-[78px]' : 'w-[265px] lg:w-[242px] xl:w-[260px]'}`}>
      <div className="mb-8 flex min-h-10 items-center justify-between px-1">
        <Brand compact={small} to="/dashboard"/>
        <button aria-label="Close navigation" className="p-1 lg:hidden" onClick={() => setOpen(false)}><X size={20}/></button>
      </div>
      <nav aria-label="Main" className="min-h-0 flex-1 space-y-1 overflow-y-auto" onClick={() => setOpen(false)}>
        {items.map(({ to, icon: Icon, label }) =>
          <NavLink key={to} to={to} title={label} aria-label={label} className={nav}>
            <Icon size={20}/>{!small && label}
          </NavLink>
        )}
        <div className="mt-6 mb-2 flex items-center justify-between border-t border-border px-2 pt-5 text-sm font-medium text-text-muted">
          {!small && 'My challenges'}
          <NavLink to="/challenges/new" aria-label="New challenge" title="New challenge" className="rounded-lg p-1.5 hover:bg-bg-elevated hover:text-accent"><Plus size={17}/></NavLink>
        </div>
        {displayed?.map((c, i) => <NavLink to={`/challenges/${c.id}`} key={c.id} className={nav} title={c.name} aria-label={c.name}>
          <span className="mx-1 size-2.5 shrink-0 rounded-full" style={{background: challengeColor(i)}}/>
          {!small && <span className="truncate text-sm">{c.name}</span>}
        </NavLink>)}
        {!small && challenges?.length === 0 && <NavLink to="/challenges/new" className="block px-2 py-1 text-sm text-accent">Create a challenge</NavLink>}
      </nav>
      <div className={`flex items-center gap-1 border-b border-border py-3 text-text-secondary ${small ? 'flex-col' : 'justify-between px-2'}`}>
        <ThemeToggle label={!small}/>
        <button className="hidden p-2 hover:text-accent lg:block" aria-label="Toggle sidebar" onClick={() => setCompact(!compact)}><PanelLeft size={17}/></button>
      </div>
      <div className={`mt-4 flex items-center gap-2 ${small ? 'flex-col' : ''}`}>
        <NavLink to="/profile" aria-label="Profile settings" className="flex min-w-0 flex-1 items-center gap-2.5 text-sm font-semibold hover:text-accent" onClick={() => setOpen(false)}>
          {userImageUrl ? <img className="size-9 rounded-full" src={userImageUrl} alt=""/> : <Settings size={20}/>}
          {!small && <span className="truncate">{userName || userEmail || 'Profile'}</span>}
        </NavLink>
        <button aria-label="Sign out" title="Sign out" className="p-2 text-text-muted hover:text-danger" onClick={() => signOut({ redirectUrl: '/' })}><LogOut size={17}/></button>
      </div>
    </aside>
  </>
}
