# 连接平台与数据范围

Cloudflare 版进入 `/account` 的「平台连接」，单人开发版进入 `/settings`。建议每次连接一个平台，确认资料正确、访客可见范围合适后再继续。任何第三方服务都可能延迟、限流或停止提供数据。请先检查对应平台的条款、隐私设置及账号风险。

| 平台 | 单人模式配置 | 范围与限制 |
| --- | --- | --- |
| [Steam](https://steamcommunity.com/dev/apikey) | `STEAM_WEB_API_KEY`、`STEAM_TARGET_STEAMID` | 使用 SteamID64。游戏详情需允许访问。已拥有、近期游玩和成就各有数据来源，家庭共享记录可能只存在于本机缓存。 |
| [Switch / nxapi](https://github.com/samuelthomas2774/nxapi) | `NXAPI_PRESENCE_URL` | 状态地址与历史授权独立。网页按提示另行连接游玩历史。没有统一的平台成就数据。状态地址可能包含令牌。 |
| [PSN / psn-api](https://psn-api.achievements.app/) | `PSN_REFRESH_TOKEN`、可选 `PSN_ACCOUNT_ID` | 网页可用 NPSSO 换取授权，环境变量只填刷新令牌。游玩历史与奖杯档案分开读取。仅有奖杯时不推算时长。 |
| [Xbox / OpenXBL](https://api.xbl.io/docs) | `OPENXBL_API_KEY`、可选 `XBOX_XUID` | 通过第三方服务查询。时长、成就和玩家分数以能取得的字段为准。 |
| [Epic / egdata](https://devs.egdata.app/) | `EPIC_ACCOUNT_ID`、`EGDATA_API_KEY` | 使用账号 ID 和有 profiles:read 权限的项目密钥。公开成就档案只覆盖平台收录的游戏。 |
| [豆瓣电影](https://movie.douban.com/) | `DOUBAN_USER_ID` | 使用可见的个人条目，受隐私、访问限制和封面服务影响。单人模式可用 `TMDB_POSTERS=off` 关闭替代封面。 |
| Apple Music | Cloudflare 版网页导入 | 从「音乐」导出资料库 XML。仅展示有记录的曲目和最近播放时间，导出后新增的资料需重新导入。 |

## 天气与时间

在 Cloudflare 的「平台连接 → 天气与时间」或本机的 `/settings#weather` 点击「使用当前位置」。浏览器仅在点击时定位，并把经纬度四舍五入到 0.1° 后再提交。每个账号只加密保存最后一次选择的区域。搬家或旅行后可点击「更新位置」，清除后恢复站点时区和晴天。

访问主页时，服务端用这个区域向 [Open-Meteo](https://open-meteo.com/en/docs) 查询天气、日出和日落。正常结果缓存 30 分钟。查询失败时最多沿用 3 小时内的结果。主页仅返回天气类别和粗略的光照阶段，沿用主页的可见性。公开的天气和日夜变化仍可能暗示大致地区。天气服务按[免费接口条款](https://open-meteo.com/en/terms)供非商业使用。

## 主页电视预告片

仅在正在游玩且电视可见时尝试播放。Steam 用 AppID 查询商店，PSN、Xbox 和 Switch 会把游戏标题发给 Steam 商店，只采用唯一且同名的结果。查询不附带平台账号、密钥或 Cookie。商店短片地址和无匹配结果缓存一天。

电视先显示封面，再静音循环播放 Steam 返回的 [6 秒短片](https://partner.steamgames.com/doc/store/trailer)。访客浏览器直接从 Steam CDN 加载视频。房间在本地根据画面颜色和明暗调整电视反光，不保存或上传视频帧。暂停房间动画、启用浏览器省流量模式、商店没有合适的视频或浏览器拦截播放时保留封面。

## 本地导入

在 Cloudflare 版的个人连接页面，按提示选择 Steam 缓存、Epic 启动器文件或音乐 XML。浏览器解析选中的文件后，先核对预览与当前账户再提交。服务端会收到确认的条目。缺少许可来源的 Steam 条目不能据此认定为家庭共享。不要把原始文件粘贴到工单。单人本机模式如需额外读取 macOS Steam 缓存，可在 `.env.local` 选择 `PLAYLOG_STEAM_LOCAL=on`。

## 更新与统计

在线状态缓存 2 分钟，游戏历史缓存 6 小时，豆瓣缓存 12 小时。到期后会在访问或调度时更新，平台本身也可能有延迟。需要立即更新某个游戏库时，在平台连接页单独刷新。成就详情按需缓存 30 分钟，批量成就补全可能需要多轮。未返回的数据可能是不可见、未同步或提供方不支持。年度总结只能按已有的日期或日记录归属，累计时长不能直接作为某一年的时长。

Cloudflare 版对具有权限的公开账号提供 `GET /api/u/<id>/status`、`/status/games`、`/status/other` 三种状态查询，后两项沿用同一账号前缀。嵌入地址为 `/embed/<id>`。普通账号的权限默认关闭。设备上报见[快捷指令说明](../experiments/apple-presence/README.md)。
