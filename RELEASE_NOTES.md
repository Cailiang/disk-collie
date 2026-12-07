## 商店上传包 / Store upload packages

[下载 GitHub Actions 构建产物 / Download workflow artifacts](https://github.com/Cailiang/disk-collie/actions/workflows/store.yml?query=branch%3Astore%2Fmsix-1.0.63)

成功构建后下载 `DiskCollie-store-x64` 和 `DiskCollie-store-arm64`，各含 `.msix` 与 SHA-256 文件。这些未签名程序包用于 Partner Center 上传；本版本尚未公开发布。 / Successful builds provide x64 and ARM64 MSIX archives with checksums for Partner Center upload. These unsigned Store packages are not a public release or direct-install downloads.

## 1.0.65 更新 / What's new

- Use the reserved Microsoft Store name DiskCleanCollie for the MSIX package, Windows application label and startup task.
- Verify all three display names in built packages to catch Store name mismatches before upload.
- MSIX 程序包、Windows 应用显示名和启动任务统一使用已预留的商店名称 DiskCleanCollie，修复上传时的名称校验错误。
- 构建产物新增三处显示名称校验，防止再次使用未预留的名称。

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
