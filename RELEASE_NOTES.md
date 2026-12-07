## 商店上传包 / Store upload packages

[下载 GitHub Actions 构建产物 / Download workflow artifacts](https://github.com/Cailiang/disk-collie/actions/workflows/store.yml?query=branch%3Astore%2Fmsix-1.0.63)

成功构建后下载 `DiskCollie-store-x64` 和 `DiskCollie-store-arm64`，各含 `.msix` 与 SHA-256 文件。这些未签名程序包用于 Partner Center 上传；本版本尚未公开发布。 / Successful builds provide x64 and ARM64 MSIX archives with checksums for Partner Center upload. These unsigned Store packages are not a public release or direct-install downloads.

## 1.0.64 更新 / What's new

- Preserve full 64-bit file identities when reviewing local application storage, so distinct Windows files are not accidentally deduplicated and replaced files fail cleanup validation.
- Synchronize concurrent ignore/scan tests with native request entry, and cover exclusions applied before a scan starts.
- Keep editor privacy fixtures before the scan time boundary and verify they are selectable before testing the running-editor guard.
- 本地应用空间扫描保留完整的 64 位文件标识，避免 Windows 文件被误判为重复，并在清理前准确识别已替换的文件。
- 并发忽略测试等待原生请求实际开始，补齐扫描开始前已忽略路径的覆盖，消除依赖定时器的偶发失败。
- 固定编辑器隐私测试文件的修改时间，先验证文件可选，再验证运行中编辑器的清理保护，消除 Windows 时间精度差异引起的偶发失败。

[完整更新记录 / Full changelog](https://github.com/Cailiang/disk-collie/blob/main/CHANGELOG.md)
