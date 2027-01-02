import { useEffect, useState } from 'react'
import { ChevronDown, NotebookPen, Shield } from 'lucide-react'
import api from '../lib/api'
import { formatDate } from '../lib/constants'
import type { Challenge, HistoryDay } from '../types'

const colors = { Completed: 'text-success', Failed: 'text-danger', Pending: 'text-warning', Skipped: 'text-text-muted' }

function Day({ day, latest }: { day: HistoryDay; latest: boolean }) {
  const count = day.tasks.filter(task => task.status === 'Completed').length
  return <details open={latest} className="border-t border-border">
    <summary className="group flex cursor-pointer flex-wrap items-center gap-2 py-4 text-sm">
      <ChevronDown size={16} className="-rotate-90 group-open:rotate-0"/>
      <strong>Day {day.day}</strong>
      <time dateTime={day.date} className="text-text-secondary">{formatDate(day.date)}</time>
      {day.grace && <span className="flex items-center gap-1 text-accent"><Shield size={15}/>Grace day</span>}
      <span className="ml-auto text-xs text-text-secondary">{count}/{day.tasks.length} completed</span>
    </summary>
    <ul className="mb-4 divide-y divide-border rounded-xl bg-bg-elevated px-4">
      {day.tasks.map(task => <li key={task.id} className="py-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 font-medium wrap-anywhere">{task.title}</span>
          <span className={'text-sm font-semibold ' + colors[task.status]}>{task.status}</span>
        </div>
        {task.note && <p className="mt-2 flex gap-2 text-sm text-text-secondary">
          <NotebookPen size={15} className="mt-0.5 shrink-0 text-accent"/>
          <span className="min-w-0 whitespace-pre-wrap wrap-anywhere">{task.note}</span>
        </p>}
      </li>)}
    </ul>
  </details>
}

function Days({ id }: { id: string }) {
  const [days, setDays] = useState<HistoryDay[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (failed) return
    let active = true
    api.getHistory(id).then(rows => { if (active) setDays(rows) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [id, failed])
  if (failed) return <p role="alert">Could not load activity. <button className="text-accent" onClick={() => setFailed(false)}>Retry</button></p>
  if (!days) return <p role="status">Loading activity...</p>
  if (!days.length) return <p className="text-text-muted">No tasks recorded yet.</p>
  return days.map((day, index) => <Day key={day.date} day={day} latest={index === 0}/>)
}

export default function History() {
  const [list, setList] = useState<Challenge[] | null>(null)
  const [selected, setSelected] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (failed) return
    let active = true
    api.getChallenges().then(rows => { if (active) setList(rows) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [failed])

  return <div className="mx-auto max-w-4xl space-y-4 animate-fade-in">
    <h1 className="text-3xl font-bold tracking-tight">History</h1>
    <p className="pb-2 text-text-secondary">Choose a challenge to review daily tasks and notes.</p>
    {failed ? <p role="alert">Could not load challenges. <button className="text-accent" onClick={() => setFailed(false)}>Retry</button></p>
      : !list ? <p role="status">Loading challenges...</p>
      : !list.length && <p className="glass-card panel">Your history will appear here when you start a challenge.</p>}
    {list?.map(c => <section className="glass-card px-5 sm:px-7" key={c.id}>
      <h2><button className="flex w-full items-center justify-between gap-3 py-5 text-left"
        aria-expanded={selected === c.id} onClick={() => setSelected(selected === c.id ? '' : c.id)}>
        <span className="min-w-0">
          <span className="block text-lg font-semibold wrap-anywhere">{c.name}</span>
          <span className="text-xs text-text-muted">Starts {formatDate(c.startDate)} &middot; {c.status.toLowerCase()}</span>
        </span>
        <ChevronDown className={'shrink-0 text-accent ' + (selected === c.id ? 'rotate-180' : '')} size={20}/>
      </button></h2>
      {selected === c.id && <div className="pb-4"><Days id={c.id}/></div>}
    </section>)}
  </div>
}
