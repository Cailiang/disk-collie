## 下载 / Downloads

| 平台 / Platform | 架构 / Architecture | 安装包 / Installer |
| --- | --- | --- |
| macOS | Apple Silicon / arm64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.45/DiskCollie-1.0.45-arm64.dmg) |
| macOS | Intel / x64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.45/DiskCollie-1.0.45-x64.dmg) |
| Windows | x64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.45/DiskCollie-1.0.45-x64.exe) |
| Windows | arm64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.45/DiskCollie-1.0.45-arm64.exe) |
| Linux | x64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.45/DiskCollie-1.0.45-x86_64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.45/DiskCollie-1.0.45-amd64.deb) |
| Linux | arm64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.45/DiskCollie-1.0.45-arm64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.45/DiskCollie-1.0.45-arm64.deb) |

[SHA-256 校验和 / Checksums](https://github.com/Cailiang/disk-collie/releases/download/v1.0.45/SHA256SUMS.txt) · [官网 / Website](https://diskcollie.app)

macOS 安装包已使用 Developer ID 签名并通过 Apple 公证。 / macOS installers are Developer ID signed and notarized.

## 1.0.45 更新 / What's new

- 修复启动项返回 null 或异常路径时整次扫描失败；异常记录保持只读，其他结果正常显示。
- 完善 macOS 12 及更早版本的启动项兼容处理，跳过新版后台目录授权并打开旧版登录项设置。
- 修复 du-dp-openai 等网关在工具调用后提示消息条目不存在的问题；仓库主页加入官网入口。
- Keep startup scans working when login items have null or unreadable paths, preserving read-only records and other results.
- Improve startup compatibility on macOS 12 and earlier, skipping unsupported background authorization and opening legacy login settings.
- Fix missing message items after tool calls on du-dp-openai and other gateways, and add the official website to the repository introduction.

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
