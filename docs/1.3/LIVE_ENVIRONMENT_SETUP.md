# 1.3 正式环境准备

当前已部署的是沙盒 Vercel 与沙盒 Supabase。正式环境需要新建独立项目；本文件只描述配置顺序，不能作为部署或真实收款成功的证据。

1. 在 Supabase 新建**空的正式项目**。在这个新项目中按编号顺序执行 `website/supabase/migrations/001_sandbox.sql` 至 `014_live_environment.sql`。`014` 要求没有订单，并将订单环境约束和默认值固定为 `live`。绝不能在现有沙盒项目执行 `014`。执行后只读核对 `orders.environment` 默认值为 `live`，检查约束只允许 `live`。
2. 在 Vercel 新建独立正式项目，Root Directory 设为 `website`，绑定正式域名。不要复用沙盒项目的环境变量。配置 `PAYPAL_ENV=live`、正式 `APP_URL`、正式 Supabase URL 与 service role key、正式 PayPal REST 应用 Client ID/Secret、商户 ID、Webhook ID、独立 `TOKEN_DERIVATION_SECRET`、Ed25519 私钥、`ENTITLEMENT_KEY_ID=live-v1`、管理员密码哈希、发信密钥和 `CRON_SECRET`。`APP_URL` 必须是正式 HTTPS origin。
3. 在 PayPal Live 应用中将 Webhook 指向正式域名的 `/api/paypal/webhook`，只使用正式商户和正式凭据。确认 Live 收款权限及商户 ID；不要把沙盒 Webhook ID 复制到正式环境。
4. 在 `website` 目录运行 `node scripts/create-sandbox-keys.mjs --live` 可生成本机未追踪的 `.env.live.local` 和 `live-public-key.pem`。只把私钥安全地配置到正式 Vercel 服务端环境；公钥用于后续构建插件。不要把两种密钥提交仓库，也不要把 `.env.live.local` 当成已配置的正式项目。
5. 正式插件构建入口：`node scripts/build-extension.mjs --environment live --api-base https://正式域名 --public-key website/live-public-key.pem --key-id live-v1`。输出 `build/extension-live`，正式密钥和域名未落实前不要构建或上传商店。

切换正式收款前，核对远端迁移、Vercel 部署版本、Webhook、Cron 与密钥配置。随后在真实 Chrome 中验证小额付款、授权激活、邮箱连接、退款撤销和恢复。沙盒验证结果不能替代 Live 验证。
