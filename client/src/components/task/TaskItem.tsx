import { useState } from 'react'
import { NotebookPen } from 'lucide-react'
import type { DailyTaskInstance } from '../../types'
import { DIFFICULTY_LABELS } from '../../lib/constants'

export default function TaskItem({ task, saving, saveNote, toggle }: {
  task: DailyTaskInstance
  saving: boolean
  saveNote: (id: string, value: string) => Promise<void>
  toggle: (id: string, completed: boolean) => void
}) {
  const { taskBlueprint: bp, completed } = task
  const [draft, setDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit() {
    if (draft === null || busy) return
    setBusy(true)
    setError('')
    try {
      await saveNote(task.id, draft)
      setDraft(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save note. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="border-b border-border/80 pb-2 last:border-0">
  <label className="flex min-h-12 cursor-pointer items-center gap-3.5 pt-3 pb-1 hover:text-accent">
    <input type="checkbox" className="task-checkbox" aria-label={bp.title} checked={completed}
      disabled={saving || draft !== null} onChange={() => toggle(task.id, completed)}/>
    <span className="min-w-0 flex-1">
      <span className={'block text-[15px] font-medium wrap-anywhere ' + (completed ? 'text-text-muted line-through' : '')}>{bp.title}</span>
      {!completed && <span className="block truncate text-[13px] text-text-muted">{task.challenge.name}{bp.taskType === 'OPTIONAL' && ' · Optional'}</span>}
    </span>
    {!completed && <span className="text-[13px] text-text-secondary">{DIFFICULTY_LABELS[bp.difficulty]}</span>}
  </label>
  <div className="ml-9 text-sm">
    {draft === null ? <>
      {task.note && <p className="my-1 whitespace-pre-wrap wrap-anywhere text-text-secondary">{task.note}</p>}
      <button className="flex items-center gap-1.5 py-1.5 text-xs font-medium text-accent"
        onClick={() => { setDraft(task.note ?? ''); setError('') }}>
        <NotebookPen size={14}/>{task.note ? 'Edit note' : 'Add note'}
      </button>
    </> : <form className="my-2 space-y-2" onSubmit={event => { event.preventDefault(); void submit() }}>
      <textarea autoFocus rows={3} maxLength={2000} aria-label={'Note for ' + bp.title}
        className="w-full rounded-xl border border-border bg-bg-elevated p-3 focus:outline-accent"
        placeholder="What did you work on today?" value={draft} disabled={busy}
        onChange={event => setDraft(event.target.value)}/>
      {error && <p role="alert" className="text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={busy || draft.trim() === (task.note ?? '')} className="font-semibold text-accent disabled:opacity-50">
          {busy ? 'Saving...' : draft.trim() || !task.note ? 'Save note' : 'Remove note'}
        </button>
        <button type="button" disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
        <span className="ml-auto text-xs text-text-muted">{draft.length}/2000</span>
      </div>
    </form>}
  </div>
  </div>
}
