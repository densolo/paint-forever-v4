import { shortcut as platformShortcut } from '../../shortcut'
import { useEffect, useRef, useState, type ReactNode } from 'react'

interface DropdownProps {
  label: ReactNode
  title: string
  disabled?: boolean
  /** Renders the menu; call `close` after a choice. */
  children: (close: () => void) => ReactNode
  className?: string
  /** Extra classes for the button, e.g. `large`. */
  buttonClassName?: string
  /** Shows the button as pressed (the tool it belongs to is active). */
  active?: boolean
  /** Extra classes for the popup, e.g. a grid instead of a list. */
  menuClassName?: string
}

/** A ribbon button that opens a menu (or any popup) below it; closes on outside click or Escape. */
export function Dropdown({ label, title, disabled, children, className, buttonClassName, active, menuClassName }: DropdownProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className={`dropdown ${className ?? ''}`} ref={ref}>
      <button
        type="button"
        className={`ribbon-button${buttonClassName ? ` ${buttonClassName}` : ''}${active ? ' active' : ''}`}
        title={title} disabled={disabled}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {label}
        <span className="caret">▾</span>
      </button>
      {open && <div className={`menu${menuClassName ? ` ${menuClassName}` : ''}`} role="menu">{children(() => setOpen(false))}</div>}
    </div>
  )
}

interface MenuItemProps {
  onClick: () => void
  children: ReactNode
  checked?: boolean
  disabled?: boolean
  shortcut?: string
}

export function MenuItem({ onClick, children, checked, disabled, shortcut }: MenuItemProps) {
  return (
    <button type="button" role="menuitem" className={`menu-item${checked ? ' checked' : ''}`} disabled={disabled} onClick={onClick}>
      <span className="check">{checked ? '✓' : ''}</span>
      <span className="menu-label">{children}</span>
      {shortcut && <span className="shortcut">{platformShortcut(shortcut)}</span>}
    </button>
  )
}
