## 下载 / Downloads

| 平台 / Platform | 架构 / Architecture | 安装包 / Installer |
| --- | --- | --- |
| macOS | Apple Silicon / arm64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.46/DiskCollie-1.0.46-arm64.dmg) |
| macOS | Intel / x64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.46/DiskCollie-1.0.46-x64.dmg) |
| Windows | x64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.46/DiskCollie-1.0.46-x64.exe) |
| Windows | arm64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.46/DiskCollie-1.0.46-arm64.exe) |
| Linux | x64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.46/DiskCollie-1.0.46-x86_64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.46/DiskCollie-1.0.46-amd64.deb) |
| Linux | arm64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.46/DiskCollie-1.0.46-arm64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.46/DiskCollie-1.0.46-arm64.deb) |

[SHA-256 校验和 / Checksums](https://github.com/Cailiang/disk-collie/releases/download/v1.0.46/SHA256SUMS.txt) · [官网 / Website](https://diskcollie.app)

macOS 安装包已使用 Developer ID 签名并通过 Apple 公证。 / macOS installers are Developer ID signed and notarized.

## 1.0.46 更新 / What's new

- 重启更新入口改为紧凑单行图标；下载和系统准备均在后台完成，准备好后才提示重启，退出或重启时自动安装。
- 修复 macOS 卸载应用误报诊断报告权限的问题，必要时说明用途并请求管理员授权，核验完整应用已移入废纸篓。
- 应用未移除时保留所选配置文件，失败结果显示错误图标和明确原因。
- Use a compact restart icon and prepare updates in the background before offering a restart; prepared updates install on quit or restart.
- Recover from misleading macOS Trash permission errors with a verified whole-app move and explained authorization when needed.
- Preserve selected settings when the application cannot move, and display a clear failure icon and reason.

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
