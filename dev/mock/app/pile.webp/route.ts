import { atlas } from '../../art.ts'
export function GET() {
  return new Response(atlas, { headers: { 'Content-Type': 'image/svg+xml' } })
}
