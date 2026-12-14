<h1 align="center">
  <img src="public/sprout.svg" alt="" width="56"><br>
  Playlog
</h1>

<p align="center">
  自部署跨平台游影音日志<br>
  <a href="https://plog.hiripple.com/">在线演示</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="cloud/README.md">Cloudflare 部署</a> ·
  <a href="README.en.md">English</a>
</p>

<a href="https://plog.hiripple.com/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/lounge-night.webp">
    <img src="public/lounge.webp" width="100%" alt="Playlog 首页的海边游戏室">
  </picture>
</a>

Playlog 把你在 Steam、Switch、PlayStation、Xbox 和 Epic 上玩过的游戏放进同一个书架。点开卡带或光盘，可以看上次游玩的日期、累计时长和解锁的成就。

首页是一间随时间变化的 3D 游戏室。你在玩哪款游戏，电视上就会出现它的封面。往下翻，还能看到最近在豆瓣标记的电影和 Apple Music 里听过的歌。

[逛逛游戏库](https://plog.hiripple.com/#games) · [翻时间线](https://plog.hiripple.com/#timeline) · [看年度总结](https://plog.hiripple.com/#analysis) · [做一张玩家名片](https://plog.hiripple.com/gamecard)

## 快速开始

想在自己的电脑上试用，装好 Node.js 24，在项目目录运行以下命令。

```sh
npm ci
npm run dev
```

打开 [平台连接](http://127.0.0.1:3000/settings)，选一个平台，按页面提示完成授权。回到 [首页](http://127.0.0.1:3000) 就能看到自己的记录。

[在线演示](https://plog.hiripple.com/) 展示的是站长的日常记录。自己部署时从空库开始，不会连接到演示站的账号。

## 部署

| 你想做什么 | 推荐方式 |
| --- | --- |
| 在电脑上使用，从网页连接平台 | [本机运行](#快速开始) |
| 在自己的服务器上展示一个人的记录 | [Docker Compose 或 Node.js](docs/self-hosting.md) |
| 从浏览器管理账号、邀请朋友注册，各自拥有一个主页 | [Cloudflare Workers + D1](cloud/README.md) |

Cloudflare 版还支持[用快捷指令上报当前应用](experiments/apple-presence/README.md)、导入本机记录、提供状态 API 和网页嵌入。新站默认关闭注册。新用户的主页默认公开，可以在个人设置里关闭。

## 为什么有的游戏没有时长？

游戏库、在线状态和成就往往来自不同接口。例如 PSN 可能只返回一组奖杯，Steam 也可能缺少曾经通过家庭共享玩过的游戏。Playlog 会保留已有记录，缺失的时长留空。[查看各平台的数据范围和补录方法](docs/providers.md)。

## 参与开发

欢迎提交修复。开始前可以看看[项目结构](docs/architecture.md)和[贡献指南](CONTRIBUTING.md)。涉及授权、隐私或账号隔离的问题，请按[安全说明](SECURITY.md)私下报告。

Playlog 的代码使用 [AGPL-3.0-only](LICENSE)。字体、图标与其他素材见[第三方声明](THIRD_PARTY_NOTICES.md)。
