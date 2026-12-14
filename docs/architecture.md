# 从哪里改起

## 页面

| 你要改的功能 | 入口 |
| --- | --- |
| 首页、菜单和页面切换 | `app/dashboard.tsx`、`app/navigation.tsx` |
| 3D 房间、设备和光照 | `app/room/` |
| 卡带、光盘、胶片、唱片及共享画布 | `app/collection/` |
| 封面、时长、成就和详情弹窗 | `app/media/`，对外导出集中在 `app/ui.tsx` |
| 登录、平台连接、管理员设置 | `app/account/`，由 `app/portal.tsx` 按需加载 |
| 游戏名片与排行导出 | `app/gamecard/` |
| 年度统计 | `lib/analysis.ts`、`app/analysis.tsx` |

## 一次游戏库请求

单人模式由 `app/api/activity/route.ts` 处理请求。`lib/accounts.ts` 合并服务器配置和本机的加密覆盖项，`lib/activity.ts` 读取各平台的缓存或查询上游。

Cloudflare 请求从 `cloud/worker.ts` 进入。`cloud/runtime.ts` 把授权和缓存限制在当前用户范围内。`cloud/catalog.ts` 读取已保存的记录，`cloud/catalog-sync.ts` 判断何时更新、如何分页，并写回新数据。成就补全单独由 `cloud/progress.ts` 调度。

## 一次账号请求

`cloud/members.ts` 处理 `/api/account`。检查请求时先看 `cloud/account/` 里对应的模块。

| 模块 | 处理内容 |
| --- | --- |
| `session.ts` | 会话 Cookie、登录票据和当前用户 |
| `auth.ts` | 首次授权、注册、密码与邮箱验证 |
| `policy.ts` | 注册策略、注册码校验和可向访客公开的字段 |
| `details.ts` | 访客、本人和管理员各自能读到的资料 |
| `admin.ts` | 站点配置、权限申请和审批 |

例如要增加一个注册选项，先确认它是否需要发给访客。服务端的 `Settings` 含 SMTP 密码和注册码摘要，访客响应只从 `publicPolicy` 选取字段。对应的测试在 `tests/account-policy.test.ts` 和 `tests/members.test.ts`。

## 两种构建

Next.js 直接构建单人版。Cloudflare 版由 `cloud/build.mjs` 把指定文件复制到临时目录，生成中英文静态页，再由 `cloud/bundle.ts` 打包 Worker。新增顶层目录后，检查构建文件清单和 `.dockerignore`，分别构建一次，避免本机存在的文件在容器或 Worker 中缺失。
