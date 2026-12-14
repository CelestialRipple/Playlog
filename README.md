<h1 align="center">
  <img src="public/sprout.svg" alt="" width="56"><br>
  Playlog
</h1>

<p align="center">
  A self-hosted journal for games, movies and music<br>
  <a href="https://plog.hiripple.com/">Live demo</a> ·
  <a href="#deploy-to-cloudflare">Deploy to Cloudflare</a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="#docker-compose">Docker</a> ·
  <a href="https://linux.do/">LINUX DO Community</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

Playlog turns your Steam, Nintendo Switch, PlayStation, Xbox and Epic Games libraries into a shelf of cartridges, discs and cards. Pick one up to see when you last played, how long you spent and which achievements you unlocked.

<a href="https://plog.hiripple.com/#games">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="public/lounge.webp">
    <img src="https://772123.xyz/newblog/playlog-library-d763ae2999a342.webp" width="100%" alt="Switch cartridges and PlayStation discs fly onto the shelf, then tumble into the Game box with the rest of the library">
  </picture>
</a>

<p align="center">
  <a href="https://plog.hiripple.com/#games">Try it in the live library</a> · Choose <b>Game box</b>, then <b>Shake</b>.<br>
  <sub>Recorded with sample games. You can explore the demo without signing in.</sub>
</p>

<a href="https://plog.hiripple.com/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/lounge-night.webp">
    <img src="public/lounge.webp" width="42%" align="right" alt="Playlog’s seaside gaming room">
  </picture>
</a>

## Your room, from sunrise to sunset

The TV in [your 3D room](https://plog.hiripple.com/) shows what you’re playing. When you put the controller down, it can show the last app you shared from your iPhone or Mac via Apple Shortcuts.

- [Scroll through your timeline](https://plog.hiripple.com/#timeline) of games and movies from Douban. Browse your Apple Music history [on vinyl](https://plog.hiripple.com/#music).
- [Look back at your year](https://plog.hiripple.com/#analysis) in playtime, achievements and trophies.
- [Make a player card or tier list](https://plog.hiripple.com/gamecard) from your library and export it as an image.

<br clear="both">

Game data can take a while to sync. Playlog caches online status for two minutes. Playtime and achievements may take longer to catch up. You can refresh each platform separately in your account settings.

## Deploy to Cloudflare

We recommend [Cloudflare Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) for a personal site. You’ll need Node.js 24 and a Cloudflare account with a [workers.dev subdomain](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/). Run the deployment wizard.

```sh
git clone https://github.com/CelestialRipple/Playlog.git
cd Playlog
npm run deploy
```

1. The wizard installs dependencies, including Wrangler. Sign in through your browser if prompted.
2. Choose a Worker name, enter your subdomain and pick a permanent admin ID. For `alex.workers.dev`, enter `alex`. Check the address and type `y` to deploy.
3. Open `.data/cloud/<worker>/admin-login.txt`. Visit the URL on the first line and use the code on the second line within 24 hours to set your password. Registration starts closed.

Keep `.data/cloud/` private and backed up. Run `npm run deploy` again to update an existing site. Check the [deployment guide](cloud/README.md#english-quick-start) for free plan limits, backups and account recovery.

## Run locally

```sh
npm ci
npm run dev
```

Open [Settings](http://127.0.0.1:3000/settings), connect a platform and visit [your shelf](http://127.0.0.1:3000). Keep the local editor on your computer.

## Docker Compose

To serve a single public profile, copy `.env.example` to `.env.local` and fill in your provider settings. Start the server from the project directory.

```sh
docker compose --env-file .env.local up --build -d
```

Open [localhost:3000](http://localhost:3000). See [self-hosting](docs/self-hosting.md#english-quick-start) for HTTPS and Node.js setup.

## Why is some playtime missing?

A service may report achievements even when it has no playtime to share. Steam can also omit games played through a family library. Playlog keeps the records it can verify and leaves unknown durations blank. See [provider coverage](docs/providers.md).

## Contributing

To work on the UI without a platform account, run `npm ci` and `npm run dev:mock` with Node.js 24. Open [the local preview](http://127.0.0.1:3100) and choose **Preview** to change the device, lighting, game count or achievement progress. To connect a new platform, see [Adding a game provider](docs/adding-a-provider.md).

Start with the [project map](docs/architecture.md) and [contribution guide](CONTRIBUTING.md). Please [report security issues privately](SECURITY.md).

## Community links

[LINUX DO Community](https://linux.do/) (Chinese)

## License

Playlog is licensed under [AGPL-3.0-only](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for fonts, icons and other assets.
