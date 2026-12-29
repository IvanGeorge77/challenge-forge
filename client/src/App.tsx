import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { ClerkLoading, SignedIn, SignedOut, SignIn, SignUp } from '@clerk/clerk-react'
import { Brand, ThemeToggle } from './components/layout/Brand'
import Landing from './pages/Landing'
import AppLayout from './components/layout/AppLayout'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const ChallengeCreate = lazy(() => import('./pages/ChallengeCreate'))
const ChallengeDetail = lazy(() => import('./pages/ChallengeDetail'))
const ChallengeReport = lazy(() => import('./pages/ChallengeReport'))
const Analytics = lazy(() => import('./pages/Analytics'))
const Profile = lazy(() => import('./pages/Profile'))
const History = lazy(() => import('./pages/History'))
const Archive = lazy(() => import('./pages/Archive'))

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ClerkLoading><p role="status" className="p-6 text-text-secondary">Checking your session...</p></ClerkLoading>
      <SignedIn>{children}</SignedIn>
      <SignedOut>
        <Navigate to="/sign-in" replace />
      </SignedOut>
    </>
  )
}

export default function App() {
  return (
    <Suspense fallback={<div role="status" className="p-6">Loading...</div>}>
      <Routes>
        {/* Public landing page */}
        <Route path="/" element={<Landing />} />

        {/* Auth pages */}
        <Route
          path="/sign-in/*"
          element={
            <div className="min-h-screen bg-bg-primary flex flex-col items-center justify-center gap-6 py-8">
              <div className="flex w-full max-w-sm items-center justify-between px-4"><Brand/><ThemeToggle/></div>
              <SignIn
                routing="path"
                path="/sign-in"
                afterSignInUrl="/dashboard"
                appearance={{
                  elements: {
                    rootBox: 'mx-auto',
                    card: 'bg-bg-card border border-border shadow-2xl',
                  },
                }}
              />
            </div>
          }
        />
        <Route
          path="/sign-up/*"
          element={
            <div className="min-h-screen bg-bg-primary flex flex-col items-center justify-center gap-6 py-8">
              <div className="flex w-full max-w-sm items-center justify-between px-4"><Brand/><ThemeToggle/></div>
              <SignUp
                routing="path"
                path="/sign-up"
                afterSignUpUrl="/dashboard"
                appearance={{
                  elements: {
                    rootBox: 'mx-auto',
                    card: 'bg-bg-card border border-border shadow-2xl',
                  },
                }}
              />
            </div>
          }
        />

        {/* Protected app routes with layout */}
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/challenges/new" element={<ChallengeCreate />} />
          <Route path="/challenges/:id" element={<ChallengeDetail />} />
          <Route path="/challenges/:id/report" element={<ChallengeReport />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/history" element={<History />} />
          <Route path="/archive" element={<Archive />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
