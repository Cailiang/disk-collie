## 下载 / Downloads

| 平台 / Platform | 架构 / Architecture | 安装包 / Installer |
| --- | --- | --- |
| macOS | Apple Silicon / arm64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.51/DiskCollie-1.0.51-arm64.dmg) |
| macOS | Intel / x64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.51/DiskCollie-1.0.51-x64.dmg) |
| Windows | x64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.51/DiskCollie-1.0.51-x64.exe) |
| Windows | arm64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.51/DiskCollie-1.0.51-arm64.exe) |
| Linux | x64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.51/DiskCollie-1.0.51-x86_64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.51/DiskCollie-1.0.51-amd64.deb) |
| Linux | arm64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.51/DiskCollie-1.0.51-arm64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.51/DiskCollie-1.0.51-arm64.deb) |

[SHA-256 校验和 / Checksums](https://github.com/Cailiang/disk-collie/releases/download/v1.0.51/SHA256SUMS.txt) · [官网 / Website](https://diskcollie.app)

公开发布的 macOS 安装包使用 Developer ID 签名并通过 Apple 公证。 / Public macOS installers are Developer ID signed and notarized.

## 1.0.51 更新 / What's new

- 降低进程页和后台 AI 任务期间的界面开销；macOS 进程页只采集所需数据，仍每 2.5 秒刷新。
- 修复鼠标停在进程列表上时 CPU／内存数值也被冻结的问题；补充 macOS 窗口通知缺失时的后台采样暂停。
- 后台 AI 等待改为静态状态图标，减少持续动画开销。
- 避免隐藏页面与清理历史图表反复刷新，复用日期、数字格式化器和 AI 任务上下文。
- Reduce UI overhead while viewing processes or running a background AI task. On macOS, collect only process-page data while keeping the 2.5-second refresh interval.
- Keep CPU/memory readings live while interacting with the process table; hold row order only. Recover sampling pause/resume if macOS omits visibility notifications.
- Use static pending-AI indicators to avoid continuous animation overhead.
- Avoid repeated hidden-workspace and cleanup-chart updates; reuse formatters and the AI task context.

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
