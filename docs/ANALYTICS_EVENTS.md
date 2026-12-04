# Mixpanel 埋点事件表

更新时间：2026-12-04。Mixpanel project：`4083983`。本表以当前源码中的实际触发点为准。

## 规则与隐私边界

| 项目 | 约定 |
|---|---|
| 插件事件 | `ext_` + snake_case，由 `analytics.js` 自动转换 |
| 官网事件 | 必须显式以 `web_` 开头；管理后台不发送页面浏览事件 |
| 插件公共属性 | `distinct_id`、`time`、`$insert_id`、`extension_version`、`ui_language`、`$os`；popup 和共用弹窗操作带 `surface=popup`，设置页共用弹窗带 `surface=options` |
| 官网公共属性 | 独立的匿名 `distinct_id`、`time`、`$insert_id`、`surface=web`、`ui_language` |
| 地理信息 | 两端请求 Mixpanel 时使用 `ip=1`，由 Mixpanel 根据请求 IP 推断；不把 IP 放进自定义属性 |
| 不发送 | 邮箱、订单号、PayPal ID、恢复 ticket、完整 URL、查询参数、hash、标签标题和 URL、复制内容、筛选词、表单内容 |

插件匿名 ID 保存在 `chrome.storage.local`；官网使用另一匿名 ID，保存在浏览器 `localStorage`，不可跨端关联。

## 插件事件

| Mixpanel 事件名 | 触发时机 | 业务属性 |
|---|---|---|
| `ext_popup_opened` | popup 完成初始化 | `scope`、`format`、`surface` |
| `ext_window_scope_changed` | 选择复制范围 | `scope`、`surface` |
| `ext_format_changed` | 选择输出格式 | `format`、`surface` |
| `ext_markdown_style_changed` | 选择 Markdown 样式 | `markdown_style`、`surface` |
| `ext_deduplication_changed` | 切换去重 | `enabled`、`surface` |
| `ext_group_title_changed` | 切换是否包含标签组名 | `enabled`、`surface` |
| `ext_group_structure_changed` | 切换是否保留标签组结构 | `enabled`、`surface` |
| `ext_tab_selection_changed` | 勾选或取消一个标签 | `is_selected`、`selected_count`、`surface` |
| `ext_tab_selection_bulk_changed` | 全选或取消可见标签 | `action`、`surface` |
| `ext_preview_refresh_clicked` | 刷新预览 | `surface` |
| `ext_tabs_copied` | 复制成功或失败 | `success`；成功时还含 `scope`、`format`、`selected_count`、`surface` |
| `ext_copy_limit_reached` | 免费版超出单次 20 标签限制 | `selected_count`、`limit`、`surface` |
| `ext_upgrade_viewed` | 打开 Pro 弹窗 | 无额外属性 |
| `ext_checkout_opened` | 插件打开待支付的官网结账流程（`pending`）；已激活直接返回时不触发 | 无额外属性 |
| `ext_restore_purchase_clicked` | 点击恢复购买 | 无额外属性 |
| `ext_restore_purchase_result` | 恢复返回、失败或用户停止等待 | `status`（如 `active`、`contact`、`network`、`service`、`cancelled`） |
| `ext_website_purchase_activation_clicked` | 点击 Activate Pro 后检查官网购买授权 | 无额外属性 |
| `ext_website_purchase_activation_result` | 官网购买激活检查返回、失败或用户停止等待 | `status`（如 `active`、`contact`、`network`、`service`、`cancelled`） |
| `ext_recovery_guide_opened` | 打开邮箱确认或错误引导弹窗 | `mode`（`manual`、`permission`、`network` 等）、`purpose`（`activation`、`recovery`） |
| `ext_recovery_email_requested` | 提交购买邮箱查询 | 无额外属性；不上传邮箱 |
| `ext_recovery_email_result` | 邮箱恢复查询结束 | `result`（`sent`、`not_found`、`rate_limited`、`unavailable`、`error`） |
| `ext_activation_email_requested` | 提交官网购买激活邮箱查询 | 无额外属性；不上传邮箱 |
| `ext_activation_email_result` | 激活邮箱查询结束 | `result`（同恢复邮箱查询） |
| `ext_activation_switched_to_restore` | 激活邮箱未找到新购买后，点击切换到恢复购买 | 无额外属性 |
| `ext_support_opened` | 打开客服弹窗 | `purpose`（`general`、`activation`、`recovery`） |
| `ext_coffee_link_clicked` | 点击赞助链接 | `destination=ko-fi`、`surface` |
| `ext_settings_opened` | 打开设置页 | 无额外属性 |
| `ext_settings_saved` | 设置页保存一个选项 | 修改的设置键和值、`surface=options` |

`ext_tabs_copied` 的 `success=true` 表示已写入剪贴板；若额度提交随后失败，插件会提示用户，但此事件仍表示已复制。不要将其直接当作完成扣额次数。

## 官网事件

| Mixpanel 事件名 | 触发时机 | 业务属性 |
|---|---|---|
| `web_page_viewed` | 首页、Features、How to use、Pricing、Privacy、Checkout、Recovery 等公开页面打开或客户端路由切换 | `page_path`（仅路径）、`page_type`；无查询参数和 hash |
| `web_pricing_cta_clicked` | 营销区点击 Compare plans | 无额外属性 |
| `web_install_clicked` | 点击 Chrome Web Store 安装入口 | `placement`（`header`、`hero`、`closing`、`pricing_free`、`activation_guide`、`payment_success`） |
| `web_plan_selected` | 套餐页点击选择套餐 | `plan`（`trial`、`month`、`lifetime`）、`source`（`website`、`extension`） |
| `web_pending_order_action_clicked` | 待支付订单卡片点击继续、取消或检查状态 | `action`（`continue`、`cancel`、`check_status`、`check_expired`） |
| `web_checkout_submit_clicked` | 在结账页提交购买邮箱 | `plan`；不上传邮箱 |
| `web_checkout_submit_result` | 创建订单并准备跳转的结果 | `plan`、`result`（`redirected`、`order_changed`、`invalid_email`、`trial_used`、`trial_pending`、`session_expired`、`review`、`unavailable`） |
| `web_paypal_redirected` | 创建订单成功，即将跳转 PayPal | `plan`；不表示付款成功 |
| `web_payment_status_viewed` | 付款结果页得到非 checking 状态 | `status`（如 `paid`、`pending`、`review`、`failed`）、`source`（`website`、`extension`、`unknown`） |
| `web_recovery_confirm_clicked` | 邮件链接网页点击确认按钮 | `purpose`（`activation`、`recovery`） |
| `web_recovery_confirmation_result` | 邮件链接网页提交确认的结果 | `result`（`confirmed`、`failed`）、`purpose`；仅用户点击确认后触发 |

`web_payment_status_viewed` 是浏览器看到的状态，不等同于服务端最终入账统计。`web_recovery_confirmation_result` 不包含恢复链接或失败原始错误码。

## 本次补缺与后续观察

- 插件将官网购买激活与恢复购买分成独立事件；恢复引导和客服事件使用 `purpose` 区分入口。原有恢复事件名保留，避免把首次激活计入历史恢复漏斗。
- 官网补齐 Features、How to use 页面浏览、安装入口点击、待支付订单操作和结账提交结果，并给套餐选择、支付结果和邮件确认补充来源或用途维度。
- `web_install_clicked` 只代表打开商店链接，不代表扩展安装成功；暂不记录功能区曝光。
- 服务端 Webhook 最终付款、退款和自动授权结果不属于浏览器埋点；需要财务或授权准确口径时，应以服务端订单与授权记录为准。

## 实现位置

- 插件发送和公共字段：[`analytics.js`](../analytics.js)
- popup 与设置页：[`popup.js`](../popup.js)、[`extension/client.mjs`](../extension/client.mjs)、[`options.js`](../options.js)
- 官网发送和页面浏览：[`website/src/lib/web-analytics.ts`](../website/src/lib/web-analytics.ts)、[`website/src/app/web-analytics.tsx`](../website/src/app/web-analytics.tsx)
- 官网购买、支付、恢复页面：`website/src/app/pricing`、`website/src/app/checkout`、`website/src/app/payment/return`、`website/src/app/recovery`
