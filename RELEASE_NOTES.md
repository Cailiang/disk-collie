## 下载 / Downloads

| 平台 / Platform | 架构 / Architecture | 安装包 / Installer |
| --- | --- | --- |
| macOS | Apple Silicon / arm64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.57/DiskCollie-1.0.57-arm64.dmg) |
| macOS | Intel / x64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.57/DiskCollie-1.0.57-x64.dmg) |
| Windows | x64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.57/DiskCollie-1.0.57-x64.exe) |
| Windows | arm64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.57/DiskCollie-1.0.57-arm64.exe) |
| Linux | x64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.57/DiskCollie-1.0.57-x86_64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.57/DiskCollie-1.0.57-amd64.deb) |
| Linux | arm64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.57/DiskCollie-1.0.57-arm64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.57/DiskCollie-1.0.57-arm64.deb) |

[SHA-256 校验和 / Checksums](https://github.com/Cailiang/disk-collie/releases/download/v1.0.57/SHA256SUMS.txt) · [官网 / Website](https://diskcollie.app)

公开发布的 macOS 安装包使用 Developer ID 签名并通过 Apple 公证。 / Public macOS installers are Developer ID signed and notarized.

## 1.0.57 更新 / What's new

- 修复 macOS 登录项较多时因读取超时而提示“启动项操作未完成”的问题。
- 无关的失效登录项不再阻止正常项目的操作核验，保留歧义条目的安全保护。
- Prevent macOS startup actions timing out on larger login item lists.
- Verify readable login changes despite unrelated broken aliases, preserving ambiguity guards.

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
