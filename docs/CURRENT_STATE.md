# Tab Copier 项目现状基线

更新时间：2026-12-23。本文以当前工作区源码和测试资产为准，供后续需求、实现和测试更新使用。

## 结论

- 仓库包含 Chrome MV3 扩展（根目录）、独立 Next.js 网站/购买服务（`website/`）、1.3 沙盒构建脚本及公开站点原型/素材。
- 根目录 `manifest.json` 版本为 1.3.0，但配置指向 localhost、sandbox 且没有签名公钥；它是开发配置，不能直接当作发布配置。`dist/` 是旧构建产物，不能代表当前根目录源码。
- 扩展实现了窗口/标签页/标签组/全部窗口复制、格式化、选择/过滤、Pro 规则、UTC 免费额度、支持/恢复/购买入口及上下文菜单复制。
- 网站实现了营销和套餐页、PayPal 订单、Webhook、自动激活、恢复邮件/人工管理、额度备份与支付事件对账接口。代码包含 Sandbox/Live 环境隔离能力；环境配置和远程部署状态不由源码证明。
- 本地测试资产覆盖扩展逻辑、API/支付规则、Supabase SQL 过程、状态流转和部分 UI/worker 行为。当前文档中的“测试通过”是历史记录；本次没有运行测试，也没有验证远程数据库、PayPal、Vercel、真实 Chrome 或线上发布状态。

## 证据分层

| 标签 | 含义 | 本仓库例子 |
|---|---|---|
| 实现事实 | 当前代码可直接确认 | `extension/core.mjs` 的输出/权益/额度规则；`website/src/app/api/` 路由 |
| 测试资产 | 存在自动化断言，不代表本次执行通过 | `website/tests/*.test.ts` |
| 历史验证 | 旧进度文档记录过执行结果 | `docs/1.3/PROGRESS_2026-12-01.md`、`docs/1.3/UTC_COPY_QUOTA.md` |
| 远程/发布事实 | 需线上配置、日志、实机或用户确认 | Supabase 迁移是否执行、Vercel 部署是否 Ready、Live 交易闭环 |
| 待决产品规则 | 当前代码/文案仍有临时或不一致口径 | 老安装权益迁移、收费发布门槛、完整多语言/披露 |

## 关键规则（当前代码）

- 免费复制：每天 3 次，每次最多 20 个最终可复制标签；服务器 UTC 日界线。Pro 不限次数/数量。额度提交与剪贴板成功关联，worker 串行预留。
- 格式：Markdown、标题+URL、URL、HTML；Markdown 支持 plain/bullet/ordered/task。输出过滤不支持的 URL scheme；可清理指定跟踪参数。去重按清理后的完整 URL，保留第一条。
- 范围：当前标签页、当前窗口、全部窗口、当前标签组。分组结构与列表、去重按 entitlement 控制；UI 预览不能代替 worker 授权检查。
- 套餐：3-Day Pass USD 0.99/72 小时、30-Day Pass USD 4.99/30 天、Lifetime USD 12。体验按购买联系邮箱限购一次；服务端以确认支付并首次激活为关键状态。
- 支付：当前支付默认环境需配置；插件未配置时关闭购买跳转。付款结果不能只由浏览器返回决定，服务端核验 PayPal capture/Webhook 后结算授权。重复/退款/撤销及恢复存在独立处理路径。
- 授权：Ed25519 签名权益；刷新/离线缓存受有效期和最长 72 小时约束；单设备绑定，恢复需满足服务端私密会话/邮件确认或管理员核验条件。
- 隐私边界：标签标题、URL、复制内容不应进入分析事件。扩展和网站都有匿名分析实现；网站购买/恢复会处理购买邮箱与订单信息。以隐私页、事件定义和实际部署配置共同核验对外披露。

## 主要项目路径

| 子系统 | 入口/代码 | 当前职责 |
|---|---|---|
| Chrome 扩展 UI | `popup.html/js/css`、`options.html/js/css` | 复制操作、选项、购买/恢复/支持界面 |
| 扩展核心 | `extension/core.mjs`、`background.mjs` | 输出模型、权益、额度预留/提交、Chrome API 串行处理 |
| 扩展构建 | `scripts/build-extension.mjs` | 生成固定 API/公钥的沙盒或部署包 |
| 网站 | `website/src/app/` | 页面和 API Route Handlers |
| 服务端领域逻辑 | `website/src/lib/` | 支付、订单、授权、恢复、限流、分析、额度 |
| 数据库 | `website/supabase/migrations/001..014` | 沙盒 schema 迭代和独立 Live schema 迁移 |
| 自动测试 | `website/tests/` | Node test runner 测试与 PGlite SQL 验证 |
| 历史设计/操作 | `docs/1.3/` | 方案、迭代记录、部署与恢复手册；部分内容已过时 |

## 不可从本地仓库确认

1. 哪些迁移已实际应用于各 Supabase 项目，及远程数据是否符合预期。
2. Vercel 当前部署版本、环境变量、Cron 是否启用及运行结果。
3. PayPal Sandbox/Live 账号权限、真实商户核验、真实付款/退款/撤销及通知送达。
4. Chrome Web Store 当前版本/审核状态、发布包内容、商店披露与真实安装体验。
5. 老版本升级用户的最终权益承诺。`extension/config.mjs` 当前保留旧安装基础权益的策略明确标为 provisional。

## 文档阅读顺序

先读本文件，再读 [需求基线](REQUIREMENTS_BASELINE.md)、[功能目录](FEATURE_CATALOG.md)、[业务流程与交互时序图](BUSINESS_FLOWS.md)、[开发指南](DEVELOPMENT_GUIDE.md) 和 [测试覆盖目录](TEST_CATALOG.md)。详细历史设计按对应链接阅读；遇到矛盾优先采用当前源码，并把未决产品决定保留为待确认项。
