# 在 Cloudflare 部署 Playlog

每位用户有独立的登录账号和主页。Worker 处理请求，D1 保存账号、授权和记录，Durable Object 暂存当前应用状态。只想展示一个人的游戏库，也可以选 [Docker 或 Node.js](../docs/self-hosting.md)。

[English](#english-quick-start)

## 交互式部署

安装 Node.js 24，在 [Cloudflare 控制台](https://dash.cloudflare.com/) 的 Workers 和 Pages 中确认已启用 [workers.dev 子域名](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)。在仓库根目录运行以下命令。

```sh
npm run deploy -- --zh
```

1. 首次运行会用 `npm ci` 安装依赖。向导通过 Wrangler 检查登录状态，需要授权时会询问是否打开浏览器。多个账号时按编号选择。
2. 输入 Worker 名称、子域名和管理员 ID。举例来说，Worker 叫 `playlog`，子域名填 `alex`，站点就是 `https://playlog.alex.workers.dev`。也可以直接输入已经绑定的 HTTPS 网址。向导不会修改 DNS。
3. 核对账号、网址、D1 数据库和管理员 ID。输入 `y` 开始，直接回车取消。首次部署会先构建并检查文件，再创建空库、应用迁移、发布 Worker 并配置密钥。
4. 打开 `.data/cloud/<Worker 名称>/admin-login.txt`，核对第一行的网址，使用第二行的授权码在 24 小时内设置密码。设密后删除该文件。将同目录的 `keys.json` 和 `target.json` 加密备份，别提交到 Git。

`npm run deploy` 默认跟随终端语言，`-- --en` 和 `-- --zh` 可指定语言。无需预先创建 `.env.local`。默认时区取自部署电脑，可在该文件中用 `NEXT_PUBLIC_TIME_ZONE` 指定。其他公开设置见下文。脚本不会改写你的配置文件。

个人站点可以从免费套餐开始。[Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) 每天含 10 万次请求，每次调用的 CPU 时间上限为 10 毫秒。大批量同步可能触及上限。[D1](https://developers.cloudflare.com/d1/platform/pricing/) 和 [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) 另有用量限制。

## 本地运行

1. 运行 `npm ci` 安装依赖（包含 Wrangler）。`npm run cloud:build` 可以单独检查静态资源、Worker 和迁移文件。
2. 执行 `npm run cloud:dev`。它会在本机初始化 D1、应用迁移并启动 http://localhost:8787 。首次进入 [管理员入口](http://localhost:8787/account#admin) 时，在 `.data/cloud-local/admin-login.txt` 的第二行取一次性授权码并设置密码。
3. 重新启动会保留本地数据。首次设密前重启会替换旧授权码。本地和远程的密钥与数据相互独立。Wrangler 本地预览不会自动触发全部定时任务。

## 手动部署（可选）

需要复用专用空库或自行管理环境变量时，运行 `npm ci`，然后在 `.env.local` 中配置。已有站点请直接看[备份与升级](#备份与升级)。

先确认 Cloudflare 账号已启用 Workers 和 workers.dev 子域名，使用 `npx wrangler login` 和 `npx wrangler whoami` 确认目标账号。若有多个账号，请显式选定 `CLOUDFLARE_ACCOUNT_ID`。以下配置仅作示例，请改成自己的站点。

```dotenv
NEXT_PUBLIC_SITE_URL=https://my-playlog.my-subdomain.workers.dev
NEXT_PUBLIC_ADMIN_USERNAME=owner
NEXT_PUBLIC_PROFILE_NAME="My Playlog"
NEXT_PUBLIC_TIME_ZONE=Asia/Shanghai
NEXT_PUBLIC_SOURCE_URL=https://example.org/my-playlog-source
PLAYLOG_WORKER=my-playlog
PLAYLOG_DATABASE=my-playlog-db
PLAYLOG_D1_ID=
```

- 站点地址仅填 HTTPS 源。管理 ID 以小写字母开头，长度 3–30，后续允许小写字母、数字、短横线和下划线。**确定后保持不变**。公开显示名可以调整。
- 使用未占用的 Worker 名称。D1 ID 留空将创建新库，也可指定同名且专用的空库。请勿指向现有服务。自定义域名需另外在 Cloudflare 控制台绑定，部署脚本不会修改 DNS。
- `NEXT_PUBLIC_SOURCE_URL` 用于页脚和注册须知。请发布对应版本的源代码后填入真实地址。博客和快捷指令模板可选。云端的个人授权都从网页配置，未使用 Node 版的环境变量。

确认后运行 `npm run cloud:setup -- --remote`。脚本会创建或检查 D1，应用迁移，部署 Worker、静态资源和定时任务，最后写入 Secrets 并生成管理员授权码。操作会使用所选 Cloudflare 账号的资源和配额。部署中断时先核对 Worker、D1、私有目录和已上传密钥的状态，避免用新密钥覆盖已有站点。

私有文件在 `.data/cloud/<Worker名>/`。`target.json` 记录部署目标，`keys.json` 保存生成的三项密钥。将这两份文件和本地配置加密离线备份。`admin-login.txt` 第一行给出管理网址，第二行是一次性授权码，有效期 24 小时。首次设密后妥善删除该文件。不要通过邮件、工单或 Git 分享。

## 首次登录

- 打开 `/account#admin` 设密，按需配置 SMTP 并绑定邮箱。只用账号密码可不配置邮件。注册默认关闭。启用注册码要求后可选填一个公开 HTTPS 地址，访客点「获取注册码」时跳转。链接留空即隐藏。不要把实际注册码放进公开链接。
- 用独立浏览器检查访客主页和 `/u/<id>`。对外开放注册前阅读 [SECURITY.md](../SECURITY.md)。测试期间优先使用虚构账号。

## 备份与升级

- 更新前记录当前 Git 提交、Worker 版本和 D1 恢复时间点。可用 `npx wrangler d1 export <数据库名> --remote --output=backups/site.sql` 导出至已创建的私有目录。加密保存备份，在隔离环境练习恢复。
- 更新代码后运行 `npm ci`、`npm run check`，再用 `npm run deploy` 选择已有站点。手动部署可沿用原配置执行 `npm run cloud:deploy -- --remote`，有账号绑定时指定同一 `CLOUDFLARE_ACCOUNT_ID`。脚本保留现有 Secrets 并应用未执行的迁移。不要重复执行初始化。修改站点地址需要重新部署。
- 如需管理员恢复码，执行 `npm run deploy -- --admin` 并选中原站点。手动部署可用 `npm run cloud:admin -- --remote`。这会替换旧码。运行时使用与线上对应的版本，此命令也会检查并应用迁移。
- 回滚代码前确认旧版兼容当前数据库。回滚 Worker 不会撤销 D1 迁移。若必须还原数据，先停写，再在隔离库验证备份、密钥和对应版本，确认影响后切换。丢失 `SESSION_KEY` 会影响账号和已加密的平台配置。
- 参考 [D1 迁移文档](https://developers.cloudflare.com/d1/reference/migrations/)、[D1 备份恢复](https://developers.cloudflare.com/d1/reference/time-travel/) 和 [Worker Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)。

## 游戏盒缩略图（可选）

游戏盒会按当前玩家的游戏库加载图片。站长的公开游戏库很大时，可以把常用封面预先压成小图，减少访客首次打开时的请求。先确认站点地址和对应的 D1 数据库名，替换示例值后执行。

```sh
NEXT_PUBLIC_SITE_URL=https://playlog.example.org npm run pile:art -- --cloud
npx wrangler d1 execute playlog-db --remote --file=.data/pile-art/covers.sql
```

第一步只读取公开目录和封面，第二步更新站长的 `pile-v1` 缓存。可在第一步末尾加 `--search-steam`，把缺图且没有同名封面的公开游戏名发给 Steam 商店检索。只有唯一同名结果会被采用。新游戏会单独加载，移除游戏后包含该游戏的整组缩略图会失效。需要更新缓存时重新运行这两步。

## English quick start

Install Node.js 24 and set up a [workers.dev subdomain](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/). Start the wizard from the project root.

```sh
npm run deploy -- --en
```

The wizard installs the project dependencies, including Wrangler, and offers to open the Cloudflare sign-in page. Pick an account, choose a Worker name and enter the subdomain shown in [Workers & Pages](https://dash.cloudflare.com/). For `playlog.alex.workers.dev`, use `playlog` and `alex`. You can also enter a custom HTTPS URL you’ve already bound to your Worker. The wizard leaves DNS alone.

Pick a permanent admin ID. Review the account, URL and database, then type `y` to deploy. Enter cancels at this step. The wizard builds the site, provisions D1, runs migrations, deploys the Worker and stores generated secrets.

Open `.data/cloud/<worker>/admin-login.txt` and verify the URL on line one. Use the code on line two within 24 hours, then delete this file. Keep encrypted backups of `keys.json` and `target.json`. Losing the session key can leave encrypted account connections unreadable. Registration starts closed. Email is optional for password accounts.

[Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) includes 100,000 requests a day and 10 ms of CPU time per invocation. Large syncs can hit this limit. Check the separate quotas for [D1](https://developers.cloudflare.com/d1/platform/pricing/) and [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/).

### Configuration and maintenance

- **Public settings.** The wizard uses your computer’s time zone for a new site. You can set `NEXT_PUBLIC_TIME_ZONE`, `NEXT_PUBLIC_PROFILE_NAME` and a link to the source of the deployed version (`NEXT_PUBLIC_SOURCE_URL`) in `.env.local`. Keep credentials out of all `NEXT_PUBLIC_*` settings.
- **Updates.** Back up D1 and your private files, update the checkout, then run `npm ci`, `npm run check` and `npm run deploy`. Select the existing site. The wizard reuses the database, owner and secrets. Rolling back the Worker won’t undo database migrations. If setup stops midway, check the Worker, D1 and local files before retrying.
- **Account recovery.** Run `npm run deploy -- --admin` from the matching checkout. This checks migrations and replaces the previous code.
- **Local preview.** Run `npm ci` and `npm run cloud:dev`. Use line two of `.data/cloud-local/admin-login.txt` at the [local admin page](http://localhost:8787/account#admin). The local database and keys are separate.
- **Manual deployment.** For an existing dedicated empty database, use the environment settings in the example above. Run `npm ci`, `npx wrangler login` and `npx wrangler whoami`. Set `CLOUDFLARE_ACCOUNT_ID` if you have multiple accounts. Run `npm run cloud:setup -- --remote` once. For subsequent deployments, use the same settings with `npm run cloud:deploy -- --remote`.

### Optional Game Box thumbnails

The box loads covers on demand for each profile. To speed up the first visit to a large public admin library, substitute your site URL and matching D1 database name below.

```sh
NEXT_PUBLIC_SITE_URL=https://playlog.example.org npm run pile:art -- --cloud
npx wrangler d1 execute playlog-db --remote --file=.data/pile-art/covers.sql
```

The first command reads the public catalog and artwork. Append `--search-steam` to send public titles still missing artwork to Steam Store search. Only a single exact title match qualifies. The second command updates the admin’s `pile-v1` cache. New games load individually. Removing a game invalidates the strip containing its cover. Repeat both steps to refresh the cache.
