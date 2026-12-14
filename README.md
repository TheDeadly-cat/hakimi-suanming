# 哈基米八字

在手机界面填写出生资料，查看当前人物的命局和三年、十年走势。可以按年份看事业、收入或感情，也可以把选中的走势保存到个人档案。

| 要打开的版本 | 从哪里进入 |
|---|---|
| 日常使用版 | 这台电脑桌面的「哈基米八字试用版」，使用原有资料区 [5202](http://127.0.0.1:5202/) |
| 最新内部试用版 · 本轮产品评审 | 双击「手机阅读内部试用」目录里的「打开最新版.cmd」，或使用试用包里的「打开本轮试用.cmd」，进入 [手机阅读版 5256](http://127.0.0.1:5256/)。在「我的 → 关于」核对实际运行版本。该地址使用独立资料区。 |
| 开发与历史版本 | 评审分支 `codex/main-route-20261107` 和 [PR #18](https://github.com/TheDeadly-cat/hakimi-suanming/pull/18)；此前的 [5253 主走势快照交付](./docs/status/main-route-20261107.md)、[早期候选与日常安装记录](./docs/status/mobile-reading-current.md) |

首次试用从「首页」建立档案。看完今年某个领域后，用「返回刚才的综合走势」回到原范围，选择「保存这条主走势」。下次从「档案」点人名，打开「已保存的报告」。

## 如何打开原日常安装

双击桌面的「哈基米八字试用版」。本机快捷方式使用包外启动适配 `%USERPROFILE%\HakimiBaziWorkbenchCandidates\reading-022-entry\695fb91e98d6\launch.ps1`，校验固定包后，在原 Edge「用户配置 1」（实际配置目录为 `Default`）打开 5202 地址。这个包外入口已在本机验证，不代表所有 Windows 环境均已验证；包内通用入口不会固定 Edge 配置。安装与回退的技术说明见 [0.22 安装说明](./LOCAL-READING-022-INSTALL.txt)。

## 资料在哪里

命盘、笔记和保存报告留在本机浏览器资料库，按**浏览器用户配置和地址**区分，不在源码目录里，也不会自动跨浏览器共享。在 [数据管理页](http://127.0.0.1:5202/settings/data) 导出完整 ZIP 备份，并保留下载的原文件。看到空案例库时，先核对浏览器配置和 5202 地址。

## 如何回退

原 0.21.1 固定包（构建 `7c1ae0cea354`）、启用前的快捷方式副本和完整资料备份已保留作回退。需要回退时，先保留最新资料备份，再按 [回退说明](./LOCAL-READING-022-INSTALL.txt) 核对并受控切换 5202 服务；点击旧快捷方式不会自动替换正在运行的新版。回退应用不等于恢复旧数据库，不能覆盖后来新增的资料、报告或复盘。

旧 5188、5189、f043 等入口和原 README 已移到 [本地入口历史索引](./docs/status/local-entry-history-20261024.md)。它们是历史记录，不是当前启动指引。0.22 的功能及早期验证见 [开发记录](./docs/status/reading-trial-022-evidence-topics-20261024.md)，其中阶段性的安装状态以上述本机启用说明为准。工程检查不等于命理解读或事件预测已得到现实验证。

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
