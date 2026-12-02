## 下载 / Downloads

| 平台 / Platform | 架构 / Architecture | 安装包 / Installer |
| --- | --- | --- |
| macOS | Apple Silicon / arm64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.55/DiskCollie-1.0.55-arm64.dmg) |
| macOS | Intel / x64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.55/DiskCollie-1.0.55-x64.dmg) |
| Windows | x64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.55/DiskCollie-1.0.55-x64.exe) |
| Windows | arm64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.55/DiskCollie-1.0.55-arm64.exe) |
| Linux | x64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.55/DiskCollie-1.0.55-x86_64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.55/DiskCollie-1.0.55-amd64.deb) |
| Linux | arm64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.55/DiskCollie-1.0.55-arm64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.55/DiskCollie-1.0.55-arm64.deb) |

[SHA-256 校验和 / Checksums](https://github.com/Cailiang/disk-collie/releases/download/v1.0.55/SHA256SUMS.txt) · [官网 / Website](https://diskcollie.app)

公开发布的 macOS 安装包使用 Developer ID 签名并通过 Apple 公证。 / Public macOS installers are Developer ID signed and notarized.

## 1.0.55 更新 / What's new

- 新安装跟随系统语言，保留已有语言设置；日语启动屏和字体正确显示。
- 补齐模型列表、凭据存储、应用更新与导入名称的本地化，修复日语追问与系统菜单识别。
- 修复大文件重新扫描时切换筛选条件出现旧索引错误的问题。
- Fresh installs follow supported system languages while preserving existing choices; localize the startup screen and Japanese fonts.
- Localize discovery, credential and update errors and imported names; support Japanese follow-up references and system menus.
- Prevent stale-index errors when changing large-file filters during a rescan.

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
