# Playlog

**A self-hosted log for games, movies and music** · [简体中文](README.md)

Playlog turns your activity into a 3D room and a collection of cartridges, discs, film and vinyl. Browse your timeline, explore achievements and yearly summaries, and export a player card or tier list from your library. The interface follows the browser language and supports English and Simplified Chinese.

![The Playlog room](public/lounge.webp)

## Try the demo

Use Node.js 24 and npm. Run the following from the project root.

```sh
npm ci
npm run demo
```

Open [localhost](http://127.0.0.1:3000). This mode uses fictional entries with locally generated artwork, no provider accounts and no database. Press Ctrl+C to stop it.

## Run your own instance

Copy `.env.example` to `.env.local` for a new install. Choose an origin, a permanent lowercase owner ID and a time zone. Only public settings belong in `NEXT_PUBLIC_*`. Set `NEXT_PUBLIC_SOURCE_URL` to the complete source of the deployed version. Rebuild after changing public fields.

| Mode | Command | Scope |
| --- | --- | --- |
| Local | `npm run dev` | Connect providers at [settings](http://127.0.0.1:3000/settings). Keep this server on loopback. |
| Node | `npm run build` then `npm start` | Single profile using server settings. Keep the local editor disabled. |
| Docker | `docker compose --env-file .env.local up --build -d` | Single profile on 127.0.0.1 with a persistent data volume. |
| Cloudflare local | `npm run cloud:dev` | Wrangler 4, local accounts and storage on port 8787. |
| Cloudflare remote | [Deployment guide](cloud/README.md#english-quick-start) | Workers, D1, Durable Objects, accounts and browser-based connections. |

The Cloudflare version starts with registration disabled. New profiles are public by default. Users can change visibility, opt into device status, import selected files, and share `/u/<id>`. The status API and embeds require individual grants. The standalone Node version has no multi-user login. Secure any public deployment and check the [security notes](SECURITY.md) before connecting real accounts.

Steam, Switch, PlayStation, Xbox and Epic coverage depends on provider access and privacy settings. A missing playtime is unknown. The movie collection uses Douban. Apple Music history comes from an export. Music is separate from the game and film timeline.

This preview targets **fresh installations**. Do not reuse an older installation's database or encryption keys. Bulk export, account deletion and retention tools for service operators remain on the roadmap.

## Development and license

Run `npm run check` for lint, types and tests. Run `npm run cloud:build` to build an empty Worker package locally without publishing. Read the [contributing guide](CONTRIBUTING.md) and [release notes](CHANGELOG.md).

The project code is licensed under [AGPL-3.0-only](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for dependencies, fonts, icons, artwork and trademarks.
