# 旧版已收款但未授权的试用订单

2026-12-01 用户提供 PayPal 已付款凭据和订单行：订单已保存 capture 标识，但状态 review，paid_at/payer_ref 为空。登录方式是 PIN/记住登录。不能凭此断言 PIN 导致字段缺失；旧 review 分支本就没有保存 payer_ref，PayPal 邮箱也只在 paid 时写入。

旧版程序在收款后用 PayPal 付款方标识限购或要求该标识存在，会留下没有 license 的 trial/review 订单。007 已改为付款前按购买邮箱判断，但不会自动改变既有 review。

## 本次修复

- 执行 `008_reconcile_legacy_trial_review.sql` 后，允许核款程序处理这个非常有限的历史形态：trial、review、未关闭、paid_at 和 payer_ref 均空、已有 capture 标识、没有任何 license。
- 每笔都需先调用 PayPal Orders 查询，并验证实际 COMPLETED、final_capture、原订单标识、金额、币种、收款商户、相同 capture。接口不调用新 capture，不创建新订单，不要求再次付款。
- 数据库在事务中复查历史形态；存在授权、退款/撤销/关闭订单、非 trial 或 capture 不匹配均拒绝。支付核查与 SQL 校验缺一不可，不批量更新 review。
- 插件原购买会话的后台检查/恢复和 See Plans 可触发原单核查，确认 paid 后使用原有 activate 接口开通；保留原凭证，没有改成重新购买。
- 网站已登录购买会话的结果页在 review 时提供 Check Payment Status，可重核原付款。GET 状态查询本身不修改订单。
- PayPal 付款方资料同时兼容旧 `payer.payer_id/email_address` 和新版 `payment_source.paypal.account_id/email_address`。邮箱或付款方标识缺失本身不再阻止已完成收款开通。

官方字段依据：[PayPal Orders 响应说明](https://developer.paypal.com/sdk/orders/v2/definitions/order/)，其中 payer 已弃用，相关资料改由 payment_source.paypal 提供。本轮尚未取得该真实交易的完整 PayPal 响应，不能断言具体使用了哪个字段或账号；缺失判断通过新旧结构测试验证。

## 操作

1. 在已执行 001–007 的沙盒数据库执行 008 一次。不手动把 review 行改为 paid，也不清除原订单。
2. 等待最新网站部署 Ready，在 Chrome 重新加载 `build/extension-sandbox`。不要卸载、清理 storage 或再次付款。
3. 重新打开插件，或点击恢复购买；也可在原订单结果页点击 Check Payment Status。核验通过后同一笔订单转 paid，生成唯一 license，并自动激活。
4. 如仍报待核查，保持原单，检查服务端错误/PayPal 实际状态；不要绕过验证批量改状态。

本地测试覆盖历史单补建授权和幂等、退款/关闭/非 trial/已授权单拒绝、现代付款信息字段、旧 review 自动核验到激活。真实订单仍需部署后实测，本机未持有线上 PayPal/数据库凭据。
