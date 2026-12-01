## 下载 / Downloads

| 平台 / Platform | 架构 / Architecture | 安装包 / Installer |
| --- | --- | --- |
| macOS | Apple Silicon / arm64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-arm64.dmg) |
| macOS | Intel / x64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-x64.dmg) |
| Windows | x64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-x64.exe) |
| Windows | arm64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-arm64.exe) |
| Linux | x64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-x86_64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-amd64.deb) |
| Linux | arm64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-arm64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/DiskCollie-1.0.53-arm64.deb) |

[SHA-256 校验和 / Checksums](https://github.com/Cailiang/disk-collie/releases/download/v1.0.53/SHA256SUMS.txt) · [官网 / Website](https://diskcollie.app)

公开发布的 macOS 安装包使用 Developer ID 签名并通过 Apple 公证。 / Public macOS installers are Developer ID signed and notarized.

## 1.0.53 更新 / What's new

- 修复 Safari 等应用因后台扩展而被误判为运行中，同时保留真实主程序和工作进程的清理保护。
- 修复切换语言后跳过首次终端扫描的问题；未扫描或扫描失败时显示真实状态，并提供扫描／重试操作。
- 保护删除边界和编辑器未保存数据，加固应用更新签名、系统凭据存储、手动 AI 导入和 Electron 安全边界。
- 改善硬链接计量、索引更新和后台任务开销，升级 Electron 及安全依赖。
- Correct false running-app detection caused by macOS background extensions while retaining protection for main and worker processes.
- Restore the first terminal scan after changing language; show accurate unscanned and failed states with scan/retry actions.

- Protect deletion boundaries and unsaved editor data; harden update signatures, system credential storage, explicit AI import and Electron security boundaries.
- Improve hard-link measurement, index updates and background task overhead; upgrade Electron and security dependencies.

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
