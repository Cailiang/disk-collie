## 下载 / Downloads

| 平台 / Platform | 架构 / Architecture | 安装包 / Installer |
| --- | --- | --- |
| macOS | Apple Silicon / arm64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.43/DiskCollie-1.0.43-arm64.dmg) |
| macOS | Intel / x64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.43/DiskCollie-1.0.43-x64.dmg) |
| Windows | x64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.43/DiskCollie-1.0.43-x64.exe) |
| Windows | arm64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.43/DiskCollie-1.0.43-arm64.exe) |
| Linux | x64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.43/DiskCollie-1.0.43-x86_64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.43/DiskCollie-1.0.43-amd64.deb) |
| Linux | arm64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.43/DiskCollie-1.0.43-arm64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.43/DiskCollie-1.0.43-arm64.deb) |

[SHA-256 校验和 / Checksums](https://github.com/Cailiang/disk-collie/releases/download/v1.0.43/SHA256SUMS.txt)

macOS 安装包已使用 Developer ID 签名并通过 Apple 公证。 / macOS installers are Developer ID signed and notarized.

## 1.0.43 更新 / What's new

- 设置页供应商配置整体上移，移除重复留白，改善窄窗口布局与滚动。
- 更新入口显示“重启更新”，先确认再安装，并明确关闭后自动重新打开。
- 启动项扫描授权写明 DiskCollie 的只读用途，取消后仍显示其他扫描结果。
- 修复 Responses 网关工具回传失败，连接测试与实际 AI 功能共用修复；错误提示显示 HTTP 原因。
- Move provider settings closer to the top and improve scrolling across window sizes.
- Show a restart-and-update action, confirmation and immediate installation feedback.
- Explain read-only startup scan authorization and preserve other results after cancellation.
- Fix Responses gateway tool round trips across connection tests and AI tasks, with readable HTTP errors.

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
