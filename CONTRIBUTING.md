# 参与 Playlog

## 复现问题

写清楚部署方式、版本和最短复现步骤。如果游戏时长或奖杯数不对，说明平台、预期数值和实际数值。可以把游戏名换掉，保留能触发问题的字段，比如空时长、重复的奖杯组或跨年的时间戳。

请不要上传完整的平台响应、浏览器网络日志、游戏库导出文件或授权页面截图。安全问题请[私下报告](SECURITY.md)。

## 本地开发

使用 Node.js 24，先运行 `npm ci`。只改页面可以用 `npm run dev`。注册、登录和多人主页要用 `npm run cloud:dev`，Wrangler 随项目依赖安装。[本地管理员登录方法](cloud/README.md#本地运行) · [代码目录](docs/architecture.md)

### 用虚构数据复现界面问题

运行 `npm run dev:mock`，打开 [127.0.0.1:3100](http://127.0.0.1:3100)。在左下角点「调试」，例如选 Switch、同步失败、夜晚、1000 款、部分完成，检查断线时游戏库还能否浏览。数量设为 0 可以检查空页面。按 Esc 收起面板，点「重置」恢复默认值。

`dev/mock/` 是单独的本机开发应用。封面在启动时生成，预览选项保存在本机会话 Cookie 里。这里没有账号管理和真实授权接口。修改平台同步时请看[接入游戏平台](docs/adding-a-provider.md#接入游戏平台)，并用虚构的上游响应测试。

## 提交修改

请让一个 PR 解决一个问题。描述如何复现、改了什么、怎样确认修复有效。界面变更最好附上手机和桌面的截图，检查中英文文案。涉及数据源时，用虚构记录写一个能重现问题的测试。

```sh
npm run check
npm run build
npm run cloud:build
```

`npm run check` 会检查代码风格、类型和测试。两条构建命令都只在本地生成文件。提交前用 `git diff --cached` 看一遍改动，再用 `npm run audit:files` 检查暂存区。

- 改数据库时，追加编号迁移，分别测试空库和升级。
- 改依赖时，同时更新锁文件和 `npm run notices` 生成的声明。
- 添加模型、图标或字体时，注明作者、出处和使用许可。提交的项目代码需能按 AGPL-3.0-only 发布。

## Contributing in English

Use Node.js 24 and run `npm ci`. Start the UI with `npm run dev`, or use `npm run cloud:dev` for account changes. Wrangler is included. See the [Cloudflare guide](cloud/README.md#english-quick-start).

For a UI reproduction, run `npm run dev:mock` and open [127.0.0.1:3100](http://127.0.0.1:3100). Choose **Preview** in the lower left. Try Switch, Sync error, Night, 1000 games and Partial progress. Check that the library remains usable during the outage. Set the count to 0 to check the empty state. Press Esc to close the panel or choose **Reset** to restore the defaults.

The separate app in `dev/mock/` generates local covers and stores preview choices in a session cookie. It has no account management routes. For changes to platform sync, see [Adding a game provider](docs/adding-a-provider.md).

Keep each pull request focused. Include reproduction steps, a regression test with fictional records and the checks you ran. For UI changes, check mobile and desktop in both languages. Never attach real exports or credentials. [Report security issues privately](SECURITY.md).

Run the three checks above and review the staged changes with `npm run audit:files`. Include license information for new assets. Project code is contributed under AGPL-3.0-only.
