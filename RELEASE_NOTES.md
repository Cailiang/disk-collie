## 商店上传包 / Store upload packages

[下载 GitHub Actions 构建产物 / Download workflow artifacts](https://github.com/Cailiang/disk-collie/actions/workflows/store.yml?query=branch%3Astore%2Fmsix-1.0.63)

成功构建后下载 `DiskCollie-store-x64` 和 `DiskCollie-store-arm64`，各含 `.msix` 与 SHA-256 文件。这些未签名程序包用于 Partner Center 上传；本版本尚未公开发布。 / Successful builds provide x64 and ARM64 MSIX archives with checksums for Partner Center upload. These unsigned Store packages are not a public release or direct-install downloads.

## 1.0.66 更新 / What's new

- Statically link the Windows scanner C runtime so scanning does not depend on a separately installed Visual C++ Redistributable.
- Inspect runtime DLL imports and run scan/duplicate smoke tests against the scanner extracted from each MSIX archive.
- Preserve a bounded local report with native engine exit codes and final diagnostics when the scanner stops unexpectedly.
- Windows 扫描引擎静态链接 C 运行库，消除对用户预装 Visual C++ 运行库的依赖。
- 对每个 MSIX 中实际打包的引擎检查 DLL 依赖，并执行扫描与重复文件冒烟测试。
- 引擎异常退出时保留有大小限制的本地诊断报告，记录退出码和最后的诊断信息。

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
