import { Check, Flame, Shield, TrendingUp } from 'lucide-react'
import { formatDate } from '../../lib/constants'
import type { ActivityDay, OverviewStats } from '../../types'

export function Ring({ value }: { value: number }) {
  return <div className="progress-ring" aria-label={value + '% complete'}>
    <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100" fill="none" strokeWidth="10" aria-hidden="true">
      <circle cx="50" cy="50" r="44" stroke="var(--track)"/>
      <circle cx="50" cy="50" r="44" pathLength="100" stroke="var(--color-accent)" strokeLinecap="round"
        strokeDasharray={value + ' 100'} opacity={value ? 1 : 0}/>
    </svg>
    {value}%
  </div>
}

function PointTrend({ days }: { days: ActivityDay[] }) {
  let sum = 0
  const series = days.slice(-14).map(day => sum += day.points)
  const points = series.map((v,i) => [i * 10, 40 - 36 * v / Math.max(1, sum)].join(',')).join(' ')
  return <svg viewBox="0 0 130 46" role="img" className="min-w-0 flex-1 max-w-36" aria-label={sum + ' task points in the last 14 days'}>
    <title>{sum} task points earned over the last 14 days, cumulative</title>
    <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
      <stop stopColor="var(--color-accent)" stopOpacity=".32"/><stop offset="1" stopColor="var(--color-accent)" stopOpacity="0"/>
    </linearGradient>
    <polygon points={'0,46 ' + points + ' 130,46'} fill="url(#area)"/>
    <polyline points={points} stroke="var(--color-accent)" strokeWidth="2.5" fill="none" strokeLinejoin="round"/>
  </svg>
}

export function Overview({ stats, activity }: { stats: OverviewStats; activity: ActivityDay[] }) {
  return <div className="overview glass-card">
    <section className="flex items-center gap-4">
      <Ring value={stats.todayCompletion}/>
      <div><h2>Daily progress</h2><p className="mt-1.5 text-sm text-text-secondary">{stats.todayCompletedTasks} of {stats.todayTotalTasks} required</p></div>
    </section>
    <section>
      <h2><Flame/>{stats.globalStreak} day streak</h2>
      <div className="mt-3 flex justify-between gap-1">
        {activity.slice(-7).map(day => <div key={day.date} className="flex flex-col items-center gap-1.5 text-xs font-medium text-text-muted" title={formatDate(day.date) + (day.grace ? ' - Grace day' : '')}>
          {new Date(day.date).toLocaleDateString('en-US', { weekday: 'narrow', timeZone: 'UTC' })}
          <span aria-label={day.grace ? 'Grace day' : day.contributed ? 'Mandatory task complete' : 'No mandatory task complete'}
            className={'grid size-[22px] place-items-center rounded-full ' + (day.contributed ? 'bg-accent text-text-inverse' : 'border-2 border-text-muted/50')}>
            {day.grace ? <Shield size={15} strokeWidth={2.5}/> : day.contributed && <Check size={14} strokeWidth={3}/>}
          </span>
        </div>)}
      </div>
    </section>
    <section>
      <h2><TrendingUp/>Productivity score</h2>
      <div className="mt-3 flex items-end justify-between gap-3">
        <strong className="text-[clamp(28px,2.8vw,44px)] leading-tight tracking-[-.055em]">{stats.productivityScore.toLocaleString()}</strong>
        <PointTrend days={activity}/>
      </div>
    </section>
  </div>
}

export function ActivityGrid({ days }: { days: ActivityDay[] }) {
  const max = Math.max(1, ...days.map(d => d.points))
  const colors = [0, 1, 2, 3, 5].map(n => 'var(--color-heatmap-' + n + ')')
  const weeks = Math.ceil(days.length / 7)
  return <section className="panel glass-card">
    <h2 className="mb-4">Activity</h2>
    <div className="flex gap-2 text-[11px] text-text-muted">
      <div className="grid grid-rows-[20px_repeat(7,1fr)] gap-[3px]">
        {['', 'Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((s,i) => <span className="flex min-h-0 items-center leading-none" key={i}>{s}</span>)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative h-[23px]">
          {days.map((day,i) => i % 7 === 0 && i / 7 < weeks - 2 && new Date(day.date).getUTCDate() <= 7 &&
            <span key={day.date} className="absolute" style={{left: i / 7 / weeks * 100 + '%'}}>
              {new Date(day.date).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}
            </span>)}
        </div>
        <div className="grid grid-flow-col grid-rows-7 gap-[3px]" style={{gridTemplateColumns: 'repeat(' + weeks + ', minmax(0,1fr))'}}>
          {days.map(day => {
            const label = formatDate(day.date) + ' · ' + day.points + ' task points' + (day.grace ? ' - Grace day' : '')
            return <span key={day.date} title={label} aria-label={label} className="w-full min-w-0 aspect-square min-h-[11px] rounded-[3px] hover:outline"
              style={{ background: day.grace ? 'var(--color-accent)' : colors[Math.ceil(4 * day.points / max)] }}>
              {day.grace && <Shield className="size-full text-text-inverse" strokeWidth={3}/>}
            </span>
          })}
        </div>
      </div>
    </div>
    <div className="mt-4 flex items-center justify-end gap-1 text-xs text-text-muted">
      <span className="mr-auto flex items-center gap-1"><Shield size={13}/> Grace day</span>Less
      {colors.map(color => <span key={color} className="size-2.5 rounded-xs" style={{background:color}}/>)}More
    </div>
  </section>
}
