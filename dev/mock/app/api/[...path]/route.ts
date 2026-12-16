import { cookies } from 'next/headers'
import { library, options, preferenceKey } from '../../../fixtures.ts'
import { initialProfile, buildCard } from '../../../../../lib/gamecard.ts'
import { designerData } from '../../../../../lib/designer.ts'

export async function GET(request: Request) {
  const { pathname, searchParams } = new URL(request.url)
  const { activity } = library(options((await cookies()).get(preferenceKey)?.value), Date.now())
  const games = activity.feeds.flatMap((feed) => feed.history)
  const reply = (value: unknown, status = 200) =>
    Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } })
  switch (pathname) {
    case '/api/activity':
      return reply(searchParams.has('trailer') ? {} : activity)
    case '/api/designer': {
      const data = designerData('', false, initialProfile, activity.feeds)
      const covers = new Map(games.map((game) => [game.id, game.cover]))
      for (const g of data.games) g.cover = covers.get(g.id)
      return reply(data)
    }
    case '/api/gamecard':
      return reply(buildCard(initialProfile, activity.feeds))
    case '/api/achievements': {
      const id = searchParams.get('detail')
      if (id !== null) {
        const game = games.find((g) => g.id === id)
        if (!game) return reply({}, 404)
        const progress = game.progress
        return reply({
          progress,
          summary: 'Playlog · Local preview',
          badges:
            progress &&
            Array.from({ length: progress.total ?? 0 }, (_, i) => ({
              earned: i < progress.unlocked,
              name: 'Collectible ' + (i + 1),
            })),
        })
      }
      const ids = new Set(searchParams.get('ids')?.split(',') ?? [])
      if (ids.size > 24) return reply({}, 400)
      return reply(
        Object.fromEntries(
          games.filter((g) => ids.has(g.id) && g.progress).map((g) => [g.id, g.progress]),
        ),
      )
    }
    default:
      return reply({}, 404)
  }
}
