import { platforms, type Activity, type Game, type MusicLibrary } from './types.ts'

// Only fictional entries. IDs intentionally cannot match real provider IDs.
export const demoTitles = [
  'Aurora Ferry',
  'Lantern Ridge',
  'Sky Orchard',
  'Blue Hour',
  'Cinder Rail',
  'Rain Atlas',
  'Harbor Lights',
  'Small Worlds',
  'Driftwood',
  'Cloud Postal',
  'Orbit Garden',
  'Tidal Paths',
  'Sea Glass',
  'Soft Signals',
  'Frostline',
  'River Town',
  'Luna Station',
  'Summer Kite',
  'Dune Radio',
  'Copper Moon',
  'High Tide',
  'Quiet Valley',
  'Echo Bay',
  'Star Circuit',
  'Amber Trail',
  'The Last Tram',
  'Midsummer',
  'Little Comet',
  'Paper Birds',
  'Northbound',
  'The Shoal',
  'Sea of Fog',
  'Milkwood',
  'Noon Lights',
  'A Fine Line',
  'Night Swim',
  'Golden Pier',
]
export const demoMode = process.env.NEXT_PUBLIC_PLAYLOG_DEMO === '1'
const cover = (index: number) => '/api/sample-art?id=' + index
const date = (now: number, days: number) => new Date(now - days * 86400000).toISOString()

export function demoActivity(now = Date.now()): Activity {
  const feeds: Activity['feeds'] = platforms.map((platform, p) => {
    const history = Array.from({ length: 5 }, (_, i): Game => {
      const index = i * 5 + p
      const complete = (i + p) % 4 === 0
      const total = 24 + index
      const unlocked = complete ? total : Math.floor(total * (0.21 + 0.16 * i))
      return {
        kind: 'game',
        id: platform + '-sample-' + index,
        platform,
        device: ['PC', i % 2 ? 'Switch' : 'Switch 2', 'PS5', 'Xbox Series X', 'PC'][p],
        name: demoTitles[index],
        cover: cover(index),
        date: date(now, Math.floor(index ** 1.9)),
        minutes: 112 + ((index * 723) % 4000),
        playCount: 5 + index,
        firstDate: date(now, Math.floor(index ** 1.9) + 18),
        progress:
          platform === 'switch'
            ? undefined
            : {
                unlocked,
                total,
                ...(platform === 'psn'
                  ? {
                      trophies: {
                        platinum: complete ? 1 : 0,
                        gold: 2,
                        silver: 3,
                        bronze: Math.max(0, unlocked - 5 - Number(complete)),
                      },
                    }
                  : {}),
              },
      }
    })
    return {
      platform,
      history,
      configured: true,
      stale: false,
      failed: false,
      checkedAt: now,
      presence:
        platform === 'steam'
          ? { state: 'playing', current: history[0] }
          : { state: platform === 'epic' ? 'unknown' : 'offline' },
    }
  })
  return {
    feeds,
    douban: {
      configured: true,
      stale: false,
      degraded: false,
      total: 6,
      movies: demoTitles.slice(25, 31).map((name, i) => ({
        kind: 'movie',
        name,
        id: 'movie-sample-' + i,
        cover: cover(25 + i),
        action: i === 5 ? '想看' : i === 4 ? '在看' : '看过',
        date: date(now, 1 + i * 12),
        year: String(2018 + i),
        stars: i < 4 ? 5 - (i % 3) : undefined,
      })),
    },
  }
}
export function demoMusic(now = Date.now()): MusicLibrary {
  return {
    importedAt: date(now, 0),
    tracks: demoTitles.slice(31).map((name, i) => ({
      kind: 'song',
      name,
      id: 'song-sample-' + i,
      cover: cover(31 + i),
      artist: ['Studio Cedar', 'Aster Pond', 'Tempo Grove'][i % 3],
      album: demoTitles[17 + i],
      date: date(now, 0.1 + i),
      duration: 153 + 19 * i,
    })),
  }
}
