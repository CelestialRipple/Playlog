import type { Game, Progress, Song, Movie } from '../../lib/types'
import { Collectible } from '../collection'
import { PlatformIcon } from './heading'
import { Cover } from './cover'
import { thumbnail } from '../collection/spec'

export function GameModel({
  game,
  progress,
  inspect = false,
}: {
  game: Game
  progress?: Progress
  inspect?: boolean
}) {
  const art = game.cover || game.banner
  return (
    <Collectible
      item={game}
      progress={progress}
      inspect={inspect}
      mark={<PlatformIcon platform={game.platform} />}
    >
      <Cover
        key={art}
        preview={inspect ? undefined : thumbnail(art)}
        item={art === game.cover ? game : { ...game, cover: art }}
        sizes="(max-width: 900px) 46vw, 315px"
        eager={inspect}
      />
    </Collectible>
  )
}

export function VinylModel({ song, inspect = false }: { song: Song; inspect?: boolean }) {
  return (
    <Collectible item={song} inspect={inspect}>
      <span className="vinyl-flat" aria-hidden>
        <Cover item={song} sizes={inspect ? '160px' : '90px'} eager={inspect} />
        <span className="vinyl-title">{song.name}</span>
      </span>
    </Collectible>
  )
}

export function FilmModel({ item, inspect = false }: { item: Movie; inspect?: boolean }) {
  return (
    <Collectible item={item} inspect={inspect}>
      <span className="film-flat">
        <Cover
          key={item.cover}
          item={item}
          preview={item.posterPreview}
          sizes={inspect ? '380px' : '(max-width: 600px) 44vw, 195px'}
          eager={inspect}
        />
      </span>
    </Collectible>
  )
}
