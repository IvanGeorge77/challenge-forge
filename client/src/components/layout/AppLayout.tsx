import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'

export default function AppLayout() {
  const { pathname } = useLocation()
  return (
    <div className="min-h-dvh lg:flex">
      <Sidebar />
      <main key={pathname} className="min-w-0 flex-1">
        <div className="mx-auto max-w-[1440px] px-4 py-5 sm:p-7 xl:p-9">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
