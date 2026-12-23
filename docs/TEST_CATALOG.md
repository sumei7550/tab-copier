# Tab Copier 测试覆盖目录

本目录基于现有自动化资产整理，不声称本次执行通过。执行状态应记录在 CI/提交或测试报告中；`website/README.md` 的 `npm test` 使用 Node 内置 test runner。

## 自动化覆盖追溯

| 需求/模块 | 现有测试资产 | 主要验证面 | 仍需补充的真实环境证据 |
|---|---|---|---|
| REQ-EXT-01/02/03 输出、筛选、分组、转义 | `extension-core.test.ts`、`extension-markup.test.ts`、`copy-text.test.ts` | 格式、组/窗口、URL 清理去重、HTML/Markdown、安全 DOM 目标、clipboard fallback | Chrome 实际窗口/组数据、clipboard 权限与页面视觉 |
| REQ-EXT-04/额度/授权 | `extension-worker.test.ts`、`extension-state.test.ts`、`copy-quota.test.ts`、`entitlement.test.ts` | 串行复制、成功后扣额、失败释放、UTC reset、20/21 边界、伪造设置拒绝、签名/离线期限 | MV3 worker 生命周期休眠/唤醒，真实权限和断网恢复 |
| REQ-BILL-01 付款核验 | `payment.test.ts`、`checkout-payment.test.ts`、`payment-poll.test.ts`、`payment-events.test.ts` | 金额/币种/收款方/capture、续付、轮询、webhook 事件幂等和对账扫描 | PayPal Sandbox 实际下单、capture、Webhook 重试/延迟 |
| REQ-BILL-02/03 订单、邮箱限购、授权状态 | `database.test.ts`、`order-closure.test.ts`、`legacy-review.test.ts` | PGlite migration/RPC、幂等、邮箱限购、关闭、review 修复、退款撤销 | 远程 Supabase RLS/迁移、多连接并发、真实账户订单 |
| REQ-BILL-03 恢复 | `admin-recovery.test.ts`、`admin-security.test.ts`、`recovery-email-template.test.ts`、`recovery-dialog.test.ts` | 管理员安全、付款独立核验、邮箱选择、链接绑定/HTML 转义/UI 流程 | Resend 投递/域名、真实邮箱点击、远程管理员会话 |
| 网站购买/结账/UI | `purchase-flow.test.ts`、`purchase-routes.test.ts`、`activation-sync.test.ts`、`checkout-payment.test.ts` | 同会话恢复、状态路由、激活同步、无重复订单 | 浏览器导航/弹窗阻拦、PayPal 返回、移动端真机 |
| 分析/数据最小化 | `web-analytics.test.ts`、`ANALYTICS_EVENTS.md` | 字段允许列表和公开路径 | Mixpanel 实际请求、部署隐私披露核对 |
| Live schema/环境 | `live-schema.test.ts` | 新鲜 Live schema 限制 | 空生产项目迁移演练、Live 凭据/商户核验 |

## 现有自动测试文件索引

| 文件 | 子系统 |
|---|---|
| `website/tests/extension-core.test.ts` | 输出/权益/额度 lease/分组 |
| `website/tests/extension-worker.test.ts` | worker、上下文菜单、复制、付款重查 |
| `website/tests/extension-state.test.ts`、`extension-markup.test.ts`、`activation-sync.test.ts` | UI 结构、授权同步、初始加载 |
| `website/tests/entitlement.test.ts` | Ed25519 授权与离线期限 |
| `website/tests/copy-quota.test.ts` | UTC 日额度签名备份与时间边界 |
| `website/tests/database.test.ts`、`live-schema.test.ts` | SQL migration/RPC、购买/授权/恢复状态 |
| `website/tests/payment.test.ts`、`checkout-payment.test.ts`、`payment-poll.test.ts` | PayPal capture、创建/续付和轮询 |
| `website/tests/payment-events.test.ts`、`order-closure.test.ts`、`legacy-review.test.ts` | Webhook/对账/退款撤销/关闭/历史 review |
| `website/tests/purchase-flow.test.ts`、`purchase-routes.test.ts` | 插件购买状态和结账导航 |
| `website/tests/admin-security.test.ts`、`admin-recovery.test.ts`、`transaction-lookup.test.ts` | 管理员身份、恢复核款和交易查询 |
| `website/tests/recovery-email-template.test.ts`、`recovery-dialog.test.ts` | 邮件模板、扩展恢复引导 |
| `website/tests/web-analytics.test.ts`、`copy-text.test.ts` | 分析字段和网站剪贴板 helper |

## 重要缺口（需作为后续验证工作）

1. 真实 Chrome MV3 service worker 终止/重启、`chrome.alarms` 延迟、剪贴板权限、标签组/多窗口和各平台 UI。
2. 远程 Supabase 迁移次序、RLS、并发事务、备份/恢复、真实 Cron 调度。
3. PayPal Sandbox 和 Live 的创建/捕获/退款/撤销/乱序或漏送 Webhook，且使用真实商户与凭据的隔离环境证据。
4. Resend 发件域名、频控/投递/失效链接和邮箱流程的部署验证。
5. 生产包内容审查：API、公钥、权限最小化、无秘密；商店披露与 privacy 页面一致。
6. 多语言收费/恢复文案、键盘可达性/屏幕阅读器、布局缩放与低宽度视口的系统化覆盖。

## 用例格式约定

后续新增正式用例至少包含：用例 ID、关联 `REQ-*`、优先级、前置条件/数据、步骤、明确可观察预期结果、自动化/人工方式和执行证据状态。不要把自动单元测试描述为 E2E；不要在未执行时填“通过”。复杂支付生命周期以状态转换和异常/重放/并发为主，避免重复堆砌同义 happy path。
