import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../lib/api'
import { useToast } from '../context/ToastContext'
import type { DashboardData } from '../types'

export function useDailyTasks() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState(false)
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const version = useRef(0)
  const { addToast } = useToast()

  const refresh = useCallback(async () => {
    const request = ++version.current
    try {
      const dashboard = await api.getDashboard()
      if (version.current === request) {
        setData(dashboard)
        setError(false)
      }
    } catch {
      if (version.current === request) setError(true)
    }
  }, [])

  useEffect(() => {
    refresh()
    const onFocus = () => { if (!busy.current) refresh() }
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      version.current++
    }
  }, [refresh])

  async function save(action: () => Promise<unknown>, message?: string) {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    version.current++
    try {
      await action()
      if (message) addToast('success', message)
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Could not save changes')
    } finally {
      await refresh()
      busy.current = false
      setSaving(false)
    }
  }

  function toggleTask(id: string, completed: boolean) {
    return save(() => completed ? api.uncompleteTask(id) : api.completeTask(id))
  }

  function applyGraceDay(id: string, date: string) {
    return save(() => api.applyGraceDay(id, date), 'Grace day applied')
  }

  return { data, error, saving, refresh, toggleTask, applyGraceDay }
}
