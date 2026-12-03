## 下载 / Downloads

| 平台 / Platform | 架构 / Architecture | 安装包 / Installer |
| --- | --- | --- |
| macOS | Apple Silicon / arm64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.59/DiskCollie-1.0.59-arm64.dmg) |
| macOS | Intel / x64 | [DMG](https://github.com/Cailiang/disk-collie/releases/download/v1.0.59/DiskCollie-1.0.59-x64.dmg) |
| Windows | x64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.59/DiskCollie-1.0.59-x64.exe) |
| Windows | arm64 | [EXE](https://github.com/Cailiang/disk-collie/releases/download/v1.0.59/DiskCollie-1.0.59-arm64.exe) |
| Linux | x64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.59/DiskCollie-1.0.59-x86_64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.59/DiskCollie-1.0.59-amd64.deb) |
| Linux | arm64 | [AppImage](https://github.com/Cailiang/disk-collie/releases/download/v1.0.59/DiskCollie-1.0.59-arm64.AppImage) · [DEB](https://github.com/Cailiang/disk-collie/releases/download/v1.0.59/DiskCollie-1.0.59-arm64.deb) |

[SHA-256 校验和 / Checksums](https://github.com/Cailiang/disk-collie/releases/download/v1.0.59/SHA256SUMS.txt) · [官网 / Website](https://diskcollie.app)

公开发布的 macOS 安装包使用 Developer ID 签名并通过 Apple 公证。 / Public macOS installers are Developer ID signed and notarized.

## 1.0.59 更新 / What's new

- 删除“选择应用卸载”和“最近操作”入口，保留应用搜索与清理统计。
- CPU / 内存按最新数值严格排序；本地应用空间、相似照片等审阅扫描可独立并行和取消。
- 本地应用分类可展开真实文件，多选后审阅并移到废纸篓；涉及个人资料时需额外确认，应用必须退出，数据库及日志文件一起核验。
- 相似照片支持多选、忽略、对比与审阅删除，每组至少保留一张；分批扫描可以继续，图片失败数量不再混入跳过的目录。
- Remove the app-picker and Recent operations entry points; retain app search and cleanup totals.
- Sort live CPU / memory values strictly and allow independent Review center scans with scoped cancellation.
- Review actual local-app files and move explicit selections to Trash with data acknowledgement, running-app checks and snapshot validation.
- Select, ignore and remove similar photos after review, retaining one per group. Resume batches and report photo failures separately from directory access issues.

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
