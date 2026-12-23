# Tab Copier

Tab Copier 是 Chrome MV3 扩展，可将选定标签页的标题和 URL 整理成可粘贴文本。仓库还包含独立 Next.js 官网/购买服务和沙盒构建工具。

## 当前状态

先读 [项目现状基线](docs/CURRENT_STATE.md)。根目录 manifest 是 localhost/Sandbox 开发配置，`dist/` 是旧产物；都不能直接视为商店发布包。代码包含 Sandbox/Live 支付能力，但源码和本地测试不证明远程部署、PayPal 交易、数据库迁移或正式收费已完成。

主要文档入口：

- [需求基线](docs/REQUIREMENTS_BASELINE.md)
- [功能目录](docs/FEATURE_CATALOG.md)
- [业务流程与交互时序图](docs/BUSINESS_FLOWS.md)
- [开发指南](docs/DEVELOPMENT_GUIDE.md)
- [测试覆盖目录](docs/TEST_CATALOG.md)
- [1.3 历史设计与操作材料](docs/1.3/)

## 扩展功能

- 复制当前标签页、当前窗口、全部窗口或标签组；搜索、预览、单项/批量选择。
- Markdown、标题+URL、URL、HTML 输出；可选组结构、跟踪参数清理、去重。
- 免费额度每天 3 次且每次最多 20 个最终输出标签；Pro 不限次数和数量。
- 键盘快捷键默认 Alt+Shift+C；支持上下文菜单复制。
- 12 个内置界面语言。标签标题、URL、筛选词和复制内容不应进入分析事件；匿名事件发送至 Mixpanel。

## 开发

扩展用 Chrome 加载根目录进行本地开发（manifest 里的 API 默认 localhost:3000）。沙盒包在仓库根目录运行：

```powershell
node scripts/build-extension.mjs --api-base https://YOUR-SANDBOX.vercel.app --public-key website/sandbox-public-key.pem
```

网站开发和环境配置见 [website/README.md](website/README.md) 与 [开发指南](docs/DEVELOPMENT_GUIDE.md)。不要将服务端密钥、PayPal secret、私钥或恢复 token 放入扩展。

## 测试

自动化测试资产在 `website/tests/`，运行命令和覆盖/缺口说明见 [测试覆盖目录](docs/TEST_CATALOG.md)。本 README 不把历史测试结果当作本次执行结果。

## 隐私

扩展在本地处理标签数据，另发送不含标签数据的匿名使用事件。网站购买/恢复处理购买邮箱、订单和授权；支付、数据存储与邮件服务需按实际部署说明。详见根目录 [privacy.html](privacy.html) 和网站 Privacy 页面。

## License

MIT，见 [LICENSE](LICENSE)。
