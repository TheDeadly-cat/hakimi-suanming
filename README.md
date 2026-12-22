# 哈基米八字

在电脑上填写出生资料，查看命盘及一年、三年或十年的走势。选择工作、收入或感情，可以对照年份、查看解读依据，把想保留的内容保存到个人档案。

## 打开电脑端试用版

在已安装的 Windows 电脑上，**双击桌面「哈基米八字试用版」**。快捷方式会启动本机服务，用 Edge 原来的用户配置（`Default`）打开 [首页](http://127.0.0.1:5202/)。直接点网页链接需要本机服务已经运行。

| 想做什么 | 从哪里进入 |
|---|---|
| 先熟悉解读 | 在首页点「先看一个例子」，打开[小林的年度解读](http://127.0.0.1:5202/example) |
| 建立第一份档案 | 在首页点「用我的出生资料」，填写并核对出生信息 |
| 重读原文 | 点顶部[我的报告](http://127.0.0.1:5202/reports)，按名字找已保存的报告。小屏幕可从底部「档案」进入 |
| 核对更新 | 点页面底部[我的](http://127.0.0.1:5202/settings)，查看「当前构建」，点「核对桌面版本」 |

核对只比较当前页面和本机服务的构建号。收到更新说明时，再与说明中的构建号核对。如果页面和桌面版不一致，请先保存手头的内容，关闭旧页面，再从桌面重新打开。阅读版本和应用版本可在「我的 → 关于哈基米八字」查看。

## 阅读和保存

在年度页点左侧年份，中间看工作、收入和感情，右侧切换专题并展开「判断依据」。同一年遇到交运时，前后两段各有自己的起止时间和依据。窄窗口点「资料与年份」展开导航，专题要点排在正文下方。

保存年度报告会保留专题原文和当时的依据。辅助说明随版本更新，不写入原文或导出文件。重开后可点「用当前版本辅助理解」，只使用这份报告留存的内容。资料不够时保留原解读。经历和后记请在关闭或刷新页面前保存。

含生活背景的新主走势报告使用展示版本 `0.2.4`，请用本版或兼容的新版重开。旧程序无法识别这类新报告，回退前请先导出并保留完整备份。旧报告保留原来的展示版本和文字。

## 资料与备份

命盘、笔记和报告留在本机浏览器中，按**浏览器用户配置和地址**分开保存。若档案突然为空，先核对 Edge 用户配置以及「我的」里显示的资料地址是否为 `http://127.0.0.1:5202`，请勿清除浏览器资料或直接恢复旧备份。

换设备、切换浏览器或回退前，从「我的 → [备份与恢复](http://127.0.0.1:5202/settings/backup)」点「生成完整备份」，把 ZIP 保存到可信位置。备份包含未加密的个人资料。「我的」显示上次完整备份的导出记录，请另行确认文件已保存、可以打开且包含最近的修改。更多操作见[完整资料管理](http://127.0.0.1:5202/settings/data)。

## 回退与历史入口

回退电脑端时，请按对应安装记录核对上一个安装包和快捷方式副本，再切换 5202 服务。点击旧快捷方式不会自动替换正在运行的新版。保留当前数据库和新增的资料、报告及复盘。

- 当前评审分支为 `codex/main-route-20261107`，见 [PR #18](https://github.com/TheDeadly-cat/hakimi-suanming/pull/18)。分支上的改动需另行安装后才会出现在电脑端。
- 5256「手机阅读内部试用」和 [5253 主走势快照](./docs/status/main-route-20261107.md) 是历史试用入口，使用独立资料区，地址可能已停用。
- 早期的 0.22 包外启动适配、0.21.1 固定包及回退步骤见 [0.22 安装说明](./LOCAL-READING-022-INSTALL.txt)、[开发记录](./docs/status/reading-trial-022-evidence-topics-20261024.md)及[早期安装记录](./docs/status/mobile-reading-current.md)。5188、5189、f043 等旧入口和原 README 见[本地入口历史索引](./docs/status/local-entry-history-20261024.md)。

工程检查无法验证命理解读或事件预测在现实中的有效性。

## 开发说明

开发环境需要 Node.js `24.16.0`、npm `11.13.0`：

```powershell
npm ci
npm run dev
```

开发地址默认 `http://127.0.0.1:5173`，与日常 5202 资料空间分开。开发候选、已安装应用和原保存报告分别保留。技术路线、专项命令和旧文档清单可从 [历史索引](./docs/status/local-entry-history-20261024.md) 追溯。

在本地 Edge 复核新手流程、小屏重排与键盘操作：

```powershell
npx playwright test --config apps/web/playwright.config.ts novice-reading.spec.ts accessibility.spec.ts accessibility-reflow-forced-colors.spec.ts
```

以下保留已有的构建与准入状态区块，供机器校验及开发查阅；它不替代上方本机安装身份。

<!-- CURRENT_STATUS_ENTRYPOINT_V1_BEGIN -->
## 当前发布状态入口

普通 Web/PWA 构建固定为 `legacy-v13 / targetSchema 13 / migrationId null`。Schema 16 仅是独立输出目录中的工程候选，不是默认版本，也没有公开发布授权。当前产品定位是本地优先研究工具和工程预览；工程哈希、迁移矩阵或 Release Evidence 均不代表命理专家真值。

唯一机器 current 源是 [canonical current-index](./content/system-admission/current-index.v1.json)，人工可读入口是由它精确生成的 [current-index 状态投影](./docs/status/current-index-summary.md)。完整的多版本历史由独立的 [history checkpoint](./content/system-admission/history-checkpoint.v5.json) 校验；普通 current 读取只绑定该检查点身份、版本族名称清单和每族当前端点，不把更旧历史字节装入 current 结果。[当前发布状态历史长账](./docs/status/current-release-status.md) 仅保留历史叙述，不再构成 current 或授权来源；发布边界另见 [Web v1 发布章程](./docs/Web-v1发布章程与兼容范围-v0.1-2026-08-21.md)、[发布代际台账](./docs/release/release-generation-history.json) 和 [发布回滚手册](./docs/release/web-v1-release-and-rollback-runbook.md)。在所有者确认许可证策略前，本项目明确保留全部权利，不声称是开源项目。
<!-- CURRENT_STATUS_ENTRYPOINT_V1_END -->
