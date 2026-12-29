import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ClerkProvider } from '@clerk/clerk-react'
import { AuthProvider } from './context/AuthProvider'
import { ToastProvider } from './context/ToastContext'
import App from './App'
import './index.css'

const CLERK_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

const root = ReactDOM.createRoot(document.getElementById('root')!)

if (!CLERK_KEY) {
  root.render(
    <main role="alert" className="mx-auto max-w-lg p-8">
      <h1 className="text-xl font-bold">Sign-in needs configuration</h1>
      <p>Set VITE_CLERK_PUBLISHABLE_KEY in client/.env and restart the frontend.</p>
    </main>
  )
} else {
  root.render(
    <React.StrictMode>
      <ClerkProvider publishableKey={CLERK_KEY}>
        <BrowserRouter>
          <AuthProvider>
            <ToastProvider>
              <App />
            </ToastProvider>
          </AuthProvider>
        </BrowserRouter>
      </ClerkProvider>
    </React.StrictMode>,
  )
}
