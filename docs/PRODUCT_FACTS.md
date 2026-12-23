# Tab Copier 产品事实（源码核对版）

更新时间：2026-12-23。此文件替代 2026-10-22 的预研记录。这里只记录仓库能确认的产品事实；商店线上信息和部署状态仍需独立核对。

## 产品定位

Chrome 扩展，用于选择当前标签页、窗口、全部窗口或标签组，将标题和网址整理为可粘贴文本。仓库同时包含独立购买/授权网站工程。

## 当前源码确认的能力

- 输出：Markdown 链接、标题+URL、纯 URL、HTML 链接；Markdown 有 plain、无序、有序和任务清单样式。
- 选择与整理：搜索、单项/批量勾选、预览、固定标签排除、可选移除常见跟踪参数和按完整 URL 去重。
- 标签组：按窗口与组 ID 分组，可输出组/窗口结构；组/列表/去重按 entitlement 控制。
- 免费规则：每天 3 次成功复制，每次最多 20 个最终输出标签；UTC 午夜重置。Pro 不限次数与数量。旧安装权益保留逻辑当前仍标记为临时政策。
- 购买套餐（网站代码）：3-Day Pass USD 0.99、30-Day Pass USD 4.99、Lifetime USD 12。体验按购买联系邮箱限购一次。价格、税务、商店收费声明与实际可售状态必须按部署核验。
- 授权/恢复：服务端核款后签发签名权益；代码包括网站购买邮件确认、自助恢复及管理员人工恢复链路。源码存在不代表服务已在远程配置/启用。
- 支持：扩展使用公开支持序列号辅助定位；序列号本身不证明付款或授权归属。

## 隐私与权限

- 扩展有 `tabs`、`storage`、`tabGroups`、`alarms`、`clipboardWrite`、`contextMenus`、`offscreen` 权限及 Mixpanel/本地开发 API host permissions（见根目录 `manifest.json`）。生成包的 API host 需随构建参数固定。
- 代码路径将标题、URL 和复制文本用于本地处理；分析实现有字段白名单，文档明确不发送这些内容。匿名使用事件仍会发送给 Mixpanel。
- 网站购买/恢复涉及购买邮箱、订单和授权数据；支付由 PayPal API 接入，数据库使用 Supabase；邮件路径使用 Resend。实际环境配置及保留期限需在部署时核对。
- 对外隐私承诺应同时核对扩展包、`privacy.html`、网站 Privacy 页面、`docs/ANALYTICS_EVENTS.md` 和生产环境，不使用“零数据收集/完全离线”等绝对表述。

## 版本与发布状态

- 根 manifest 标记 1.3.0，但使用 localhost/sandbox 且未嵌入公钥，是开发配置。
- `dist/` 是旧构建产物；`build/extension-sandbox/` 是生成的沙盒包。二者均不能单独证明当前线上商店版本。
- 当前代码有 Live 环境路径和迁移，但正式收费是否就绪必须按 `docs/REQUIREMENTS_BASELINE.md` 的发布门槛核验。
- Chrome Web Store 标题、审核状态、发布版本、用户数、评分、真实权限披露及链接可用性：本次未查询，标记为待核验。

## 主要证据

- 现状总览：[CURRENT_STATE.md](CURRENT_STATE.md)
- 需求：[REQUIREMENTS_BASELINE.md](REQUIREMENTS_BASELINE.md)
- 功能：[FEATURE_CATALOG.md](FEATURE_CATALOG.md)
- 权限：根目录 `manifest.json`
- 输出/额度/权益：`extension/core.mjs`
- 套餐：`website/src/lib/plans.ts`
- 分析：[ANALYTICS_EVENTS.md](ANALYTICS_EVENTS.md)
