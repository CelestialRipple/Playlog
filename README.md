# Playlog

**自部署跨平台游影音日志** · [English](README.en.md) · [部署指南](cloud/README.md) · [平台与数据范围](docs/providers.md)

把游戏、影片和听过的歌放在同一个主页。3D 房间随当前活动和时间变化。滚动浏览卡带、光盘、胶片和黑胶，点开看详情。还可以查看成就和年度总结，制作玩家名片与游戏排行图。

![Playlog 的 3D 房间预览](public/lounge.webp)

## 先体验

使用 Node.js 24 和 npm，在仓库根目录运行以下命令。

```sh
npm ci
npm run demo
```

浏览器打开 [本机演示](http://127.0.0.1:3000)。演示用 25 款游戏、6 部影视和 6 首歌展示主要视图，封面在本地生成。无需账号、API Key 或数据库。按 Ctrl+C 退出。

## 选择运行方式

| 场景 | 命令 | 配置和数据 |
| --- | --- | --- |
| 个人电脑 | `npm run dev` | 在 [本机设置](http://127.0.0.1:3000/settings) 连接平台，配置保存在本机 |
| 独立 Node 服务 | `npm run build` 后 `npm start` | 单人展示，关闭网页授权管理，平台凭证由服务器提供 |
| Docker Compose | `docker compose --env-file .env.local up --build -d` | 单人展示，默认只监听宿主机 127.0.0.1 |
| Cloudflare 本地开发 | `npm run cloud:dev` | Wrangler 4、本地 D1、账号管理和网页授权 |
| Cloudflare 新站 | [初始化与升级](cloud/README.md) | Workers、D1、Durable Objects 与静态资源 |

生产模式从自己的空库开始。使用示例配置前执行 `cp .env.example .env.local`，已有配置请直接编辑。以 `NEXT_PUBLIC_` 开头的值会进入网页。站点域名、管理员 ID、显示名称、时区、博客、快捷指令模板和源代码链接均可替换。请勿用公网站点反向代理 `npm run dev` 或 `npm run local`。

**预览版**。第三方接口可能变更或限流。新站默认关闭注册，启用后新用户主页默认公开。对外运营前先核对[隐私边界与未完成功能](SECURITY.md)。本仓库面向全新安装，不要用它直接覆盖旧实例的数据库、部署密钥或登录数据。

## 导航

- [游戏库](http://127.0.0.1:3000/#games) 汇总 Steam、Switch、PSN、Xbox 和 Epic。筛选、排序和切换收藏与详细模式，查看平台提供的时长及成就。
- [影视](http://127.0.0.1:3000/#movies) 和 [音乐](http://127.0.0.1:3000/#music) 分开展示。时间线仅含游戏和影视。
- [分析](http://127.0.0.1:3000/#analysis) 按已有记录生成概览和年度总结。未知时长保留为空。
- [名片](http://127.0.0.1:3000/gamecard) 可从当前游戏库选取封面，在浏览器编辑并导出名片或 Tier List。
- Cloudflare 版通过 `/account` 设置账号、平台和主页，通过 `/u/<id>` 分享。管理员可配置注册方式、注册码及获取链接、SMTP、分析脚本与权限。
- [快捷指令](experiments/apple-presence/README.md) 可报告最新的 iPhone 或 Mac 应用状态。

## 参与开发

`npm run check` 依次运行 ESLint、类型检查和自动化测试。`npm run cloud:build` 在 `out/cloud` 生成空库部署包，不会发布。提交前请看[贡献指南](CONTRIBUTING.md)、[系统结构](docs/architecture.md)和[变更记录](CHANGELOG.md)。

Playlog 代码采用 [GNU AGPL v3.0 only](LICENSE)。第三方组件、字体、图标、商标和外部内容的授权范围见[署名与素材清单](THIRD_PARTY_NOTICES.md)。如对外提供修改版，请设置 `NEXT_PUBLIC_SOURCE_URL`，指向对应版本的完整源代码。
