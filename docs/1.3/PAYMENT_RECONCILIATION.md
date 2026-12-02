# 支付事件失败重试与近期对账（沙盒）

## 处理范围

- PayPal Webhook 验签成功后，先以事件 ID 持久记录，再进行订单处理；失败保持 `processed_at` 为空，通知重发可以安全重试。
- Vercel 每日 03:00 UTC 调用受 `CRON_SECRET` 保护的接口。任务先从 PayPal 重取最多 20 条本地未处理事件，再扫描最近 7 天的事件通知，补回完全没送达的 `PAYMENT.CAPTURE.COMPLETED`、`REFUNDED`、`REVERSED`。
- 成功收款由服务端再次核实订单和金额后发放权益；退款或撤销通过数据库事务撤销授权。重复事件和乱序成功通知不会重新授权；`reversed` 不会被较早的 `refunded` 覆盖。
- 扫描最多跟随 5 页 PayPal 列表。超过上限、列表查询失败或任何本地订单处理失败时任务返回 503，保留未处理记录并在 Vercel 日志中留下事件 ID 和错误码。不会把失败当作已完成。

## 部署与验证

1. 沙盒 Supabase 已有 001–011 时，只执行 `website/supabase/migrations/012_revoke_state_ordering.sql` 一次。不要重跑旧迁移。
2. 为沙盒 Vercel 生产环境新增随机、独立的 `CRON_SECRET`；值仅保存在 Vercel 服务端环境，不放仓库、扩展包或公开日志。部署包含 `website/vercel.json` 的网站版本。Vercel 的 Cron 仅在该项目的生产部署注册。
3. 核对 Vercel Cron 任务出现并成功运行；未配置密钥时接口拒绝执行。用真实沙盒事件分别检查正常付款、重复成功通知、退款通知失败后重试，以及先撤销后重放旧退款通知。核对 `payment_events.processed_at`、订单状态和旧授权刷新结果。记录脱敏事件 ID、部署版本与运行时间。
4. PayPal 事件列表权限或外部 API 不可用时，任务会失败并保留待处理事件；管理员需检查日志和 PayPal 后台，不得把 503 记为对账完成。

## 边界

定时扫描仅覆盖最近 7 天，超过窗口的漏通知需要人工核对。Vercel Hobby 的每日任务可能在指定小时内延迟，不能代替即时 Webhook。部分退款和争议事件仍需单独定义处理规则；本次只沿用现有全额退款、撤销和成功收款逻辑。真实沙盒 PayPal 事件列表权限、远程 Cron、Supabase 迁移和付款退款闭环尚需部署后验证。

接口依据：[PayPal 事件查询](https://developer.paypal.com/api/webhooks/v1/webhooks-events-list)、[单事件查询](https://developer.paypal.com/api/webhooks/v1/webhooks-events-get)、[Vercel Cron 配置](https://vercel.com/docs/project-configuration/vercel-json#crons)。
