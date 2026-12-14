import { type ReactNode, useState } from 'react'
import { type SelectProps, Select } from 'animal-island-ui'
import { ArrowUpRight, Check, Copy } from 'lucide-react'
import { useT } from '../language'

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="port-panel">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

export function PortalSelect({ label, ...props }: SelectProps & { label: string }) {
  return (
    <div
      className="port-select"
      onKeyDown={(e) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
        const field = e.currentTarget
        // The select updates aria-activedescendant but leaves long menus at the top.
        requestAnimationFrame(() => {
          const id = field.querySelector('[role="combobox"]')?.getAttribute('aria-activedescendant')
          const option = id && document.getElementById(id)
          if (!option || !field.contains(option)) return
          field.querySelector('[data-current]')?.removeAttribute('data-current')
          option.setAttribute('data-current', '')
          option.scrollIntoView({ block: 'nearest', behavior: 'instant' })
        })
      }}
      onPointerOver={(e) =>
        e.currentTarget.querySelector('[data-current]')?.removeAttribute('data-current')
      }
    >
      <span>{label}</span>
      <Select aria-label={label} {...props} />
    </div>
  )
}

export function Go({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="port-go" href={href} target="_blank" rel="noreferrer">
      {children}
      <ArrowUpRight size={15} />
    </a>
  )
}

export function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="port-step">
      <h3>
        <b>{n}</b>
        {title}
      </h3>
      {children}
    </div>
  )
}

export function Snippet({ value }: { value: string }) {
  const tr = useT()

  const [done, set] = useState(false)
  return (
    <div className="port-code">
      <code>{value}</code>
      <button
        title={tr('复制')}
        aria-label={tr('复制')}
        onClick={() =>
          navigator.clipboard
            .writeText(value)
            .then(() => set(true))
            .catch(() => set(false))
        }
      >
        {done ? <Check size={17} /> : <Copy size={17} />}
      </button>
    </div>
  )
}
