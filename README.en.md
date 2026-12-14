<h1 align="center">
  <img src="public/sprout.svg" alt="" width="56"><br>
  Playlog
</h1>

<p align="center">
  A self-hosted journal for games, movies and music<br>
  <a href="https://plog.hiripple.com/">Live demo</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="cloud/README.md#english-quick-start">Deploy on Cloudflare</a> ·
  <a href="README.md">简体中文</a>
</p>

<a href="https://plog.hiripple.com/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/lounge-night.webp">
    <img src="public/lounge.webp" width="100%" alt="Playlog’s seaside gaming room">
  </picture>
</a>

Playlog puts your Steam, Switch, PlayStation, Xbox and Epic games on one shelf. Pick up a cartridge or disc to see when you last played, how many hours you spent with the game and which achievements you unlocked.

The room on your homepage changes with the time of day. While you play, the cover of your current game appears on the TV. Scroll down to find movies you’ve marked on Douban and songs you’ve listened to in Apple Music.

[Browse the library](https://plog.hiripple.com/#games) · [Explore the timeline](https://plog.hiripple.com/#timeline) · [See a year in review](https://plog.hiripple.com/#analysis) · [Make a player card](https://plog.hiripple.com/gamecard)

## Quick start

Install Node.js 24 and run these commands from the project directory.

```sh
npm ci
npm run dev
```

Open [Settings](http://127.0.0.1:3000/settings), choose a platform and follow the steps to connect your account. Your records will appear on the [homepage](http://127.0.0.1:3000).

The live demo shows the site owner's own collection. Every new installation starts empty and runs independently.

## Deployment

| Use case | Setup |
| --- | --- |
| Connect accounts from a browser on your computer | [Quick start](#quick-start) |
| Publish a single profile on your server | [Docker Compose or Node.js](docs/self-hosting.md#english-quick-start) |
| Give each user a separate account and profile | [Cloudflare Workers and D1](cloud/README.md#english-quick-start) |

The Cloudflare version also supports device activity from Apple Shortcuts, local imports, a status API and embeds. Registration starts closed. Users can make their profiles private. The default is public.

## Why is some playtime missing?

A service may report achievements even when it has no playtime to share. Steam can also omit games played through a family library. Playlog keeps the records it can verify and leaves unknown durations blank. See [provider coverage](docs/providers.md).

## Contributing

Start with the [project map](docs/architecture.md) and [contribution guide](CONTRIBUTING.md). Please [report security issues privately](SECURITY.md).

Playlog is licensed under [AGPL-3.0-only](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for fonts, icons and other assets.
