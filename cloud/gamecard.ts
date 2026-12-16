import { initialProfile, parseCard, buildCard, cardKey } from '../lib/gamecard.ts'
import { getActivity, type LiveSnapshot } from './catalog.ts'
import { owner } from './secure.ts'
import { lookup, scope } from './runtime.ts'

export async function profile() {
  const record = await lookup(cardKey)
  const { uid } = scope()
  if (!record)
    return uid === owner ? initialProfile : { ...initialProfile, name: uid.slice(0, 24), bio: '' }
  const card = parseCard(JSON.parse(record.value))
  // Older owner cards saved the original preset alongside custom IDs and picks.
  if (uid === owner && card.bio === '欢迎来我的小岛，一起玩吧！') card.bio = initialProfile.bio
  return card
}
export async function publicCard(live?: LiveSnapshot) {
  const [settings, { feeds }] = await Promise.all([profile(), getActivity(live)])
  return buildCard(settings, feeds)
}
