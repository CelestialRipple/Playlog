<h1 align="center">
  <img src="public/sprout.svg" alt="" width="56"><br>
  Playlog
</h1>

<p align="center">
  自部署跨平台游影音日志<br>
  <a href="https://plog.hiripple.com/">在线演示</a> ·
  <a href="#部署到-cloudflare">部署到 Cloudflare</a> ·
  <a href="#本机运行">本机运行</a> ·
  <a href="#docker-compose">Docker</a> ·
  <a href="https://linux.do/">LINUX DO 社区</a> ·
  <a href="README.md">English</a>
</p>

Playlog 把你在 Steam、Nintendo Switch、PlayStation、Xbox 和 Epic 玩过的游戏摆上同一个架子。拿起一张卡带、光盘或卡片，就能查看上次游玩的日期、累计时长和解锁的成就。

<a href="https://plog.hiripple.com/#games">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="public/lounge.webp">
    <img src="https://772123.xyz/newblog/playlog-library-d763ae2999a342.webp" width="100%" alt="Switch 弹出卡带，PlayStation 吐出光盘，最后整个游戏库一起落进游戏盒">
  </picture>
</a>

<p align="center">
  <a href="https://plog.hiripple.com/#games">去游戏库试试</a> · 打开「游戏盒」，点一下「摇一摇」。<br>
  <sub>动图使用示例游戏录制。浏览在线演示无需登录。</sub>
</p>

<a href="https://plog.hiripple.com/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/lounge-night.webp">
    <img src="public/lounge.webp" width="42%" align="right" alt="Playlog 首页的海边游戏室">
  </picture>
</a>

## 从日出到日落的游戏室

[首页的 3D 游戏室](https://plog.hiripple.com/)会随时间变化。玩游戏时，电视上是你正在玩的游戏。放下手柄后，电视也能显示你最近用 iPhone 或 Mac 快捷指令分享的 App。

- [翻翻时间线](https://plog.hiripple.com/#timeline)，回看玩过的游戏和豆瓣影视记录。Apple Music 听歌记录单独收进[黑胶唱片架](https://plog.hiripple.com/#music)。
- [看看年度总结](https://plog.hiripple.com/#analysis)，这一年玩了多久，拿到了哪些成就和奖杯。
- [做一张玩家名片或游戏排名图](https://plog.hiripple.com/gamecard)，从游戏库挑好游戏就能导出图片。

<br clear="both">

游戏记录同步可能有延迟。在线状态缓存两分钟，游玩时长和成就可能稍晚更新。你可以在「平台连接」中单独刷新各平台的记录。

## 部署到 Cloudflare

个人站点推荐使用 [Cloudflare Workers 免费套餐](https://developers.cloudflare.com/workers/platform/pricing/)。安装 Node.js 24，准备一个已启用 [workers.dev 子域名](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) 的 Cloudflare 账号，然后运行部署向导。

```sh
git clone https://github.com/CelestialRipple/Playlog.git
cd Playlog
npm run deploy -- --zh
```

1. 向导会自动安装项目依赖和 Wrangler。如果还没登录 Cloudflare，按提示在浏览器完成授权。
2. 选择 Worker 名称，填写子域名和固定的管理员 ID。比如子域名是 `alex.workers.dev`，填 `alex` 即可。核对站点地址后输入 `y` 开始部署。
3. 打开 `.data/cloud/<Worker 名称>/admin-login.txt`，访问第一行的网址，在 24 小时内用第二行的授权码设置密码。注册默认关闭。

请私下备份 `.data/cloud/`。以后更新时再次运行 `npm run deploy`，选择原站点即可。免费额度、备份和管理员账号恢复见[部署指南](cloud/README.md)。

## 本机运行

```sh
npm ci
npm run dev
```

打开 [平台连接](http://127.0.0.1:3000/settings)，选一个平台，按页面提示完成授权。回到 [首页](http://127.0.0.1:3000) 就能看到自己的记录。本机配置页面请勿暴露到公网。

## Docker Compose

如果只想在服务器上展示个人主页，把 `.env.example` 复制为 `.env.local`，填好要连接的平台配置，然后运行以下命令。

```sh
docker compose --env-file .env.local up --build -d
```

打开 [localhost:3000](http://localhost:3000) 查看。HTTPS 和 Node.js 部署方式见[自部署指南](docs/self-hosting.md)。

## 为什么有的游戏没有时长？

游戏库、在线状态和成就往往来自不同接口。例如 PSN 可能只返回一组奖杯，Steam 也可能缺少曾经通过家庭共享玩过的游戏。Playlog 会保留已有记录，缺失的时长留空。[查看各平台的数据范围和补录方法](docs/providers.md)。

## 参与开发

只改界面时，用 Node.js 24 依次运行 `npm ci` 和 `npm run dev:mock`，打开[本地预览](http://127.0.0.1:3100)。点击左下角的「调试」就能切换设备、光照、游戏数量和成就进度，无需绑定平台账号。接入新平台可参考[平台开发指南](docs/adding-a-provider.md#接入游戏平台)。

欢迎提交修复。开始前可以看看[项目结构](docs/architecture.md)和[贡献指南](CONTRIBUTING.md)。涉及授权、隐私或账号隔离的问题，请按[安全说明](SECURITY.md)私下报告。

## 友情链接

[LINUX DO 社区](https://linux.do/)

## 许可证

Playlog 的代码使用 [AGPL-3.0-only](LICENSE)。字体、图标与其他素材见[第三方声明](THIRD_PARTY_NOTICES.md)。
