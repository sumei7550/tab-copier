# Tab Copier 开发指南

更新时间：2026-12-23。修改前阅读 [项目现状](CURRENT_STATE.md)。

## 工程边界

- 根目录是 Chrome 扩展源码；`website/` 是独立 Next.js 工程；两者有独立依赖/构建。
- `extension/` 放可复用扩展核心和购买/验签模块；`background.mjs` 是 MV3 worker 与 Chrome API/敏感操作边界；popup/options 负责 UI。
- 网站 route handler 放在 `website/src/app/api/`；可复用业务规则优先在 `website/src/lib/`；数据库变更只通过有序 SQL migrations。
- `dist/`、`build/` 是生成物，不应手工修改作为源码修复。主扩展沙盒包通过 `node scripts/build-extension.mjs` 生成；用 `--api-base` 和 `--public-key` 固定沙盒配置。

## 本地开发

### 网站

环境要求以 `website/package.json` 和 README 为准（Node.js 20.9+）。在 `website/` 执行 `npm ci`；复制 `.env.example` 到 `.env.local` 后填入隔离沙盒配置；运行 `npm run dev`。配置检查使用 `node --env-file=.env.local scripts/check-config.mjs`（脚本位于 website）。

### 扩展

开发加载根目录会使用 manifest 中的 localhost API 和 Mixpanel 权限。沙盒构建输出 `build/extension-sandbox/`；仅在隔离沙盒联调时填入沙盒 URL 与公钥。最低 Chrome 120。当前根目录 manifest 的 key 为空，因此付费授权默认 fail-closed。

## 数据库与环境

- Migrations 001–013 是按顺序迭代的沙盒 schema；从空项目依次应用，或按项目实际已应用版本只补后续迁移。执行前核对远端 migration history，不要盲目重跑非幂等 SQL。
- 014 是单独的 Live schema 起点：只在新建、隔离、空的生产 Supabase 项目，按其注释在 001–013 后应用；不能拿 Sandbox 项目“升级”成 Live。
- 服务端秘密只放 `.env.local`/部署平台 Secret；扩展仅包含 API origin 和公开验签公钥。绝不将 service role、PayPal secret、私钥或恢复秘密打入扩展。
- 部署需要至少检查 `PAYMENT_ENVIRONMENT`、`APP_URL`、PayPal client credentials/merchant/webhook、Supabase 服务端配置、签名密钥/ID、额度 Cookie 秘密、管理员配置、邮件服务和 Cron secret 等；变量名以 `.env.example` 和 `website/src/lib/server.ts` 为准。
- 不把本地构建、模拟数据库或文档中的远程操作记录当成实际线上完成证据。

## 修改约束

1. 扩展输出/权益变化同时更新 `extension/core.mjs`、popup/options 交互及 `website/tests/extension-core.test.ts`、`extension-worker.test.ts` 等对应覆盖和文案。
2. 免费额度变化同时检查服务端 UTC 额度、Cookie 备份、worker 并发 lease、单次 20 标签边界、popup/options 倒计时和分析事件。
3. 支付/恢复变更同时核查订单状态转换、幂等、身份秘密、退款/撤销、迁移权限和环境隔离；每个 schema 改动新增迁移，不改已应用迁移历史。
4. 购买邮箱、恢复 token、PayPal 标识、标签内容不得进入客户端分析属性、日志或 URL query 中可公开的位置。
5. 变更需求、功能、API/状态和测试目录时一并更新本目录文档；将“计划”“临时策略”“已实现”“已远程验证”明确分开。

## 主要命令与验证边界

| 命令 | 作用 | 不能证明 |
|---|---|---|
| `cd website; npm test` | Node test runner 执行 `website/tests/*.test.ts` | 真实 Chrome、远程 Supabase、PayPal、Vercel |
| `cd website; npm run typecheck` | TS 类型检查 | 业务流程正确或远程配置正确 |
| `cd website; npm run build` | Next.js 生产构建 | 部署成功、Live 可用、付款完成 |
| `node scripts/build-extension.mjs` | 生成沙盒扩展包 | 包已加载、权限提示/剪贴板在真实 Chrome 正常 |

本次没有运行以上命令。只有用户明确要求测试/验证或开发任务本身要求时再执行。
