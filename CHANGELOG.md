# Changelog

## Unreleased

- Added `npm run dev:mock` for local UI development with fictional libraries and six device scenes.
- Steam, Switch, PSN, Xbox and Epic now use the same provider interface in both deployments.
- Single-user installations now use the same refresh intervals as Cloudflare. Game history is eligible for refresh after six hours and Douban after twelve hours. You can refresh a connected game library from Settings.

- [plog.hiripple.com](https://plog.hiripple.com/) is the live demo. Fresh installations open with an empty library. The local sample catalog and its artwork endpoint have been removed.
- The homepage now loads account settings only when you visit the account page. The accounts, media views and catalog sync code live in separate modules.
- Added setup guides for Docker, standalone Node.js and Cloudflare.
