import type { DailyTaskInstance } from '../../types'
import { DIFFICULTY_LABELS } from '../../lib/constants'

export default function TaskItem({ task, saving, toggle }: {
  task: DailyTaskInstance
  saving: boolean
  toggle: (id: string, completed: boolean) => void
}) {
  const { taskBlueprint: bp, completed } = task
  return <label className="flex min-h-12 cursor-pointer items-center gap-3.5 border-b border-border/80 py-3 last:border-0 hover:text-accent">
    <input type="checkbox" className="task-checkbox" aria-label={bp.title} checked={completed}
      disabled={saving} onChange={() => toggle(task.id, completed)}/>
    <span className="min-w-0 flex-1">
      <span className={'block text-[15px] font-medium wrap-anywhere ' + (completed ? 'text-text-muted line-through' : '')}>{bp.title}</span>
      {!completed && <span className="block truncate text-[13px] text-text-muted">{task.challenge.name}{bp.taskType === 'OPTIONAL' && ' · Optional'}</span>}
    </span>
    {!completed && <span className="text-[13px] text-text-secondary">{DIFFICULTY_LABELS[bp.difficulty]}</span>}
  </label>
}
