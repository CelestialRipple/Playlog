# Contributing / 贡献指南

Use Node.js 24 and `npm ci`. Start with `npm run demo`. Use `npm run cloud:dev` for account flows with a disposable local database. Read [the architecture guide](docs/architecture.md) and [security notes](SECURITY.md).

1. Keep a change focused. Describe the problem, behavior and test steps. For UI changes check both languages, desktop, mobile and reduced motion.
2. Use fictional providers and fixture IDs. Do not commit personal exports, invitation lists, app reports, account IDs, screenshots of real profiles, generated assets from a live catalog, or private keys.
3. Include tests for new data paths and failure cases. Keep existing migrations immutable. Add a numbered migration for schema changes.
4. Run `npm run check`, `npm run build` and `npm run cloud:build`. Run `npm run notices` after changing dependencies. Stage your changes and run `npm run audit:files`, then manually review `git diff --cached`.
5. Include the origin, author, license and redistribution conditions for artwork, fonts, models and icons. Contributions to project code must be available under AGPL-3.0-only.

请用虚构数据复现问题，避免提交真实资料或生成的个人素材。修改跨端功能时分别核对 Next.js 与 Cloudflare。提交前检查暂存区和第三方素材授权。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。
