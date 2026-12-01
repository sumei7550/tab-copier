# 未完成订单直接续付

## 实现范围

原 `/checkout/resume` 会转回带邮箱的 Checkout 表单。现在使用专用续付视图，自动向既有 `/api/orders` 提交 `orderId`，由服务端返回下一跳。Pricing 的 Continue Payment、结果页 Continue Previous Order、直接 Resume URL 均使用这一流程。旧 `/checkout?order=...` 地址也转入同一续付入口。

首次 `/checkout?plan=...` 仍显示购买邮箱和确认按钮。没有更改 Pricing 入口、PayPal 回调、capture、授权或退款逻辑。

## 服务端保证

- `tc_checkout` 私密会话校验及原有 Origin、限流检查保留。
- 按订单 ID **及 purchase_id** 查原订单；不存在或其他会话的订单返回明确错误，不能只凭 URL 续付。
- 续付忽略客户端传入的套餐/邮箱，读取原订单保存的套餐、金额、币种和购买邮箱，再使用原 `reserve_checkout_order` 的 expected-order 锁、邮箱和试用资格保护，不创建新的内部订单。
- 已支付跳 Success，核款中跳 Pending，已关闭/已过期回 Pricing。历史订单缺少邮箱时提示联系客服，不要求重新填写。
- 有效 PayPal 会话重新查询并复用审批链接；APPROVED、COMPLETED 或已有付款/授权资源进入核款，不另建付款。
- 仅 PayPal 明确返回 VOIDED 且没有任何付款或授权资源时，允许同一内部订单更换 provider 会话。未知状态、查询失败或缺少审批链接均不推断为未付款。
- 第一次创建保留原内部订单 ID 作为 PayPal-Request-Id；重建以内部订单 ID 和旧 provider ID 构造稳定键。并发或响应丢失重试复用同一键，数据库绑定仍检查订单状态、有效期、原 provider 及未开始核款。
- 不在续付接口执行 capture，不改变套餐、邮箱、期限或价格。无新增 SQL、环境变量或用户配置。

参考：[PayPal 订单状态](https://developer.paypal.com/api/orders/v2/definitions/order_status/)、[PayPal 请求幂等](https://developer.paypal.com/api/make-api-requests)。

## 验证与截图

- 94 项模块与数据库回归通过，生产构建通过。
- `scripts/test-checkout-resume.mjs` 启动真实 Next.js 生产服务，对 Supabase 与 PayPal 使用隔离本地夹具；验证首次创建、原资料锁定、历史价格、有效审批复用、并发 VOIDED 重建、已批准/已付/核款/关闭/过期/无权/不存在状态，未重复创建内部订单，未调用 capture。
- 真实 Chrome 在 1440px 和 390px 视口验证首次填写邮箱，以及 Pricing、未完成结果页、直接 Resume、旧 Checkout URL 四种续付入口，确认续付没有邮箱输入框，最终到达 PayPal 域名；该域名在测试浏览器中拦截为本地测试终点，没有登录或付款。另验证无效订单的明确错误和无横向溢出。
- `screenshots/checkout-first-1440.png`、`checkout-first-390.png` 为首次购买页面截图。
- `screenshots/checkout-resume-1440.png`、`checkout-resume-390.png` 为续付校验中的页面截图。为取证暂停了测试请求；实际服务返回后自动跳转。
- `checkout-resume-observations.json` 记录浏览器观察。

复跑：在 website 目录先 `npm run build`，然后 `node scripts/test-checkout-resume.mjs`。设置 `PLAYWRIGHT_MODULE` 为独立 Playwright 安装路径时，同时运行截图测试（使用系统 Chrome）。测试专用 preload 只由测试子进程加载，不用于部署。所有支付 API 均拦截至 localhost。

尚未代用户执行 Vercel 远程真实 PayPal 沙盒交易；推送部署后应使用现有未付款订单确认远程审批链接直接续付。截图和本地夹具不代表真实 PayPal 已付款。
