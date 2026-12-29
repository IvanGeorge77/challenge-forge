import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ClerkProvider } from '@clerk/clerk-react'
import { AuthProvider } from './context/AuthProvider'
import { ToastProvider } from './context/ToastContext'
import { warmApi } from './lib/api'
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
  warmApi()
  root.render(
    <React.StrictMode>
      <ClerkProvider publishableKey={CLERK_KEY} appearance={{
        variables: {
          colorBackground: 'var(--color-bg-card)',
          colorInputBackground: 'var(--color-bg-input)',
          colorInputText: 'var(--color-text-primary)',
          colorPrimary: 'var(--color-accent)',
          colorText: 'var(--color-text-primary)',
          colorTextSecondary: 'var(--color-text-secondary)',
          colorTextOnPrimaryBackground: 'var(--color-text-inverse)',
        },
      }}>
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
