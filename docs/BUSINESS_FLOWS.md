# Tab Copier 业务流程与交互

更新时间：2026-12-23。本文从当前代码梳理端到端旅程和系统交互。图中的 HTTPS/数据库/PayPal 交互代表代码路径；不证明远程服务已配置或通过真实环境验证。字段和秘密只用逻辑名称表示。

## 1. 系统参与方与边界

```mermaid
flowchart LR
  U[用户] --> UI[Chrome 扩展 Popup / Options]
  UI --> W[MV3 Service Worker]
  W --> T[Chrome Tabs / Tab Groups / Clipboard]
  W -->|购买、授权、额度、恢复| API[Next.js Route Handlers]
  B[浏览器网站] --> API
  API --> DB[(Supabase)]
  API --> PP[PayPal REST / Webhook]
  API --> MAIL[Resend]
  API --> MX[Mixpanel]
  OPS[管理员] --> ADMIN[受保护管理页面]
  ADMIN --> API
  CRON[Vercel Cron] --> API
```

| 参与方 | 责任 | 信任边界 |
|---|---|---|
| Popup/Options | 输入选择、显示预览/额度/购买状态 | UI 偏好不是授权来源 |
| MV3 worker | 查询标签、生成并写剪贴板、串行额度预留/提交、保存安装秘密 | 执行复制前最终校验权益和限制 |
| 网站浏览器 | 选套餐、填购买邮箱、PayPal 跳转、查看结果/确认邮件 | URL、页面返回和客户端字段不能证明付款/授权 |
| Next.js API | 订单/支付核验、授权签名、恢复校验、限流 | 服务端秘密仅在服务端 |
| Supabase | 持久订单、授权、激活、会话、支付事件和限额状态 | RPC/事务对并发与幂等提供关键约束 |
| PayPal | 订单审批、capture、退款/撤销通知 | 必须验证 merchant、金额、币种、状态和关联订单 |
| Resend | 发购买连接/恢复确认邮件 | 邮件链接是短期单次流程的一环，不单独完成授权 |

## 2. 用户旅程总览

```mermaid
flowchart TD
  A[安装/打开扩展] --> B[选择范围、标签、格式]
  B --> C{触发复制}
  C --> D{权益和额度允许?}
  D -->|允许| E[worker 写入剪贴板并提交免费额度]
  D -->|Pro 功能/额度不足| F[显示升级或减少选择提示]
  F --> G{购买入口}
  G -->|插件购买| H[插件私密会话 → 官网结账]
  G -->|官网购买| I[Pricing → 官网结账]
  H --> J[PayPal 核款 → 订单 paid]
  I --> J
  J --> K{来源}
  K -->|插件| L[原安装私密凭证激活]
  K -->|官网| M[购买邮箱邮件确认 → 插件绑定激活]
  L --> N[签名 Pro entitlement]
  M --> N
  N --> O[持续校验/刷新；到期、退款或撤销收回权益]
  O --> P[凭证仍在: 刷新]
  O --> Q[凭证丢失: 邮箱自助恢复或人工核验]
```

## 3. 扩展复制交互

### 3.1 Popup 交互与输出

```mermaid
flowchart TD
  A[打开 Popup] --> B[worker 返回设置、entitlement、额度和标签]
  B --> C[选范围: tab/group/window/all]
  C --> D[过滤/勾选/折叠组/选择格式]
  D --> E[extension/core 生成预览模型]
  E --> F{当前选择有可复制 URL?}
  F -->|否| G[空结果提示，不扣额度]
  F -->|是| H{Pro 选项是否有效?}
  H -->|未授权| I[显示 Pro 效果预览/升级提示]
  H -->|授权| J[复制按钮发消息给 worker]
  I --> J
  J --> K[worker 串行复算设置、输出和 entitlement]
  K --> L{Pro 功能和单次 20 项边界通过?}
  L -->|否| M[拒绝写入；显示升级/数量提示]
  L -->|是| N{免费额度可预留?}
  N -->|否| O[额度耗尽提示，可继续预览]
  N -->|是| P[reserve lease]
  P --> Q[Offscreen/Clipboard 写入]
  Q --> R{写入成功?}
  R -->|否| S[释放 lease，不扣次数]
  R -->|是| T[commit lease；成功复制计 1 次]
```

范围变化会重新加载候选并重置所选项；全部窗口把当前窗口排前，窗口/组用 ID 区分。搜索后的批量勾选只作用于当前匹配项。URL 格式不输出组标题。Pro 到期时有效设置回退后，预览与 worker 实际输出应一致。

### 3.2 复制时序

```mermaid
sequenceDiagram
  autonumber
  actor User as 用户
  participant Popup
  participant Worker as MV3 Worker
  participant Core as extension/core
  participant Chrome as Tabs/Clipboard
  participant Quota as 额度状态
  User->>Popup: 点击复制
  Popup->>Worker: copy(scope, selection, settings)
  Worker->>Chrome: 查询当前 tab/window/group
  Chrome-->>Worker: 当前候选标签
  Worker->>Worker: 排序、排除、应用最终设置
  Worker->>Core: outputModel(tabs, settings, access)
  Core-->>Worker: text、final items、removed、sections
  Worker->>Worker: 校验 Pro 权益及 final items ≤ 20（免费）
  alt 免费用户
    Worker->>Quota: reserveCopy(day, operation)
    Quota-->>Worker: lease
  end
  Worker->>Chrome: offscreen/clipboard writeText(text)
  alt 写入成功
    Chrome-->>Worker: success
    opt 免费用户
      Worker->>Quota: commitCopy(operation)
    end
    Worker-->>Popup: copied + final count
    Popup-->>User: 显示成功
  else 写入失败
    Chrome-->>Worker: failure
    opt 免费用户
      Worker->>Quota: release lease
    end
    Worker-->>Popup: error
    Popup-->>User: 显示失败，不扣次数
  end
```

## 4. 购买流程

### 4.1 插件发起购买

```mermaid
sequenceDiagram
  autonumber
  actor User as 用户
  participant Extension as Popup/Worker
  participant API as Next.js API
  participant DB as Supabase
  participant Web as 官网结账页
  participant PayPal
  User->>Extension: 选择套餐/升级
  Extension->>API: POST /api/purchases (installationId)
  API->>DB: 创建 source=extension 会话及 poll 凭证 hash
  DB-->>API: purchaseId
  API-->>Extension: 私密 pollToken + 一次性 checkout URL
  Extension->>Web: 打开含 fragment ticket 的 Pricing URL
  Web->>API: POST /api/checkout/exchange
  API->>DB: 验证并消费一次性 ticket，创建网站 Cookie 会话
  API-->>Web: 短期 checkout session
  User->>Web: 选套餐并填写购买邮箱
  Web->>API: POST /api/orders
  API->>DB: 原子预留订单/检查体验邮箱
  API->>PayPal: 创建订单（服务端金额/币种/商户）
  PayPal-->>Web: 批准付款 URL
  Web->>PayPal: 买家批准
  PayPal->>API: 返回到 payment/return
  Web->>API: POST /api/checkout/capture
  API->>PayPal: 取订单/捕获支付
  API->>DB: 核验后结算并创建唯一授权
```

**重试规则：**插件保留 `purchaseId` 和 `pollToken`；再次购买入口会先恢复原会话/订单。支付尚在确认、review、退款或撤销时不静默换单。结账订单有固定有效期；仅明确 void 且无付款时可按服务端逻辑替换 PayPal provider order。

### 4.2 官网直接购买

```mermaid
sequenceDiagram
  autonumber
  actor User as 用户
  participant Browser as 官网浏览器
  participant API as Next.js API
  participant DB as Supabase
  participant PayPal
  User->>Browser: Pricing 选择套餐
  Browser->>API: POST /api/checkout/web-session
  API->>DB: 创建 source=website 会话
  API-->>Browser: HttpOnly tc_checkout Cookie
  User->>Browser: 填购买邮箱并提交
  Browser->>API: POST /api/orders (plan,email)
  API->>DB: 校验会话/限购并创建订单
  API->>PayPal: 创建 PayPal 订单
  PayPal-->>Browser: 审批页
  User->>PayPal: 批准并付款
  PayPal-->>Browser: 回到结果页
  Browser->>API: capture/status 查询
  API->>PayPal: 核验 provider order/capture
  API->>DB: 结算订单和未绑定许可证
  API-->>Browser: paid/确认中/失败等状态
  Note over Browser,DB: 页面回跳本身不授予权限；website source 不能走 extension activate
```

### 4.3 PayPal/Webhook 与补偿

```mermaid
sequenceDiagram
  autonumber
  participant PayPal
  participant Hook as /api/paypal/webhook
  participant DB as Supabase
  participant Cron as /api/cron/reconcile-payments
  participant API as payment-event-service/settle
  PayPal->>Hook: PAYMENT.CAPTURE.* webhook
  Hook->>PayPal: verify-webhook-signature
  PayPal-->>Hook: SUCCESS/拒绝
  alt 验签成功
    Hook->>DB: 记录事件
    DB-->>API: 处理订单状态和授权（幂等）
    Hook-->>PayPal: received
  else 验签失败
    Hook-->>PayPal: 401
  end
  opt 事件失败或漏送
    Cron->>DB: 读取未处理事件
    Cron->>PayPal: 重取事件，并扫描近期事件
    PayPal-->>Cron: 事件数据
    Cron->>API: 对本环境、本地订单进行核对和应用
    API->>DB: paid/refunded/reversed 状态变更
  end
```

事件链需覆盖乱序与重复。成功 capture 才能创建权益；退款/撤销撤销授权，较旧事件不能把更终态改回。Cron 使用 CRON_SECRET；是否实际配置/启用需要部署证据。

## 5. 激活与授权生命周期

### 5.1 插件购买后的激活

```mermaid
sequenceDiagram
  autonumber
  participant Worker as Extension Worker
  participant API as Purchases API
  participant DB as Supabase
  participant Signer as Entitlement signer
  Worker->>API: POST /api/purchases/{id}/status (pollToken)
  API->>DB: 校验 purchase/poll hash，读订单状态
  DB-->>API: paid/pending/review/refunded/...
  alt paid
    Worker->>API: POST /api/purchases/{id}/activate (pollToken, installationId)
    API->>DB: activate_purchase RPC（授权/设备/首次激活事务）
    DB-->>API: license + expiry
    API->>Signer: 生成 signed entitlement
    API-->>Worker: refreshToken + signed entitlement
    Worker->>Worker: 验 Ed25519 并保存本地凭证/缓存
  else pending/review
    API-->>Worker: 状态，不发权益
  else refunded/reversed/expired
    API-->>Worker: 拒绝激活
  end
```

### 5.2 官网购买邮箱连接插件

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant Ext as Extension Worker
  participant API as Recovery API
  participant DB as Supabase
  participant PP as PayPal
  participant Mail as Resend
  participant Page as Recovery confirmation page
  User->>Ext: Activate website purchase，输入购买邮箱
  Ext->>API: 创建 recovery session (installationId)
  API->>DB: 保存 session secret hash
  API-->>Ext: recoveryId + recoverySecret
  Ext->>API: POST /api/recovery/email (purpose=activation, email)
  API->>DB: 预留 rate limit，找 paid website purchase
  API->>PP: 重新核验 capture/商户/金额
  API->>DB: issue_recovery，绑定订单和 ticket hash
  API->>Mail: 发送 activation 确认链接
  Mail-->>User: 一次性链接
  User->>Page: 打开链接并点击确认
  Page->>API: POST /api/recovery/confirm (ticket)
  API->>DB: confirm_recovery
  Page-->>User: 已确认，回到原扩展
  Ext->>API: POST /api/recovery/{id}/redeem (recoverySecret, installationId)
  API->>DB: redeem_recovery，锁定订单/许可证/设备
  DB-->>API: 新激活及原到期时间
  API-->>Ext: refreshToken + signed entitlement
```

### 5.3 有效授权刷新

```mermaid
sequenceDiagram
  participant Worker
  participant API
  participant DB
  Worker->>Worker: 验签本地 entitlement
  alt 有效且在 ≤72h 离线窗口内
    Worker-->>Worker: 按授权开放 Pro；定时刷新
  else 到刷新时机/缓存不可用
    Worker->>API: POST /api/licenses/refresh (refreshToken)
    API->>DB: 检查 license、activation、expiry、revoked
    alt 仍有效
      DB-->>API: 当前 claims
      API-->>Worker: 新签名 entitlement
    else 已过期/撤销/设备无效
      API-->>Worker: 拒绝；停止 Pro 能力
    end
  end
```

## 6. 购买/恢复失败与支持交互

### 6.1 既有购买恢复

```mermaid
flowchart TD
  A[用户点 Restore purchase] --> B{本地 refreshToken/active 存在?}
  B -->|是| C[服务端 refresh]
  C --> D{服务端仍有效?}
  D -->|是| E[更新签名权益并显示成功]
  D -->|否| F[转人工/邮箱恢复引导]
  B -->|否| G[建立本安装 recovery session]
  G --> H[输入购买邮箱]
  H --> I[限流 + 查 paid 候选 + PayPal 再核款]
  I --> J{找到可恢复且有效授权?}
  J -->|是| K[邮件发送确认链接]
  K --> L[用户点击确认]
  L --> M[原安装兑换；撤销旧 activation；expiry 不变]
  J -->|否| N[明确未找到/限流/服务错误]
  N --> O[联系人工支持]
  F --> O
```

### 6.2 管理员恢复

管理员登录受保护的 `/admin/recovery`，用支持序列号定位会话，选择订单/邮箱候选，并独立核查 PayPal 交易和买卖双方信息；预览绑定目标后签发短期单次链接。用户必须在确认页面点击后，原恢复安装凭恢复 secret 兑换。序列号、邮箱、订单号或截图单独都不是付款归属证明。关键服务端入口为 `api/admin/recovery/{preview,issue}`、`api/admin/paypal/probe`；管理员操作需要留最少非敏感审计备注。

## 7. 主要业务状态机

### 7.1 订单状态（逻辑生命周期）

```mermaid
stateDiagram-v2
  [*] --> created: 预留 checkout order
  created --> paid: capture/webhook 核验完成
  created --> review: 支付信息不完整/需人工处理
  created --> cancelled: 用户/系统关闭且未 capture
  created --> expired: checkout 到期且未 capture
  created --> failed: 明确拒付/终态未付款证据
  review --> paid: 仅允许核实原 capture 后结算（受限历史修复）
  paid --> refunded: PayPal refund 核验
  paid --> reversed: PayPal reversal 核验
  refunded --> reversed: 更高优先级撤销事实
  cancelled --> [*]
  expired --> [*]
  failed --> [*]
```

订单状态不能仅按浏览器回跳变化。`review` 不是等价于未付款；不得自动重付解决。

### 7.2 许可证/恢复状态

```mermaid
stateDiagram-v2
  [*] --> paid_unactivated: 已付款，license 尚未首次激活
  paid_unactivated --> active: 插件购买私密凭证激活
  paid_unactivated --> email_pending: 官网购买提交邮箱确认
  email_pending --> active: 确认并由申请安装兑换
  active --> active: refresh/幂等重试
  active --> expired: 套餐到期
  active --> revoked: refund/reversal/admin device transfer
  revoked --> restored: 符合恢复条件时绑定新 activation
  restored --> expired: 原套餐到期时间不变
  expired --> [*]
```

## 8. 用户可见状态与下一步

| 用户看到的状态 | 意义 | 允许的下一步 |
|---|---|---|
| Pending / confirming | PayPal 或服务端仍在确认 | 继续同一订单/稍后检查；不创建第二单 |
| Payment needs review | 有争议/资料不足，不能按普通未付处理 | 联系支持；按原 capture 核查 |
| Cancelled / expired | 未捕获且终止的订单 | 返回套餐页后重新开始新购买 |
| Paid, activate in extension | 已确认支付，许可证尚需绑定/激活 | 插件购买自动激活；官网购买走邮箱激活 |
| Restore email sent | 服务端接受申请并已尝试发送 | 查邮箱、确认，再回原扩展完成兑换 |
| No purchase found | 当前邮箱未匹配符合条件记录 | 核对购买邮箱或联系人工支持 |
| Pro expired/revoked | 服务端不再授权当前设备 | 使用有效购买/恢复流程，不依赖改本地设置 |
| Quota exhausted / over 20 tabs | 免费额度或单次数量限制 | 等 UTC 重置、减少选择或升级；预览仍可用 |

## 9. 代码追溯

| 流程 | 主要文件/接口 |
|---|---|
| Popup 复制与状态 | `popup.js`、`background.mjs`、`extension/core.mjs`、`offscreen.js` |
| 插件会话购买 | `website/src/app/api/purchases/route.ts`、`checkout/exchange`、`website/src/app/api/orders/route.ts` |
| 官网会话购买 | `website/src/app/api/checkout/web-session/route.ts`、`orders/route.ts` |
| 支付 capture/status/关闭 | `checkout/capture`、`checkout/status`、`checkout/close`、`website/src/lib/checkout*.ts` |
| Webhook/补偿 | `paypal/webhook`、`cron/reconcile-payments`、`website/src/lib/payment-events.ts` |
| 激活/刷新 | `purchases/[id]/activate`、`purchases/[id]/status`、`licenses/refresh`、`website/src/lib/server.ts` |
| 自助邮件恢复/官网激活 | `recovery/requests`、`recovery/email`、`recovery/confirm`、`recovery/[id]/redeem` |
| 管理员恢复 | `admin/recovery` 页面及 `api/admin/recovery/*`、`api/admin/paypal/probe` |
| 自动化证据索引 | [`TEST_CATALOG.md`](TEST_CATALOG.md) |

## 10. 已知流程设计待确认/待验证

- 旧安装权益迁移仍是临时策略，可能影响复制限制和 Pro 功能，应在发布前由产品确认并更新此流程图与 UI 文案。
- Sandbox/Live 远端隔离、Webhook/Cron、邮件 DNS 与送达、真实浏览器支付回跳、标签页剪贴板行为都需要部署/实机证据。
- 管理员人工操作的记录保留、审计角色和事故处理 SLA 尚未形成完整运营手册。
- 这里记录的是现代码主路径；错误码与页面文字仍应依据各接口/locale 文件按版本维护。
