import { useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { BookOpen, Briefcase, ChevronDown, Code2, Dumbbell, Heart, Plus, SlidersHorizontal, Target, Wallet } from 'lucide-react'
import { Overview, ActivityGrid } from '../components/challenge/Activity'
import Button from '../components/ui/Button'
import Modal from '../components/ui/Modal'
import { SkeletonCard } from '../components/ui/Skeleton'
import TaskItem from '../components/task/TaskItem'
import type { useDailyTasks } from '../hooks/useDailyTasks'
import { useAuthContext } from '../context/AuthProvider'
import { challengeColor, formatDate } from '../lib/constants'
import type { DailyTaskGroup, MissedDay } from '../types'

function ChallengeRow({ group, today, index }: { group: DailyTaskGroup; today: string; index: number }) {
  const { challenge, taskBlueprint } = group.tasks[0]
  const day = (s: string) => Math.ceil(Date.parse(s) / 86400000)
  const duration = Math.max(1, day(challenge.endDate) - day(challenge.startDate))
  const elapsed = Math.min(duration, day(today) - day(challenge.startDate) + 1)
  const percent = Math.round(elapsed / duration * 100)
  const Icon = { LEARNING: Code2, FITNESS: Dumbbell, HEALTH: Heart, CAREER: Briefcase, FINANCE: Wallet, PERSONAL: BookOpen, CUSTOM: Target }[taskBlueprint.category]
  const color = challengeColor(index)
  return <Link to={'/challenges/' + challenge.id} className="group flex items-center gap-3 border-b border-border py-4 last:border-0 last:pb-1">
    <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{color, background: 'color-mix(in srgb,' + color + ' 15%, transparent)'}}><Icon size={21}/></span>
    <div className="min-w-0 flex-1">
      <h3 className="text-[15px] font-semibold group-hover:text-accent">{challenge.name}</h3>
      <p className="mt-1 text-xs text-text-muted">Day {elapsed} of {duration}</p>
    </div>
    <div className="w-[29%] space-y-2 text-right text-sm font-medium">
      <p>{percent}%</p>
      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--track)]"><div className="h-full rounded-full" style={{width: percent + '%', background: color}}/></div>
    </div>
  </Link>
}

export default function Dashboard() {
  const { data, error, saving, pending: changes, slow, loading, refresh, saveNote, toggleTask, applyGraceDay } = useOutletContext<ReturnType<typeof useDailyTasks>>()
  const { userName } = useAuthContext()
  const [grace, setGrace] = useState<MissedDay | null>(null)
  const [expanded, setExpanded] = useState(true)
  const [filters, setFilters] = useState(false)
  const [filter, setFilter] = useState('')

  if (error && !data) return <div className="glass-card panel space-y-4 text-center">
    <p role="alert">Could not refresh your dashboard. Check your connection and try again.</p>
    <Button onClick={refresh}>Retry</Button>
  </div>
  if (!data) return <div className="space-y-5" role="status" aria-label="Loading dashboard"><p className="text-sm text-text-secondary">{slow ? 'The server is taking a little longer to respond. Your dashboard will open automatically.' : 'Loading your dashboard...'}</p><SkeletonCard/><SkeletonCard/></div>

  const { stats, activity, tasks, upcoming, missedDays, user } = data
  const name = (user.name || userName || '').trim().split(' ')[0]
  let hour = new Date().getHours()
  try { hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: user.timezone, hour: '2-digit', hourCycle: 'h23' }).format(new Date())) } catch { /* older profiles */ }
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const activeFilter = tasks.some(group => group.challengeId === filter) ? filter : ''
  const entries = tasks.flatMap(group => group.tasks).filter(task => !activeFilter || task.challengeId === activeFilter)
  const pending = entries.filter(task => !task.completed)
  const completed = entries.filter(task => task.completed)
  const renderTask = (task: typeof entries[number]) => <TaskItem key={task.id} task={task} saveNote={saveNote} saving={changes.has(task.id) || error} toggle={toggleTask}/>

  return <div className="animate-fade-in space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-4 pb-1">
      <div className="min-w-0">
        <p className="mb-1 text-sm font-medium text-text-secondary">
          {new Date(stats.today).toLocaleDateString('en-US', { timeZone:'UTC', weekday:'long', month:'long', day:'numeric' })}
        </p>
        <h1 className="text-[clamp(26px,3vw,40px)] font-bold tracking-[-.05em]">{greeting}{name && ', ' + name}</h1>
      </div>
      <Link to="/challenges/new" className="primary-action"><Plus size={18}/>New challenge</Link>
    </header>
    {error ? <div role="alert" className="flex items-center justify-between gap-3 text-sm text-warning">
      Could not refresh. Showing the last available tasks.<Button size="sm" onClick={refresh}>Retry</Button>
    </div> : (saving || loading) && <span role="status" className="fixed bottom-4 right-4 z-20 rounded-xl bg-bg-elevated px-3 py-2 text-xs text-text-secondary shadow-sm">
      {saving ? 'Saving...' : 'Updating dashboard...'}
    </span>}
    <Overview stats={stats} activity={activity}/>
    {missedDays.map(day => <div key={day.challengeId} className="glass-card flex flex-wrap items-center justify-between gap-3 p-4">
      <div><h3 className="font-semibold">{day.challengeName}</h3>
        <p className="text-sm text-text-secondary">You missed yesterday’s required tasks. Grace days left: {day.graceDaysRemaining}</p></div>
      {day.consecutive ? <span className="text-sm text-text-muted">Grace cannot be used on consecutive dates.</span> : day.graceDaysRemaining > 0 && <Button size="sm" variant="outline" disabled={saving || error} onClick={() => setGrace(day)}>Use grace day</Button>}
    </div>)}
    <div className="grid items-start gap-5 md:grid-cols-[1.35fr_1fr]">
      <section className="panel glass-card">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2>Today’s tasks</h2>
          {!!tasks.length && <button title="Filter tasks" aria-label="Filter tasks" aria-expanded={filters} className={'rounded-lg p-2 hover:bg-bg-elevated ' + (filter || filters ? 'text-accent' : 'text-text-secondary')} onClick={() => {setFilters(!filters); setFilter('')}}><SlidersHorizontal size={19}/></button>}
        </div>
        {filters && <select aria-label="Challenge filter" className="mt-4 w-full rounded-lg border border-border bg-bg-input p-2 text-sm" value={activeFilter} onChange={e => setFilter(e.target.value)}>
          <option value="">All challenges</option>
          {tasks.map(group => <option key={group.challengeId} value={group.challengeId}>{group.challengeName}</option>)}
        </select>}
        {pending.length ? <>
          <h3 className="mt-5 mb-1 font-semibold">Up next</h3>
          {pending.map(renderTask)}
        </> : <div className="py-10 text-center">
          <Target className="mx-auto mb-3 text-accent" size={28}/>
          <h3 className="text-lg font-semibold">{completed.length ? 'All caught up' : 'No tasks for today'}</h3>
          {!entries.length && <p className="mt-2 text-sm text-text-muted">{upcoming.length ? 'Your upcoming challenges will appear here when they start.' : 'Create a challenge to start your daily list.'}</p>}
        </div>}
        {!!completed.length && <>
          <button className="flex w-full items-center gap-2 pt-5 pb-1 font-semibold" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            Completed <span className="rounded-full bg-bg-elevated px-2 py-0.5 text-xs">{completed.length}</span>
            <ChevronDown size={17} className={expanded ? 'text-text-muted' : '-rotate-90 text-text-muted'}/>
          </button>
          {expanded && completed.map(renderTask)}
        </>}
      </section>
      <div className="min-w-0 space-y-5">
        <section className="glass-card panel">
          <h2 className="mb-1">Active challenges</h2>
          {tasks.map((group,i) => <ChallengeRow key={group.challengeId} group={group} today={stats.today} index={i}/>)}
          {!tasks.length && <Link className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent" to="/challenges/new"><Plus size={16}/>Create a challenge</Link>}
          {!!upcoming.length && <h3 className="mt-5 font-semibold">Upcoming</h3>}
          {upcoming.map(c => <Link key={c.id} to={'/challenges/' + c.id} className="mt-3 flex flex-wrap justify-between gap-2 text-sm hover:text-accent">
            <span>{c.name}</span><span className="text-text-muted">Starts {formatDate(c.startDate)}</span>
          </Link>)}
        </section>
        <ActivityGrid days={activity}/>
      </div>
    </div>
    <Modal isOpen={!!grace} onClose={() => setGrace(null)} title="Use a grace day?">
      {grace && <>
        <p className="text-sm text-text-secondary">Protect your streak for <strong>{grace.challengeName}</strong> on {formatDate(grace.date)}. You have {grace.graceDaysRemaining} left.</p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setGrace(null)}>Cancel</Button>
          <Button onClick={() => {applyGraceDay(grace.challengeId, grace.date); setGrace(null)}}>Use grace day</Button>
        </div>
      </>}
    </Modal>
  </div>
}
