# 在自己的电脑或服务器上运行

单人版的首页和接口对所有能访问服务的人可见。想让用户分别登录、管理各自的平台，见 [Cloudflare 部署指南](../cloud/README.md)。

## 本机运行

安装 Node.js 24，进入仓库根目录。

```sh
npm ci
npm run dev
```

打开 [平台连接](http://127.0.0.1:3000/settings)。连接一个平台后，回到 [首页](http://127.0.0.1:3000/) 看看记录是否正确。如果要在本机体验生产构建，先停掉开发服务器，再执行 `npm run build` 和 `npm run local`。

本机编辑器把授权保存在 `.data/connections.enc`，密钥在 `.playlog.key`。备份时分别保管这两份文件。网页手动设置优先于环境变量。本机编辑器信任回环连接，请勿把这两个启动命令提供的服务转发到公网。

## Docker Compose

需要 Docker 和 Compose v2。从新检出的项目目录开始，已有本地配置时跳过复制步骤。

```sh
cp .env.example .env.local
```

编辑 `.env.local`，填入[要连接的平台](providers.md)所需的字段。只填写你愿意展示的数据源。以 `NEXT_PUBLIC_` 开头的配置会进入客户端，不能存放授权信息。

```sh
docker compose --env-file .env.local up --build -d
docker compose ps
```

状态为 `healthy` 后，访问 http://localhost:3000 。容器默认只绑定宿主机回环地址。可用 `PLAYLOG_PORT` 更换端口。如果对外提供服务，请配置 HTTPS 反向代理，把 `NEXT_PUBLIC_SITE_URL` 改为访问者使用的完整站点地址，再次构建。

容器的 `/settings` 返回 404 属于正常行为。容器只用运行时提供的凭证，宿主机的 `.data` 和密钥不会拷贝进镜像。缓存保存在 `playlog-data` 命名卷里。有 Docker 管理权限的人可以读取运行时配置，请勿分享展开后的配置或容器检查结果。

### 更新和停止

升级前备份命名卷和配置，记下当前 Git 提交。更新代码后重新执行上面的 `up` 命令。使用 `docker compose --env-file .env.local down` 停止服务并保留卷。

## Node.js 服务

在独立目录配置 `.env.local`，保持本机编辑器关闭。使用 Node.js 24 执行以下命令。

```sh
npm ci
npm run build
npm start -- --hostname 127.0.0.1
```

修改公开字段后需要重新构建。更新平台凭证后重启服务。若提供修改版的网络服务，请用 `NEXT_PUBLIC_SOURCE_URL` 在页脚提供对应版本完整源码的链接。

## English quick start

The single-user server displays one profile. Anyone with access to the service can see it. For password accounts and browser-based administration, use [Cloudflare](../cloud/README.md#english-quick-start).

Copy `.env.example` to `.env.local` and set the server variables for each provider. Keep credentials out of `NEXT_PUBLIC_*`. Run `docker compose --env-file .env.local up --build -d`, then open http://localhost:3000 after the health check passes. The editor at `/settings` is disabled in the container.

For a Node.js 24 server, run `npm ci`, `npm run build` and `npm start -- --hostname 127.0.0.1`. To publish the service, configure HTTPS, set the public origin and rebuild. Keep the development server and local editor on loopback. Back up the configuration and data volume before upgrading.
