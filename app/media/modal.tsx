import type { ReactNode } from 'react'
import { useT } from '../language'
import { Button, Modal as IslandModal } from 'animal-island-ui'
import { X } from 'lucide-react'

export function Modal({
  label,
  showcase = false,
  children,
  close,
}: {
  label: string
  showcase?: boolean
  children: ReactNode
  close: () => void
}) {
  const tr = useT()

  const search = label === tr('搜索')
  const dismiss = (
    <Button
      aria-label={tr('关闭')}
      size="small"
      className="island-close"
      onClick={close}
      icon={<X size={19} />}
    />
  )
  return (
    <IslandModal
      open
      variant="game"
      typewriter={false}
      title={label}
      footer={null}
      onClose={close}
      width={showcase ? 752 : search ? 640 : 680}
      className={showcase ? 'island-modal media-modal' : 'island-modal'}
    >
      {!search && dismiss}
      {children}
      {search && dismiss}
    </IslandModal>
  )
}
