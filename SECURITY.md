# 安全问题与隐私

## 报告漏洞

如果未登录的访客能看到私人记录、某个账号能读到另一个人的授权信息，或你发现其他安全问题，请勿在公开 Issue 中披露细节。

仓库开启私密报告时，请使用 **Security → Report a vulnerability**。否则请私下联系受影响站点的维护者。找不到联系方式时，可以先在 Issue 中询问联系渠道。报告请包含版本、部署方式、影响范围和使用测试账号复现的步骤。

## 部署前

- `npm run dev` 和 `npm run local` 的编辑器信任本机连接，不要通过反向代理或隧道公开。单人展示服务的记录对能访问该服务的人可见。
- Cloudflare 新站默认关闭注册。新用户主页默认公开，包括活动、时间和可见的历史记录。普通用户的 API 和嵌入权限需要单独批准。关闭主页无法撤回已经导出的内容。
- `NEXT_PUBLIC_*` 会出现在网页中。获取注册码的链接同样公开。不要在其中包含真实注册码、授权令牌或邮箱密码。
- 启用统计脚本、第三方封面或设备上报前，先确认浏览器会向哪些服务发出请求。快捷指令可能公开最近打开的应用名称。
- D1 保存业务记录，平台凭证和站点设置使用 `SESSION_KEY` 加密。控制部署环境的人仍有能力读取数据。请限制部署权限，分开保管数据库备份和密钥。
- 多人站点目前没有完整的账号销户、批量导出和保留期限管理。开放注册前，先确定由谁受理用户的数据请求。

## 平台授权

- Playlog 的登录 Cookie 和游戏平台授权分开管理。请在自己信任的站点完成连接。Sony NPSSO 仅用于向 Sony 交换令牌，连接后保存的是加密的刷新令牌。Nintendo 登录回调链接只能使用一次。不要粘贴整个浏览器 Cookie。
- 部署方可以修改服务端代码，接触运行中的明文授权。只向信任的站点提交凭证。断开连接会停止该站点使用授权，但不能撤销平台端授权或清除历史备份。通过 Worker Secrets 手动提供的授权还需在部署端单独移除。
- 不要在代理、调试或分析服务中记录请求正文、Cookie 和授权标头。测试迁移请使用独立数据库和密钥，避免两套实例同时刷新同一份 PSN 授权。

## 如果凭证已经泄露

先在对应平台撤销授权，限制受影响站点的访问，再检查部署记录、日志和公开文件。更换主密钥前请先制定恢复计划，直接替换 `SESSION_KEY` 可能导致既有授权无法解密。

## Reporting a vulnerability

Please use **Security → Report a vulnerability** when private reporting is available. Otherwise contact the affected site's operator privately. If no contact is listed, ask for a private channel without posting the details. Include the version, deployment mode, impact and steps using test accounts. Omit credentials, identifiers, raw exports and full logs.

Keep the local editor on loopback. Treat credentials, deployment files and backups as private. Review profile visibility, third-party requests and data retention before opening registration.

### Platform credentials

Only connect accounts on a site you trust. Sony’s NPSSO is exchanged for tokens. Playlog stores the refresh token encrypted. The operator can change the running code and access credentials in memory. Keep request bodies, cookies and authorization headers out of logs. Disconnecting does not revoke credentials at the provider, remove manually configured Worker Secrets or erase backups. Revoke exposed credentials at the provider.
