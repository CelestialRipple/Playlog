# 部署 Playlog

需要 Node.js 24、npm 和仓库根目录下的 `npm ci`。所有命令都在根目录执行。初次使用时复制 `.env.example` 为 `.env.local`。只填写需要的项目。

## 单人模式

在个人电脑执行 `npm run dev`，打开 http://127.0.0.1:3000/settings 。`npm run build` 后可以用 `npm run local` 在回环地址打开生产模式的本机编辑器。授权覆盖项保存在 `.data/connections.enc`，本地密钥为 `.playlog.key`。两者缺一不可，分开备份。默认不读本机 Steam 缓存。

只展示个人资料时，可以在一份独立目录配置服务器变量后运行 `npm run build` 和 `npm start`。该服务会展示可获取的资料，避免在共享电脑或不受信任的网络暴露端口。不要设置 `PLAYLOG_LOCAL_SETTINGS=1`。本机编辑器信任回环连接，不能通过反向代理开放。

### Docker Compose

```sh
docker compose --env-file .env.local config --quiet
docker compose --env-file .env.local up --build -d
docker compose ps
```

默认访问 http://localhost:3000 。可用 `PLAYLOG_PORT` 更换宿主机端口，并相应调整 `NEXT_PUBLIC_SITE_URL`。令牌仅在运行时传给容器，具备 Docker 管理权限的人可以读取。不要分享 `docker inspect` 或展开后的配置。命名卷 `playlog-data` 挂载到 `/app/.data`，不会自动导入宿主机上的库。升级前备份卷，保留当前镜像和配置，更新源码后再次运行上面的构建命令。`docker compose down` 保留卷。公开访问时请在外层配置 HTTPS 和访问控制。

## Cloudflare 本地模式

1. 安装 Wrangler 4，例如 `npm install --global wrangler@4`。用 `wrangler --version` 检查版本。新环境先执行 `npm run cloud:build` 测试构建。
2. 执行 `npm run cloud:dev`。它会在本机初始化 D1、应用迁移并启动 http://localhost:8787 。首次进入 [管理员入口](http://localhost:8787/account#admin) 时，在 `.data/cloud-local/admin-login.txt` 的第二行取一次性授权码并设置密码。
3. 重新启动会保留本地数据。首次设密前重启会替换旧授权码。本地和远程的密钥与数据相互独立。Wrangler 本地预览不会自动触发全部定时任务。

## 初始化全新远程站点

先确认 Cloudflare 账号已启用 Workers 和 workers.dev 子域名，使用 `wrangler login` 和 `wrangler whoami` 确认目标账号。若有多个账号，请显式选定 `CLOUDFLARE_ACCOUNT_ID`。以下配置仅作示例，请改成自己的站点。

```dotenv
NEXT_PUBLIC_SITE_URL=https://my-playlog.my-subdomain.workers.dev
NEXT_PUBLIC_ADMIN_USERNAME=owner
NEXT_PUBLIC_PROFILE_NAME=My Playlog
NEXT_PUBLIC_TIME_ZONE=Asia/Shanghai
NEXT_PUBLIC_SOURCE_URL=https://example.org/my-playlog-source
PLAYLOG_WORKER=my-playlog
PLAYLOG_DATABASE=my-playlog-db
PLAYLOG_D1_ID=
```

- 站点地址仅填 HTTPS 源。管理 ID 以小写字母开头，长度 3–30，后续允许小写字母、数字、短横线和下划线。**确定后保持不变**。公开显示名可以调整。
- 使用未占用的 Worker 名称。D1 ID 留空将创建新库，也可指定同名且专用的空库。请勿指向现有服务。自定义域名需另外在 Cloudflare 控制台绑定，部署脚本不会修改 DNS。
- `NEXT_PUBLIC_SOURCE_URL` 用于页脚和注册须知。请发布对应版本的源代码后填入真实地址。博客和快捷指令模板可选。云端的个人授权都从网页配置，未使用 Node 版的环境变量。

确认后运行 `npm run cloud:setup -- --remote`。这条命令会创建或检查 D1、应用迁移、部署 Worker 和静态资源、配置 Secrets、生成管理员授权码。操作会使用所选 Cloudflare 账号的资源和配额。部署中断时先核对 Worker、D1、私有目录和已上传密钥的状态，避免用新密钥覆盖已有站点。

私有文件在 `.data/cloud/<Worker名>/`。`target.json` 记录部署目标，`keys.json` 保存生成的三项密钥。将这两份文件和本地配置加密离线备份。`admin-login.txt` 第一行给出管理网址，第二行是一次性授权码，有效期 24 小时。首次设密后妥善删除该文件。不要通过邮件、工单或 Git 分享。

## 管理和升级

- 打开 `/account#admin` 设密，按需配置 SMTP 并绑定邮箱。只用账号密码可不配置邮件。注册默认关闭。启用注册码要求后可选填一个公开 HTTPS 地址，访客点「获取注册码」时跳转。链接留空即隐藏。不要把实际注册码放进公开链接。
- 用独立浏览器检查访客主页和 `/u/<id>`。对外开放注册前阅读 [SECURITY.md](../SECURITY.md)。测试期间优先使用虚构账号。
- 更新前记录当前 Git 提交、Worker 版本和 D1 恢复时间点。可用 `wrangler d1 export <数据库名> --remote --output=backups/site.sql` 导出至已创建的私有目录。加密保存备份，在隔离环境练习恢复。
- 恢复正确的 `.env.local` 和私有目标文件后，执行 `npm ci`、`npm run check`、`npm run cloud:deploy -- --remote`。脚本保留现有 Secrets 并应用未执行的迁移。不要重复执行初始化。修改站点地址需要重新部署。
- 如需管理员恢复码，执行 `npm run cloud:admin -- --remote`。这会替换旧码。运行时使用与线上对应的版本，此命令也会检查并应用迁移。
- 回滚代码前确认旧版兼容当前数据库。回滚 Worker 不会撤销 D1 迁移。若必须还原数据，先停写，再在隔离库验证备份、密钥和对应版本，确认影响后切换。丢失 `SESSION_KEY` 会影响账号和已加密的平台配置。
- 参考 [D1 迁移文档](https://developers.cloudflare.com/d1/reference/migrations/)、[D1 备份恢复](https://developers.cloudflare.com/d1/reference/time-travel/) 和 [Worker Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)。

## English quick start

Run `npm ci` and install Wrangler 4. Use `npm run cloud:dev` for a local D1 instance. Open http://localhost:8787/account#admin and use line two of `.data/cloud-local/admin-login.txt` to set the first password. No email service is needed for password accounts.

For a fresh remote deployment, sign in with `wrangler login`, check `wrangler whoami`, copy `.env.example` to `.env.local` and replace the example values above. Choose a unique Worker and a dedicated empty database. Leave `PLAYLOG_D1_ID` blank to create one. Pick a permanent admin ID. Set your HTTPS origin, time zone and the source link for the deployed version. Bind custom domains separately.

Run `npm run cloud:setup -- --remote` once. Protect `.data/cloud/<worker>/`, especially `keys.json` and `target.json`. Use `admin-login.txt` within 24 hours, then remove it. Open `/account#admin` to configure registration. For upgrades, back up D1 and private files, run `npm ci` and `npm run check`, then `npm run cloud:deploy -- --remote`. Use `npm run cloud:admin -- --remote` to issue a replacement login code from a matching checkout. Never reinitialize an existing instance. A Worker rollback does not roll back D1.
