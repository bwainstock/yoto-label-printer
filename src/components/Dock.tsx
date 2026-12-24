import { useState, type KeyboardEvent, type ReactNode } from 'react'

export interface DockItem {
  id: string
  label: string
  icon: ReactNode
  accent?: boolean
  disabled?: boolean
  /** Runs right away instead of opening a panel. */
  onSelect?: () => void
  panel?: ReactNode
}

interface DockProps {
  items: DockItem[]
  notice: ReactNode
}

/** Bottom toolbar for small screens. Panels open above it and never cover the label. */
export function Dock({ items, notice }: DockProps) {
  const [openId, setOpenId] = useState<string | null>(null)
  const open = items.find(({ id, disabled }) => id === openId && !disabled)

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') setOpenId(null)
  }

  return (
    <section className="dock" aria-label="Label controls" onKeyDown={handleKeyDown}>
      {notice}
      {open?.panel ? (
        <div id="dock-panel" className={`dock-panel dock-panel--${open.id}`} role="group" aria-label={open.label}>
          {open.panel}
        </div>
      ) : null}
      <div className="dock-bar" role="toolbar" aria-label="Label tools">
        {items.map(({ id, label, icon, accent, disabled, onSelect, panel }) => (
          <button
            key={id}
            type="button"
            className={`dock-button${accent ? ' dock-button--accent' : ''}`}
            disabled={disabled}
            aria-expanded={panel ? open?.id === id : undefined}
            aria-controls={open?.id === id ? 'dock-panel' : undefined}
            onClick={() => {
              if (panel) {
                setOpenId(open?.id === id ? null : id)
                return
              }
              setOpenId(null)
              onSelect?.()
            }}
          >
            {icon}
            <span>{label}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
