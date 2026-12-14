import { cookies } from 'next/headers'
import { options, preferenceKey } from '../fixtures'
import Workshop from './workshop'

async function readPreview() {
  const jar = await cookies()
  return { initial: options(jar.get(preferenceKey)?.value), now: Date.now() }
}
export default async function Preview() {
  const snapshot = await readPreview()
  return <Workshop {...snapshot} />
}
