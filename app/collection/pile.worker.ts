import { createPile } from './pile-world'
import type { PileInput } from './pile-layout'

let world: ReturnType<typeof createPile> | undefined

self.onmessage = ({ data }: MessageEvent<PileInput & { generation: number }>) => {
  if (data.type === 'start') world = createPile(data.pieces, data.aspect, data.still)
  else world?.input(data)
  if (!world || (data.type !== 'tick' && data.type !== 'start')) return
  const points = world.positions()
  self.postMessage(
    { points, idle: world.idle(), generation: data.generation },
    { transfer: [points.buffer] },
  )
}
