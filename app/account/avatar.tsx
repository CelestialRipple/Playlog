import { browserText } from '../../lib/i18n'
import type { Send } from './types'
import { useT } from '../language'
import { useRef, useState } from 'react'
import { Avatar } from 'animal-island-ui'
import { Camera } from 'lucide-react'

async function makePortrait(file: File) {
  const tr = browserText()

  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error(tr('请选择 10 MB 以内的 JPG、PNG 或 WebP 图片。'))
  const img = await createImageBitmap(file)
  try {
    const size = Math.min(img.width, img.height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 160
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff9e9'
    context.fillRect(0, 0, 160, 160)
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      img,
      (img.width - size) / 2,
      (img.height - size) / 2,
      size,
      size,
      0,
      0,
      160,
      160,
    )
    for (const quality of [0.9, 0.8, 0.65, 0.5, 0.35, 0.2]) {
      const data = canvas.toDataURL('image/jpeg', quality)
      if (data.length <= 15400) return data
    }
    throw Error(tr('请换一张较小的图片。'))
  } finally {
    img.close()
  }
}

export function AvatarEditor({ image, busy, send }: { image?: string; busy: boolean; send: Send }) {
  const tr = useT()

  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  async function save(value: string | null) {
    if (
      await send(
        { action: 'avatar', image: value },
        value ? tr('头像已更新。') : tr('已恢复默认头像。'),
      )
    ) {
      setPreview('')
      setError('')
    }
  }
  return (
    <fieldset className="port-avatar" disabled={busy || reading}>
      <input
        ref={input}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp"
        onChange={async (e) => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (!file) return
          setReading(true)
          setError('')
          setPreview('')
          try {
            setPreview(await makePortrait(file))
          } catch (err) {
            setError(
              err instanceof Error && !(err instanceof DOMException)
                ? err.message
                : tr('图片无法读取，请重新选择。'),
            )
          } finally {
            setReading(false)
          }
        }}
      />
      <button type="button" className="port-photo" onClick={() => input.current?.click()}>
        <Avatar
          size={76}
          className="member-portrait"
          src={preview || image || '/sprout.svg'}
          alt=""
        />
        <span>
          <Camera size={14} />
          {reading ? tr('处理中') : tr('更换头像')}
        </span>
      </button>
      {preview ? (
        <>
          <button type="button" className="port-primary" onClick={() => save(preview)}>
            {tr('保存头像')}
          </button>
          <button type="button" onClick={() => setPreview('')}>
            {tr('取消')}
          </button>
        </>
      ) : (
        image && (
          <button
            type="button"
            onClick={() => {
              if (confirm(tr('恢复默认头像？'))) void save(null)
            }}
          >
            {tr('恢复默认')}
          </button>
        )
      )}
      {error && <small role="alert">{tr(error)}</small>}
    </fieldset>
  )
}
