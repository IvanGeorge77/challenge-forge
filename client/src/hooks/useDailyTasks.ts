import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../lib/api'
import { useToast } from '../context/ToastContext'
import type { DashboardData } from '../types'

function optimistic(data: DashboardData, pending: Map<string, boolean>): DashboardData {
  let change = 0
  let required = 0
  const tasks = data.tasks.map(group => {
    let delta = 0
    const rows = group.tasks.map(task => {
      const completed = pending.get(task.id)
      if (completed === undefined || completed === task.completed) return task
      change += completed ? 1 : -1
      if (task.taskBlueprint.taskType === 'MANDATORY') delta += completed ? 1 : -1
      return { ...task, completed }
    })
    required += delta
    const mandatoryCompleted = group.mandatoryCompleted + delta
    return { ...group, tasks: rows, mandatoryCompleted,
      completionRate: group.mandatoryTotal ? Math.round(100 * mandatoryCompleted / group.mandatoryTotal) : 0 }
  })
  const stats = data.stats
  const todayCompletedTasks = stats.todayCompletedTasks + required
  return { ...data, tasks, stats: { ...stats, todayCompletedTasks,
    totalTasksCompleted: stats.totalTasksCompleted + change,
    todayCompletion: stats.todayTotalTasks ? Math.round(100 * todayCompletedTasks / stats.todayTotalTasks) : 0 } }
}

// The keyed signed-in layout holds one snapshot across route changes.
// It is discarded on logout/account switch and never written to browser storage.
export function useDailyTasks(enabled: boolean) {
  const [snapshot, setSnapshot] = useState<DashboardData | null>(null)
  const [pending, setPending] = useState(new Map<string, boolean>())
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const [slow, setSlow] = useState(false)
  const [saving, setSaving] = useState(false)
  const writes = useRef(new Set<string>())
  const version = useRef(0)
  const lastRead = useRef(0)
  const mounted = useRef(false)
  const { addToast } = useToast()

  const refresh = useCallback(async () => {
    if (writes.current.size) return
    const request = ++version.current
    setLoading(true)
    setError(false)
    try {
      const dashboard = await api.getDashboard()
      if (version.current === request) {
        lastRead.current = Date.now()
        setSnapshot(dashboard)
        setPending(new Map())
      }
    } catch {
      if (version.current === request) setError(true)
    } finally {
      if (version.current === request) setLoading(false)
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; version.current++ }
  }, [])

  useEffect(() => {
    if (!enabled) return
    void refresh()
    const onFocus = () => { if (Date.now() - lastRead.current > 30000) void refresh() }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [enabled, refresh])

  useEffect(() => {
    if (!loading) { setSlow(false); return }
    const timer = setTimeout(() => setSlow(true), 3000)
    return () => clearTimeout(timer)
  }, [loading])

  async function save(id: string, action: () => Promise<unknown>, completed?: boolean) {
    if (writes.current.has(id)) return
    writes.current.add(id)
    version.current++
    setLoading(false)
    setSaving(true)
    if (completed !== undefined) setPending(prev => new Map(prev).set(id, completed))
    try {
      await action()
      if (mounted.current && completed !== undefined) {
        setSnapshot(prev => prev && optimistic(prev, new Map([[id, completed]])))
        setPending(prev => { const next = new Map(prev); next.delete(id); return next })
      }
      if (mounted.current && completed === undefined) addToast('success', 'Grace day applied')
    } catch (err) {
      if (!mounted.current) return
      setPending(prev => { const next = new Map(prev); next.delete(id); return next })
      addToast('error', err instanceof Error ? err.message : 'Could not save changes')
    } finally {
      writes.current.delete(id)
      if (mounted.current && !writes.current.size) {
        setSaving(false)
        void refresh()
      }
    }
  }

  async function saveNote(id: string, value: string) {
    const { note } = await api.saveNote(id, value)
    if (!mounted.current) return
    setSnapshot(prev => prev && ({ ...prev, tasks: prev.tasks.map(group => ({
      ...group, tasks: group.tasks.map(task => task.id === id ? { ...task, note } : task),
    })) }))
    // Supersede any dashboard read that started before this write committed.
    void refresh()
  }

  function toggleTask(id: string, completed: boolean) {
    return save(id, () => completed ? api.uncompleteTask(id) : api.completeTask(id), !completed)
  }

  function applyGraceDay(id: string, date: string) {
    return save(id, () => api.applyGraceDay(id, date))
  }

  const data = snapshot && pending.size ? optimistic(snapshot, pending) : snapshot
  return { data, error, saving, pending, loading, slow, refresh, saveNote, toggleTask, applyGraceDay }
}
