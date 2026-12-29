import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, ChartNoAxesColumn, ShieldCheck } from 'lucide-react'
import { Brand, ThemeToggle } from '../components/layout/Brand'
import { Ring } from '../components/challenge/Activity'
import { useAuthContext } from '../context/AuthProvider'

const tasks = ['Read 20 pages', 'Practice for 30 minutes', 'Write a short reflection']
const features = [
  { icon: CalendarDays, title: 'Pick a finish line', text: 'Choose 7, 15, 30, 60 or 90 days, or pick your own dates. Decide which tasks count toward your streak.' },
  { icon: ShieldCheck, title: 'Keep your streak', text: 'Check off required tasks each day. If you miss a day, use a grace day to keep your challenge streak going.' },
  { icon: ChartNoAxesColumn, title: 'See what worked', text: 'Spot patterns on your activity calendar and review a personal report when your challenge ends.' },
]

export default function Landing() {
  const { isSignedIn } = useAuthContext()
  const [done, setDone] = useState([true, true, false])
  const count = done.filter(Boolean).length
  return <div className="mx-auto max-w-6xl px-5 sm:px-10">
    <header className="flex items-center justify-between border-b border-border py-5">
      <Brand/>
      <nav className="flex items-center gap-1 sm:gap-5">
        <ThemeToggle/>
        <Link className="text-sm font-semibold hover:text-accent" to={isSignedIn ? '/dashboard' : '/sign-in'}>{isSignedIn ? 'Dashboard' : 'Sign in'}</Link>
      </nav>
    </header>
    <main>
      <section className="grid items-center gap-12 py-14 md:grid-cols-[1.2fr_1fr] lg:gap-20 lg:py-24">
        <div>
          <h1 className="text-[clamp(30px,10vw,42px)] md:text-[clamp(36px,4.9vw,66px)] leading-[1.05] font-bold tracking-[-.06em]">Build consistency.<br/><span className="text-accent">One day at a time.</span></h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-text-secondary">Turn a goal into a daily checklist. Track your streak and see how far you’ve come.</p>
          <Link className="primary-action mt-8" to={isSignedIn ? '/challenges/new' : '/sign-up'}>{isSignedIn ? 'New challenge' : 'Start your first challenge'}<ArrowRight size={18}/></Link>
        </div>
        <section className="glass-card p-5 sm:p-8">
          <div className="flex items-center gap-5 border-b border-border pb-6">
            <Ring value={Math.round(count / tasks.length * 100)}/>
            <div><p className="mb-1 text-xs font-medium text-accent">Interactive example</p>
              <h2 className="text-xl font-bold">30 days of learning</h2>
              <p className="mt-1 text-sm text-text-muted" aria-live="polite">{count} of 3 tasks complete</p>
            </div>
          </div>
          {tasks.map((title,i) => <label key={title} className="flex cursor-pointer items-center gap-4 border-b border-border py-4 text-[15px] font-medium last:border-0">
            <input className="task-checkbox" type="checkbox" checked={done[i]} onChange={() => setDone(done.map((value,j) => i === j ? !value : value))}/>
            <span className={done[i] ? 'text-text-muted line-through' : ''}>{title}</span>
          </label>)}
          <p className="mt-2 text-sm font-medium text-accent">{count === 3 ? 'All done for today!' : 'Try checking off a task.'}</p>
        </section>
      </section>
      <section className="grid gap-9 border-t border-border py-12 sm:grid-cols-3">
        {features.map(({icon: Icon,title,text}) => <article key={title}>
          <Icon className="mb-4 text-accent" size={25}/>
          <h2 className="mb-2 text-xl font-semibold">{title}</h2>
          <p className="text-[15px] leading-relaxed text-text-secondary">{text}</p>
        </article>)}
      </section>
    </main>
  </div>
}
