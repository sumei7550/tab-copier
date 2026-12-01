# Checkout cancel 页面更新

## 设计范围

支付结果页的局部视觉更新，使用现有 Next.js 组件和 Pricing 的 `--purchase-blue` 主色、8px 按钮圆角。白色卡片宽度上限 600px，桌面内边距 32px，小屏 20px，保留浅灰背景。温和的返回图标表示离开付款流程；主操作为蓝色续付按钮，次操作为白底浅边框套餐按钮，底部为客服文字入口。

首要任务是让退出 PayPal 的用户理解付款尚未完成，再选择继续原订单或查看套餐。服务端没有确认可续付时，不显示“Your order is still available”卡片或续付按钮，不展示虚构的价格、套餐或订单详情。

## 业务约束

- 有效可续付订单：Payment Not Completed。
- 主动取消：Order Cancelled。
- 已过期：Order Expired。
- 核款中：沿用现有路由进入 Payment Processing。
- 状态读取失败：Payment Status Unavailable，不承诺订单有效。
- 保留 `/api/checkout/status` 校验、`/checkout/resume?order=...` 和 `/pricing` URL。
- 未修改订单状态处理、PayPal 回调或续付实现。页面只查询状态，不因离开 PayPal 取消订单。

## 本地验证

使用真实 Chrome 无头浏览器加载 Next.js 生产构建。测试只在 localhost 对状态响应使用受控夹具，不连接真实 PayPal、不创建或修改订单。

- 1440×900、390×844、320×740 三种视口。
- 有效、不可续付、已取消、已过期、正在核款、状态服务失败六种状态，共 18 项组合通过。
- 检查标题、续付入口条件、原有 href、蓝色主按钮、白色次按钮、44px 以上触控高度、键盘顺序、无横向溢出和无页面脚本错误。
- 网络观察确认结果展示没有发起修改订单的请求。
- 91 项现有自动测试及生产构建通过。截图已人工复核。

截图与原始观察位于 `screenshots/checkout-cancel-*`。这些是本地测试状态截图，不是远程用户订单或真实手机测试结果。

复跑：启动网站生产构建，再在 website 目录运行 `node scripts/test-cancel-ui.mjs`。需可用的 Playwright 与系统 Chrome；可通过 `PLAYWRIGHT_MODULE` 指向独立的 Playwright 安装路径，`UI_ORIGIN` 指向本地测试服务（默认 `http://127.0.0.1:3107`）。不新增产品运行依赖或 CI 门禁。
