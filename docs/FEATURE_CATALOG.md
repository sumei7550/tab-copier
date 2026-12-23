# Tab Copier 功能目录

按当前工作区代码梳理，便于拆分后续需求和回归范围。`已实现` 仅指本地代码中存在。

## Chrome 扩展

| 功能 ID | 功能 | 当前行为 | 主要实现 |
|---|---|---|---|
| F-EXT-01 | 复制范围 | 当前标签、当前窗口、全部窗口、当前标签组 | `popup.js`、`background.mjs` |
| F-EXT-02 | 候选管理 | 搜索标题/URL、逐项选择、全选/取消、预览/刷新 | `popup.js` |
| F-EXT-03 | 输出格式 | Markdown、标题+URL、URL、HTML；Markdown plain/bullet/ordered/task | `extension/core.mjs` |
| F-EXT-04 | 分组输出 | 当前窗口/全部窗口结构输出、组名、窗口标题；按 window/group ID 区分同名组 | `extension/core.mjs` |
| F-EXT-05 | URL 处理 | 排除固定标签、清理 utm_/fbclid/gclid/mc_cid/mc_eid、完整清理后 URL 去重 | `extension/core.mjs` |
| F-EXT-06 | 免费额度 | UTC 日 3 次、单次 20 最终标签；服务器日同步、离线保留缓存、复制预留/提交 | `extension/core.mjs`、`background.mjs`、quota API |
| F-EXT-07 | 权益限制 | 免费/Pro/旧安装权益控制标签组、列表、去重和额度；worker 复核 | `extension/core.mjs`、`background.mjs`、`extension/verify.mjs` |
| F-EXT-08 | 快捷键/上下文菜单 | Alt+Shift+C 打开 popup；上下文菜单复制当前标签/窗口/打开 popup | `manifest.json`、`background.mjs` |
| F-EXT-09 | 购买/激活 | Sandbox API 私密购买会话、继续原订单、后台有限轮询、签名授权检查 | `extension/purchase.mjs`、`background.mjs` |
| F-EXT-10 | 恢复/支持 | 邮箱恢复与确认、人工联系入口、安装支持序列号；无权序列号不作为购买证明 | `background.mjs`、`popup.js` |
| F-EXT-11 | 国际化/分析 | 12 个 `_locales` 目录；匿名 Mixpanel 事件，不含标签内容 | `_locales/`、`analytics.js` |

## 网站与服务

| 功能 ID | 功能 | 当前行为 | 主要实现 |
|---|---|---|---|
| F-WEB-01 | 公开页面 | 首页、Features、How to use、Pricing、Privacy | `website/src/app/` |
| F-WEB-02 | 购买流程 | 插件发起购买会话或网站直接建会话；套餐、购买邮箱、PayPal Checkout、取消/续付/结果轮询 | `website/src/app/checkout/`、`website/src/lib/checkout*` |
| F-WEB-03 | 支付确认 | PayPal capture 校验、Webhook 验签、订单结算、幂等授权 | `website/src/app/api/`、`website/src/lib/payment*`、`settle.ts` |
| F-WEB-04 | 授权接口 | 激活、状态、刷新；Ed25519 签名；environment-bound entitlement | `website/src/app/api/purchases/`、`licenses/refresh` |
| F-WEB-05 | 购买邮箱连接 | 网站购买后邮件确认，插件侧邮箱检查/激活 | `website/src/app/api/recovery/`、extension worker |
| F-WEB-06 | 自助/人工恢复 | 恢复申请、邮件确认、单次兑换；受保护管理员核查/签发 | `website/src/app/api/recovery/`、`api/admin/`、`admin/recovery` |
| F-WEB-07 | 支付补偿 | Webhook 事件记录与重试，Cron 对近期事件扫描和结算 | `paypal/webhook`、`cron/reconcile-payments` |
| F-WEB-08 | 免费额度备份 | UTC 日签名 HttpOnly Cookie 与服务端额度接口 | `copy-quota` API、`copy-quota.ts` |
| F-WEB-09 | 网站分析/限流 | 匿名允许字段、路径级页面事件、敏感接口限流 | `web-analytics.ts`、`server.ts` |

## 未完成/不可视为交付

- `build/extension-sandbox/` 是构建输出；当前 `manifest.json` 是 localhost/sandbox 开发配置。生成可部署包需要固定对应 API 和公钥。
- `dist/` 是旧版产物。网站原型与 `website/src` 当前实现并非同一运行时。
- 正式收费运营和线上状态需独立验证；Live schema 迁移 014 要求全新、隔离的生产项目，不可在现有 Sandbox 数据库运行。
- 部分文档中的 Live、支付联调、多语言、用户政策为建议或待办；这不表示代码已完整支持所有发布条件。
