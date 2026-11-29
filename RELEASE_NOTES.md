## 下载 / Downloads

- **1.0.45 本地 macOS Intel 安装包 / Local macOS Intel installer:** [DiskCollie-1.0.45-x64.dmg](release/DiskCollie-1.0.45-x64.dmg)。使用 Developer ID 签名，未公证。 / Developer ID signed, not notarized.
- **公开版本 / Public release:** [GitHub 最新正式版 / Latest public release](https://github.com/Cailiang/disk-collie/releases/latest)，提供 macOS、Windows 和 Linux 安装包。 / Installers for macOS, Windows and Linux.
- **官网 / Website:** [diskcollie.app](https://diskcollie.app)

## 1.0.45 更新 / What's new

- 修复登录项目返回 null 或异常路径时整次启动项扫描失败；无法解析的记录保留为只读，其他结果正常显示。
- macOS 12 及更早版本跳过新版后台项目目录及对应授权，显示兼容性说明，并打开旧版登录项设置。
- 补充原生缺失值、读取不完整、系统版本差异及四种窗口尺寸验证。
- Keep startup scans working when login items have null or unreadable paths; preserve unresolved read-only records and other readable sources.
- Skip the newer background catalog and its authorization on macOS 12 and earlier, explain coverage and open legacy login settings.
- Verify missing native values, incomplete enumeration, OS versions and four UI viewports.

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
