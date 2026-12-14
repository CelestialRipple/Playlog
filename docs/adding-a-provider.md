# Adding a game provider

[中文](#接入游戏平台)

Start with a small library response that you can reproduce offline. Include a game with zero minutes, one with unknown playtime and a game with achievements. Keep the IDs stable so a second sync updates the same entries.

## 1. Declare the supported features

In [lib/types.ts](../lib/types.ts), add the platform to `capabilities` and its key to `sources`. Here is the entry for a fictional provider that reports presence and includes achievement counts in the library response.

```ts
arcade: {
  name: 'Arcade',
  presence: true,
  history: true,
  achievements: 'catalog',
  localImport: false,
},
```

`capabilities` is shipped to the browser. Keep all authentication and upstream requests in server modules.

| Feature | Implementation |
| --- | --- |
| Live status | Set `presence` to `true` and implement `getPresence`. |
| Library only | Set `presence` to `false`. Follow [Epic](../lib/providers/epic.ts) for `managesHistory` and `historyKey`. |
| Achievement counts with each title | Use `catalog` and populate `game.progress`. |
| Separate achievement API | Use `scan` and supply both `getAchievements` and `getDetails`. Review [background scans](../cloud/progress.ts) for batch sizes, retries and per-user state. |
| No achievement data | Use `none`. Omit progress for titles with unknown data. |

## 2. Register the adapter

Implement the [contract](../lib/providers/contract.ts) in `lib/providers/arcade.ts` and add `arcade` to the [registry](../lib/providers/registry.ts). The following example assumes your API client has functions to verify an account and return normalized status and games.

```ts
import type { Registry } from './contract.ts'
import { tokenAccount } from './contract.ts'
import { InvalidConnection } from '../psn-input.ts'
import { verifyPlayer, readStatus, readGames } from '../arcade.ts'

export const arcade = {
  parse(id, secret) {
    if (!/^\d{1,20}$/.test(id)) throw new InvalidConnection('Invalid player ID')
    return tokenAccount(id, secret)
  },
  async verify(account) {
    await verifyPlayer(account)
    return account
  },
  async getPresence(account) {
    return { presence: await readStatus(account) }
  },
  async getHistory(account) {
    return { history: await readGames(account) }
  },
} satisfies Registry['arcade']
```

Use IDs such as `arcade-123`. Keep missing minutes undefined and preserve an explicit zero. Throw on an incomplete response so the last good library survives. Use `previous` to preserve fields when an upstream returns sparse records. Restrict achievement lookups to the supplied `selected` games.

The single-user reader and the Worker handle normal caches. For an adapter that manages its own cache, a `snapshot` read must never contact the upstream. Forward `force` for manual refresh and use [the shared intervals](../lib/sync-policy.ts). [Switch](../lib/providers/switch.ts) has separate credentials for history and presence.

## 3. Wire up both deployments

- Add environment lookup in [lib/accounts.ts](../lib/accounts.ts), update `.env.example` and check the account bindings in [cloud/runtime.ts](../cloud/runtime.ts). Only send credentials to the intended provider host. Keep secrets out of feeds, public URLs, logs, client errors and fixtures.
- Update [single-user settings](../app/settings/panel.tsx) and the [Cloudflare connection form](../app/account/platforms.ts). Check both languages, icons, [media type](../app/collection/spec.ts) and the room shown while playing.
- Add a device label to [the preview fixtures](../dev/mock/fixtures.ts). Run `npm run dev:mock`, open [the preview](http://127.0.0.1:3100) and try an empty library, a failed sync and a detail view. This tests the UI with fictional records. Use a stubbed client to test the adapter itself.
- Extend [the provider tests](../tests/providers.test.ts). Verify that a cached read works offline, refresh updates one library, invalid IDs are rejected and errors preserve history. Run `npm run check`, `npm run build` and `npm run cloud:build`. Update [provider coverage](providers.md) with any gaps in the data.

## 接入游戏平台

1. 在 [lib/types.ts](../lib/types.ts) 的 `capabilities` 和 `sources` 注册平台。上方的 Arcade 示例支持在线状态，成就进度跟随游戏库返回，因此用 `catalog`。没有成就接口用 `none`。需要独立扫描才用 `scan`，并实现批量进度和单个游戏详情，检查 [Worker 扫描任务](../cloud/progress.ts)的分批、失败重试和账号隔离。
2. 按[接口定义](../lib/providers/contract.ts)编写适配器，在[服务端注册表](../lib/providers/registry.ts)注册。校验输入后向平台验证授权，只把规范化后的游戏和状态传给前端。凭证不能进入日志、错误提示、公开链接或测试数据。只提供历史的平台可参考 [Epic](../lib/providers/epic.ts)，状态和历史需要分别授权时可参考 [Switch](../lib/providers/switch.ts)。
3. 游戏 ID 使用平台前缀和稳定的上游 ID。保留明确的 0 分钟，缺失的时长留空。返回不完整时抛出错误，避免空结果覆盖原有记录。自行管理缓存时，`snapshot` 只读本地数据，`force` 用于手动刷新，缓存周期统一读 [sync-policy.ts](../lib/sync-policy.ts)。
4. 补齐单人版环境变量、[本机设置](../app/settings/panel.tsx)和 [Cloudflare 连接表单](../app/account/platforms.ts)。检查中英文、图标、收藏模型和房间设备。用 `npm run dev:mock` 检查界面，用[虚构响应](../tests/providers.test.ts)验证获取数据、缓存命中、单独刷新和失败恢复。
5. 运行 `npm run check`、`npm run build` 和 `npm run cloud:build`。在[平台说明](providers.md)里写清楚能同步哪些数据、哪些可能缺失。
