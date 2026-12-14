# Security and privacy / 安全与隐私

Playlog is preview software. Keep registration closed while evaluating a new installation. Public profiles can reveal activity, timestamps, media choices and app names. Operate a public service only after reviewing provider terms, access controls, data retention and your obligations to users.

## Reporting

Use the repository's **Security → Report a vulnerability** if private reporting is enabled. Otherwise contact the operator privately. If no private channel is listed, ask for a contact channel without disclosing details. Include the version, mode, impact and a minimal reproduction using fictional data. Do not send real credentials, exports, full logs or screenshots containing secrets.

## 部署检查

- 个人调试请使用回环地址，禁止通过代理或隧道转发本机设置页。Node 版展示内容对能访问该服务的人可见。
- 管理员授权码、设备写入令牌、平台凭证、SMTP 密码、数据库导出和部署文件都必须保密。`NEXT_PUBLIC_*` 只放公开字段。注册码链接是公开跳转地址，切勿附带真实注册码或私人令牌。
- 访问上游平台会向该服务发出请求。封面、图标和可选统计脚本可能直接由浏览器请求第三方。启用统计前核对脚本地址、采集范围与隐私说明。
- 平台授权保存在服务器。Cloudflare 的会话与凭证加密依赖受保护的 `SESSION_KEY`。加密不能防止已控制部署环境的操作者读取数据。D1 里的普通业务记录、日志和备份也要限制访问。
- 新用户主页默认公开，可在个人设置关闭。公开访问者可看到展示的资料、活动和历史。关闭主页无法收回此前复制或导出的内容。普通用户的状态 API 和嵌入权限独立管理。
- 发现泄露后先限制访问，在对应平台撤销或轮换凭证，检查访问记录与已发布的构建。保留加密恢复所需材料，避免直接替换站点主密钥导致数据无法解密。
- 新版当前面向全新部署。多人服务的集中数据导出、销户清理、保留期限和批量管理仍待完善。正式开放前还需确定私密报告渠道及响应责任人。
