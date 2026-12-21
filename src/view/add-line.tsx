import { Button } from '@/components/ui/button.tsx'

/** A box for one line, with Add and Cancel: the same Enter / shift-Enter pair every box here uses. */
export function AddLine({
  label,
  value,
  onChange,
  onAdd,
  onCancel,
  busy,
}: {
  label: string
  value: string
  onChange: (text: string) => void
  onAdd: () => void
  onCancel?: () => void
  busy: boolean
}) {
  return (
    <div className="flex flex-col gap-1 px-2 pb-1.5" data-add-line>
      <textarea
        aria-label={label}
        autoFocus
        rows={2}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && onCancel) onCancel()
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            onAdd()
          }
        }}
        placeholder="What does this one still owe?"
        className="w-full resize-y rounded border bg-background px-1.5 py-1 text-[0.75rem] leading-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <Button type="button" size="container" disabled={busy || !value.trim()} onClick={onAdd}>
          Add
        </Button>
        {onCancel ? (
          <Button type="button" variant="ghost" size="container" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </div>
  )
}
