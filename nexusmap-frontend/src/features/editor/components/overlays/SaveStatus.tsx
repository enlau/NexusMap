import { CircleDashed } from 'lucide-react'
import {
  useEditorSelector,
  useSyncSelector,
} from '../../hooks/useEditorSelector'
export function SaveStatus() {
  const sequence = useEditorSelector((state) => state.sequence)
  const sync = useSyncSelector((state) => state)
  const label =
    sync.status === 'local-only'
      ? sequence
        ? 'Local changes · not saved'
        : 'Local session'
      : sync.status === 'saved' && sequence > sync.savedSequence
        ? 'Changes pending'
        : (
            {
              pending: 'Changes pending',
              saving: 'Saving…',
              saved: 'All changes saved',
              error: 'Changes not saved',
              conflict: 'Save conflict',
            } as const
          )[sync.status]
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 text-eyebrow text-muted"
      title={sync.error ?? undefined}
    >
      <CircleDashed size={14} aria-hidden="true" />
      {label}
    </span>
  )
}
