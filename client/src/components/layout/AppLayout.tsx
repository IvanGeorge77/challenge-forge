import { Suspense, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useAuthContext } from '../../context/AuthProvider'
import { useDailyTasks } from '../../hooks/useDailyTasks'
import Sidebar from './Sidebar'

export default function AppLayout() {
  const { userId } = useAuthContext()
  return <Workspace key={userId}/>
}

function Workspace() {
  const { pathname } = useLocation()
  const [renamed, setRenamed] = useState<{ id: string; name: string }>()
  const dashboard = useDailyTasks(pathname.replace(/\/+$/, '').toLowerCase() === '/dashboard')
  return (
    <div className="min-h-dvh lg:flex">
      <Sidebar dashboard={dashboard.data} renamed={renamed}/>
      <main key={pathname} className="min-w-0 flex-1">
        <div className="mx-auto max-w-[1440px] px-4 py-5 sm:p-7 xl:p-9">
          <Suspense fallback={<p role="status">Loading…</p>}>
            <Outlet context={{ ...dashboard, setRenamed }}/>
          </Suspense>
        </div>
      </main>
    </div>
  )
}
