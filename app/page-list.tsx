import { useRef, useState, type ReactNode } from 'react'
import { Pagination } from 'animal-island-ui'

export function Pager({
  page,
  pages,
  onPage,
  label,
}: {
  page: number
  pages: number
  onPage: (p: number) => void
  label: string
}) {
  if (pages < 2) return null
  return (
    <div className="page-controls" role="group" aria-label={label}>
      <Pagination
        variant="teal"
        total={pages}
        current={page}
        pageSize={1}
        onChange={onPage}
        showSizeChanger={false}
        showTotal={false}
        showQuickJumper={pages > 7}
      />
    </div>
  )
}

export function Paged<T>({
  items,
  render,
  label,
  grid,
  onTurn,
  limit = 24,
}: {
  items: T[]
  render: (v: T, slot: number) => ReactNode
  label: string
  grid?: string
  onTurn?: () => void
  limit?: number
}) {
  const [number, setNumber] = useState(1)
  const pages = Math.ceil(items.length / limit)
  const page = Math.min(number, pages || 1)
  const ref = useRef<HTMLDivElement>(null)
  function go(p: number) {
    if (p === page) return
    setNumber(p)
    const top = onTurn ? ref.current?.closest('.shelf') : ref.current
    top?.scrollIntoView({ block: 'start', behavior: 'instant' })
    onTurn?.()
  }
  return (
    <div className="library" ref={ref}>
      <div className={grid}>{items.slice((page - 1) * limit, page * limit).map(render)}</div>
      <Pager label={label} page={page} pages={pages} onPage={go} />
    </div>
  )
}
