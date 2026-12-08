# Changelog / 更新记录

All notable changes to DiskCollie are documented here in English and Simplified Chinese.

DiskCollie 的重要变更会在这里使用英文和简体中文同步记录。

## 1.0.66 - 2026-12-08

- Statically link the Windows scanner C runtime so scanning does not depend on a separately installed Visual C++ Redistributable.
- Inspect runtime DLL imports and run scan/duplicate smoke tests against the scanner extracted from each MSIX archive.
- Preserve a bounded local report with native engine exit codes and final diagnostics when the scanner stops unexpectedly.
- Windows 扫描引擎静态链接 C 运行库，消除对用户预装 Visual C++ 运行库的依赖。
- 对每个 MSIX 中实际打包的引擎检查 DLL 依赖，并执行扫描与重复文件冒烟测试。
- 引擎异常退出时保留有大小限制的本地诊断报告，记录退出码和最后的诊断信息。

## 1.0.65 - 2026-12-07

- Use the reserved Microsoft Store name DiskCleanCollie for the MSIX package, Windows application label and startup task.
- Verify all three display names in built packages to catch Store name mismatches before upload.
- MSIX 程序包、Windows 应用显示名和启动任务统一使用已预留的商店名称 DiskCleanCollie，修复上传时的名称校验错误。
- 构建产物新增三处显示名称校验，防止再次使用未预留的名称。

## 1.0.64 - 2026-12-07

- Preserve full 64-bit file identities when reviewing local application storage, so distinct Windows files are not accidentally deduplicated and replaced files fail cleanup validation.
- Synchronize concurrent ignore/scan tests with native request entry, and cover exclusions applied before a scan starts.
- Keep editor privacy fixtures before the scan time boundary and verify they are selectable before testing the running-editor guard.
- 本地应用空间扫描保留完整的 64 位文件标识，避免 Windows 文件被误判为重复，并在清理前准确识别已替换的文件。
- 并发忽略测试等待原生请求实际开始，补齐扫描开始前已忽略路径的覆盖，消除依赖定时器的偶发失败。
- 固定编辑器隐私测试文件的修改时间，先验证文件可选，再验证运行中编辑器的清理保护，消除 Windows 时间精度差异引起的偶发失败。

## 1.0.63 - 2026-12-07

- Configure the confirmed Microsoft Store package identity for cailiang.DiskCleanCollie.
- Build x64 and ARM64 Store upload packages from store branches without manually re-entering publisher details.
- 接入已确认的 Microsoft Store 包标识 cailiang.DiskCleanCollie。
- 商店分支自动构建 x64、ARM64 上传包，无需重复填写发布者信息。

## 1.0.62 - 2026-12-07

- Add a separate Microsoft Store MSIX build for x64 and ARM64 with validated Partner Center identity and package checks.
- Store installations use Microsoft Store updates and Windows startup settings; direct-download installers keep their existing update flow.
- 新增 x64、ARM64 的 Microsoft Store MSIX 构建入口，校验商店身份和包内容。
- 商店安装版通过 Microsoft Store 更新，在 Windows 设置中管理登录启动；官网下载版沿用现有更新方式。

## 1.0.61 - 2026-12-03

- Add “Ignore containing folder…” to large-file, duplicate and space-explorer result menus. Choose the immediate parent or a higher ancestor by its full path.
- Apply folder exclusions to current results and future scans, preserve source files, and restore scanning from Settings. Keep scan, volume and network-share roots out of the picker.
- 大文件、重复文件和空间分析结果增加“忽略所在目录…”入口，可按完整路径选择上一级、上上级或更高层目录。
- 目录忽略立即同步已有结果并持续作用于后续扫描，保留原文件，可在设置中恢复；不允许忽略整个扫描根目录、卷或网络共享根目录。

## 1.0.60 - 2026-12-03

- Group local-app attachments by images, videos, audio, documents, archives and temporary files; whole-type selection includes unloaded pages.
- Protect databases and their logs, .dat/.bin, account settings and unrecognized files from cleanup; keep their occupied-space totals visible.
- Show related app running status before cleanup with an explicit recheck and preserved selection.
- Add hover and keyboard-focus tooltips to Review center icon actions, including photo comparison dialogs.
- 本地应用文件按类型分组，支持跨分页全选；数据库及日志、.dat/.bin、账户配置和未知文件只统计占用，不参与清理。
- 提前显示相关应用运行状态，退出后可重新检查并继续原有选择；审阅中心及照片对比按钮补齐悬停和键盘提示。

## 1.0.59 - 2026-12-03

- Remove the app-picker uninstall shortcut and Recent operations page; keep app search and cleanup totals.
- Keep process CPU/memory sorting strict as live readings change, including pointer and keyboard interaction.
- Allow independent Review center scans with separate progress and cancellation.
- Add category-specific local-app file lists, file selection, exact reveal and reviewed Trash. Require closed apps, explicit acknowledgement for personal data, complete SQLite families and unchanged file snapshots.
- Add similar-photo multi-selection, ignore and reviewed Trash with one retained image per group. Continue bounded scans from their saved cursor, compare across batches and report image-only failures separately from directory access errors.
- 删除“选择应用卸载”和“最近操作”入口；修正进程实时排序，审阅中心各扫描可并行。
- 本地应用分类可查看真实文件、逐项定位和批量移到废纸篓；个人资料需额外确认，退出应用并校验数据库文件组及文件变化。
- 相似照片支持多选、忽略、审阅删除与断点继续扫描；修正把跳过目录混入“未处理图片”的统计。

## 1.0.58 - 2026-12-03

- Add Review center: session-local pending files across scan locations, a developer/AI review list, read-only local app storage categories, similar-photo previews, and recent operations with explicit Trash/permanent-cleanup records.
- Choose folders or volumes and rescan the current folder; lower duplicate search to 8 KiB and add newest/oldest/shortest-path survivor policies. Add a macOS app-picker shortcut to reviewed uninstall.
- Verify pending snapshots before the whole batch and again before moving each item; preserve duplicate survivor verification, protected app data, active tools, settings and sessions. Recover trashed items through the operating system, without promising recovery after Trash is emptied.
- Compare bounded JPEG/PNG fingerprints and preview pairs locally in the native worker, including EXIF orientation. Similarity never selects or deletes photos automatically. Add three-language, four-viewport and real-file regression coverage.
- 新增审阅中心：跨扫描范围的本次运行待处理清单、开发者／AI 审阅、本地应用空间只读分类、相似照片预览，以及区分废纸篓和永久清理的最近操作记录。
- 可选择目录或卷、仅重扫当前文件夹；查重最低支持 8 KiB，增加按修改时间和路径长度保留副本；macOS 可直接选择应用进入卸载审阅。
- 整批处理前及逐项移动前复核快照，继续保护重复文件保留副本、应用资料、运行中的工具、设置与会话；通过系统废纸篓恢复文件，不承诺恢复已清空或永久删除的内容。
- 原生进程有界比较 JPEG／PNG 指纹并提供本地并排预览，支持 EXIF 方向；相似图片不自动勾选或删除，补齐三语、四视口与真实文件回归。

## 1.0.57 - 2026-12-02

- Read macOS login item properties in one native call per item and allow 30 seconds for System Events, preventing startup actions from failing against larger login lists.
- Verify readable login changes despite unrelated broken aliases, while blocking ambiguous same-name or unidentified records; retain native-property fallback coverage.
- 合并 macOS 登录项属性读取并将系统调用超时调整为 30 秒，修复登录项较多时操作超时并提示“启动项操作未完成”的问题。
- 不再让无关的失效登录项阻止操作核验；同名失效项或无法识别的条目仍安全阻止核验，并增加回归覆盖。

## 1.0.56 - 2026-12-02

- Initialize Chinese smoke and performance profiles explicitly, fixing verification on English and Japanese systems without changing first-install language detection.
- Read current language and theme before rendering on every window reload, with a restricted bootstrap IPC and regression coverage for trusted senders and startup text.
- 中文冒烟及性能测试显式设置测试语言，修复英文、日文系统上的自动化验证失败。
- 每次窗口重载前读取当前语言及主题，避免启动屏短暂恢复旧设置；增加 IPC 来源校验和真实重载回归。

## 1.0.55 - 2026-12-02

- Follow supported system languages on a fresh install, preserving saved and migrated choices; localize the boot screen and use Japanese font fallbacks.
- Localize model discovery, secure credential storage and Sparkle errors, plus imported AI configuration names; retain focus for Japanese follow-up questions and recognize Japanese macOS menu labels.
- Pause large-file filter queries while replacing the scan index, preventing stale-index errors during a rescan.
- 新安装根据系统语言选择日语、中文或英文，保留已有设置；启动屏与字体同步适配日语。
- 补齐模型列表、凭据存储、应用更新及导入名称的翻译，修复日语追问焦点、缓存图标与 macOS 菜单匹配。
- 重新扫描期间暂停旧索引的筛选请求，避免切换大文件筛选条件时弹出扫描已变化错误。

## 1.0.54 - 2026-12-01

### Added / 新增

- Add Japanese (日本語) in Settings, covering navigation, cleanup confirmations, privacy, applications, startup items, terminal diagnostics, errors and optional AI explanations.
- Preserve Japanese settings and task languages across restarts; read Japanese macOS application names and include Japanese Electron runtime resources.
- Add Japanese language-switch, first-scan, persistence, AI instruction and four-viewport UI regression coverage.
- 设置新增日语（日本語），覆盖导航、清理确认、隐私、应用、启动项、终端诊断、错误提示与可选 AI 解读。
- 重启后保留日语设置与任务语言，读取 macOS 应用日语名称，并打包日语 Electron 运行时资源。
- 增加日语切换、首次扫描、持久化、AI 回答语言与四视口界面回归验证。

## 1.0.53 - 2026-12-01

### English

- Ignore independently running macOS app extensions and XPC services when checking whether an application is open; retain protection for main executables and Chromium/Electron workers.
- Preserve the first terminal scan after changing language. Show explicit unscanned and failed states, with scan/retry actions, instead of claiming an empty scan result.
- Add process-matching, privacy-plan and language/terminal interaction regressions.

### 简体中文

- 判断应用是否运行时，排除 macOS 独立后台扩展和 XPC 服务；保留主程序及 Chromium／Electron 工作进程的保护。
- 切换语言后首次进入终端优化仍会自动扫描；未扫描和失败时显示明确状态及扫描／重试操作，不再展示虚假的空结果。
- 增加进程匹配、隐私清理计划和语言切换／终端扫描交互回归验证。

## 1.0.52 - 2026-12-01

### English

- Remove legacy disk-browser deletion and its administrator fallback; keep directory removal behind the current storage review.
- Exclude unsaved editor backups from privacy cleanup, block cleanup while the owning application runs, and match browser executables without substring collisions.
- Require HTTPS redirects and verified Developer ID identity for direct Sparkle updates; reject ad-hoc identities, missing versions and helpers outside the target app.
- Import local AI credentials only from Settings, reject credential-bearing redirects, and migrate the master key to system credential storage without changing saved provider keys.
- Enforce a single application instance, trusted renderer IPC/navigation and exclusive maintenance batches; keep storage mutations separate from scans and protect Electron siblings and desktop processes on Windows/Linux.
- Correct hard-link measurement and update removed index branches without rebuilding every path. Bound transient AI/icon caches, subscribe actions by task and load browser demo data separately.
- Avoid unrequested scans when changing language, update document language, simplify tooltips and omit unsupported reasoning-model temperatures.
- Upgrade Electron and build/test dependencies, include Electron in runtime auditing, and add regression coverage for security boundaries and credential migration.

### 简体中文

- 移除旧磁盘浏览删除接口及其管理员提权回退，目录删除统一经过当前空间探索的审阅流程。
- 隐私清理排除编辑器未保存备份，检查所属应用运行状态；浏览器按可执行文件身份匹配，避免 Safari、Arc、Yandex 误判。
- Sparkle 直接更新限制 HTTPS 跳转并校验 Developer ID 身份；拒绝临时签名、缺失版本及应用目录之外的更新器。
- 本机 AI 配置改为从设置页手动导入，禁止携带凭据跨站跳转；主密钥迁移到系统凭据存储，保留已有供应商密钥。
- 加入单实例锁、渲染页面 IPC／导航校验和维护动作互斥；存储修改与扫描互斥，Windows／Linux 保护 Electron 同级子进程及桌面关键进程。
- 修复硬链接体积统计，删除后仅更新相关索引分支；限制 AI／图标临时缓存，按任务订阅按钮状态，单独加载浏览器演示数据。
- 切换语言不再无故触发扫描，同步文档语言、简化提示气泡，并为推理模型省略不受支持的温度参数。
- 升级 Electron 和构建／测试依赖，将 Electron 纳入运行时审计，增加安全边界与凭据迁移回归覆盖。

## 1.0.51 - 2026-12-01

### English

- Sample only CPU, memory and processes on the macOS process page, avoiding repeated disk, network, GPU, battery and thermal subprocesses while keeping the 2.5-second refresh interval.
- Isolate home/process snapshots, memoize retained workspaces and stabilize the AI task context so live sampling does not refresh hidden charts or unrelated task controls.
- Recover sampling pause/resume when macOS omits native show/hide events; check visibility flags without collecting system metrics.
- Use static waiting indicators for pending AI tasks, updating task state without continuous animation.
- Keep CPU/memory readings live while the pointer or keyboard focus holds process row positions; remove absent processes instead of retaining stale samples.
- Reuse date and number formatters, and keep cleanup charts independent of live CPU updates.
- Add packaged Electron measurements for live processes, one background AI explanation, unread results, paused refresh and hidden windows using a local mock provider.

### 简体中文

- macOS 进程页只采集 CPU、内存和进程，避免反复启动磁盘、网络、GPU、电池与温度采样子进程，保持 2.5 秒刷新间隔。
- 分离首页与进程数据、复用已访问工作区及 AI 任务上下文，避免实时采样带动隐藏图表和无关任务按钮刷新。
- macOS 缺失窗口显示／隐藏通知时，通过轻量可见状态检查恢复采样暂停／继续；该检查不采集系统指标。
- 后台 AI 等待状态改为静态图标，状态持续更新，避免等待模型时不断绘制转圈动画。
- 鼠标或键盘操作进程列表时只固定行顺序，CPU／内存数值继续刷新；离开当前采样的进程不再保留旧数值。
- 复用日期与数字格式化器，让清理历史图表不再跟着 CPU 数据更新。
- 增加真实安装包的进程刷新、单个后台 AI 解读、未读结果、暂停刷新与隐藏窗口测量，使用本机模拟供应商。

## 1.0.50 - 2026-12-01

### English

- Remove the floating “Skip to content” link that could appear after restoring a minimized window, along with its unused styles and translations.
- Verify the shell at four viewport sizes and after native hide/minimize/restore.

### 简体中文

- 移除最小化后恢复窗口时可能浮出的“跳到主要内容”链接，以及不再使用的样式和翻译。
- 验证四种窗口尺寸与原生隐藏／最小化／恢复窗口后的界面。

## 1.0.49 - 2026-12-01

### English

- Pause overview/process sampling when the window is hidden, minimized or in the tray, and resume when visible.
- Load AI runtime/provider adapters and secondary pages on demand; retain visited workspaces and in-progress scans. Honor cancellation during model loading.
- Bundle and minify used main-process libraries, removing duplicate SDK distributions, type declarations and dependency documentation from installers.
- Show DiskCollie’s own profile/log usage and offer rebuildable-cache clearing. Bound network cache to 128 MiB and trim managed caches/logs at launch (16 MiB log budget).
- Add optional 30/90/180-day AI conversation retention, disabled by default. Keep active conversations, cleanup-linked conversations, settings, keys and cleanup records.

### 简体中文

- 窗口隐藏、最小化或进入托盘时暂停首页／进程采样，重新显示时恢复。
- AI 运行时、供应商适配器和次要页面按需加载，已访问工作区与进行中的扫描继续保留；加载模型期间也能正确取消任务。
- 主进程依赖按实际使用代码打包压缩，移除重复 SDK、类型声明与依赖文档，缩小安装后体积。
- 设置中显示本应用数据／日志占用，可清理可再生成缓存；网络缓存限制为 128 MiB，启动时整理超限缓存与日志，日志预算 16 MiB。
- 可选保留最近 30／90／180 天的 AI 对话，默认永久保留；保留活动任务、关联清理记录的对话、设置、密钥及清理账本。

## 1.0.48 - 2026-12-01

### English

- Compress macOS DMGs with LZMA to reduce download size without changing the installed application or its features.
- Verify the converted image before replacing the original, then sign and notarize the final DMG. Keep macOS automatic updates on the existing ZIP payload and blockmap.

### 简体中文

- macOS DMG 改用 LZMA 压缩，进一步缩小下载体积，安装后的应用与功能保持一致。
- 压缩后的镜像通过校验后才替换原文件，再进行最终 DMG 签名与公证；macOS 自动更新继续使用原有 ZIP 包和分块校验文件。

## 1.0.47 - 2026-12-01

### English

- Keep frisbees, the collie and gameplay colors separate from landscape/day-night crossfades. Add a contrasting outline and opaque HUD surfaces so intermediate lighting cannot hide catches or streaks.
- Remove duplicate renderer dependencies and dependency source maps from installers. Keep English and Simplified Chinese Electron locales, including the macOS locale naming convention.
- Verify sprite contrast across all eight themes and interpolated dusk/dawn gameplay, plus the actual packaged dependency and locale contents.

### 简体中文

- 飞盘、角色和玩法配色与场景／昼夜渐变分离，增加对比轮廓与不透明 HUD 背景，避免过场中看不清飞盘而意外断连。
- 安装包移除重复的前端依赖和依赖源码映射文件，仅保留中英文 Electron 语言资源，并适配 macOS 的语言目录命名。
- 增加八种主题、黄昏／黎明连续渐变下的可见性验证，以及真实安装包依赖与语言资源检查。

## 1.0.46 - 2026-11-29

### English

- Keep the restart update entry compact and on one line. Return manual checks immediately, download and prepare updates in the background, and offer restart only after macOS confirms native readiness. Prepared updates install on quit or silent restart.
- Recover from misleading macOS diagnostic-report Trash errors when uninstalling registered apps. Move the complete physical bundle without traversing private contents, request explained authorization only for actual permission failures and verify the resulting identity.
- Preserve selected related data if the app move fails or authorization is cancelled, and show an error icon for incomplete cleanup outcomes.
- Cover native readiness, background navigation, permission failures, cancellation, replacement/collision guards and real Electron uninstall recovery, with four-viewport UI checks.

### 简体中文

- 重启更新入口改为紧凑单行图标；手动检查立即返回，下载与系统准备在后台完成，macOS 确认可安装后才提示重启，准备好的更新在退出或静默重启时安装。
- 修复卸载应用时系统废纸篓误报诊断报告权限的问题；不遍历私有内容，整体移动所选应用，确有权限不足才请求说明用途的授权，并核验目标身份。
- 应用移动失败或取消授权时，保留所选关联数据；未完成的清理结果改用错误图标。
- 增加系统准备状态、后台页面切换、权限与取消、路径替换／重名保护和真实 Electron 卸载恢复测试，并覆盖四种窗口尺寸。

## 1.0.45 - 2026-11-29

### English

- Fix startup discovery aborting when System Events returns null, missing or non-string login-item paths. Retain readable sources and unresolved read-only records, distinguish malformed native output and refuse to infer disabled/removal states from incomplete results.
- Skip the macOS 13 background-task catalog and its administrator authorization on macOS 12 and earlier. Explain the compatibility limit and open the legacy Users & Groups login settings on those systems.
- Cover missing native values, incomplete verification, legacy/modern version handling and compatibility messaging at four UI viewports.

### 简体中文

- 修复 System Events 返回 null、缺失或非字符串登录项路径时，整次启动项扫描中断的问题；保留可读取来源和无法解析的只读记录，区分原生输出格式异常，不将不完整结果当成已禁用或移除的证据。
- macOS 12 及更早版本跳过 macOS 13 新增的后台项目目录和对应管理员授权；明确说明兼容性范围，并打开旧版“用户与群组”的登录项设置。
- 增加原生缺失值、不完整结果核验、旧版／新版系统分支及四种窗口尺寸下兼容提示的验证。

## 1.0.44 - 2026-11-29

### English

- Fix du-dp-openai and other stateless Responses gateways reporting missing message items after tool calls. Remove server-side item IDs from replayed input after SDK conversion, preserving complete messages, encrypted reasoning and tool call associations.
- Cover repeated tool steps and real Electron provider requests with gateway checks that reject persisted item IDs.
- Add the official website, https://diskcollie.app, to the GitHub repository introduction and both READMEs.

### 简体中文

- 修复 du-dp-openai 等无状态 Responses 网关在工具调用后提示消息条目不存在的问题：在 SDK 转换后移除回传输入中的服务端条目 ID，保留完整消息、加密推理与工具调用关联。
- 增加连续工具调用与真实 Electron 供应商请求验证，模拟网关拒绝未保存的条目 ID。
- 在 GitHub 仓库简介和中英文 README 中加入官网 https://diskcollie.app。

## 1.0.43 - 2026-11-29

### English

- Remove stacked page padding and the first settings section's extra top spacing. Move model providers closer to the top, align headings with the content edge and use the main workspace scroll area across window sizes.
- Refresh settings screenshots and verify provider placement, form width and scrolling in all four UI viewports.

### 简体中文

- 移除设置页重复的页面内边距与首个板块顶部留白，让模型供应商配置更靠近顶部，标题与内容边缘对齐；不同窗口尺寸统一使用主内容区滚动。
- 更新设置截图，并在四种窗口尺寸下验证供应商位置、表单宽度和滚动布局。

## 1.0.42 - 2026-11-29

### English

- Replace the downloaded-update refresh icon with an upgrade icon and a visible restart label. Confirm the downloaded version and automatic reopen before installation; show immediate restart progress and a visible failure message.
- Read the macOS background startup catalog through a fixed, read-only administrator command with a localized DiskCollie purpose in the system password dialog, instead of allowing sfltool to open its own unexplained authorization. Allow time to enter the password, never retry cancellation, and preserve other startup results.
- Cover restart confirmation/cancellation, installation feedback and authorization context through unit tests, real Electron and four-viewport UI checks.

### 简体中文

- 已下载更新的刷新图标改成升级图标和“重启更新”文字；安装前确认新版本与自动重新打开的行为，点击确认后立即显示重启进度，失败时明确提示。
- macOS 后台启动项目录改为执行固定的只读管理员命令，在系统密码框中写明 DiskCollie、读取用途与不修改启动配置；不再直接触发 sfltool 的无说明授权。预留输入密码的时间，取消后不重试，保留其他启动项结果。
- 增加重启确认／取消、安装反馈与授权上下文的单元测试、真实 Electron 及四种窗口尺寸的 UI 验证。

## 1.0.41 - 2026-11-29

### English

- Fix OpenAI Responses gateways failing after a successful tool call by sending complete tool history with `store: false`, preserving encrypted reasoning context. Apply the shared model configuration to connection tests, item explanations and the cleanup advisor.
- Unwrap exhausted SDK retries to show the HTTP status and an actionable provider error, redact credentials and omit the Electron IPC wrapper from connection-test details.
- Verify a stateless Responses gateway round trip through the real Renderer, IPC and encrypted provider store.

### 简体中文

- 修复 OpenAI Responses 网关在首次工具调用成功后报上游错误的问题：使用 `store: false` 携带完整工具历史并保留加密推理上下文；连接测试、单项解读和清理顾问共用修复。
- 供应商请求重试失败后显示 HTTP 状态与可读原因，隐藏凭据，连接测试详情移除 Electron IPC 包装文字。
- 增加真实 Renderer、IPC 和加密配置存储链路下的无状态 Responses 网关工具回传验证。

## 1.0.40 - 2026-11-28

### English

- Make whole-folder review tests use native path separators and explicitly verify both macOS and Windows protected roots. Retain the verified 1.0.39 application behavior for the cross-platform public release.

### 简体中文

- 修正整目录核验测试的平台假设：使用原生路径分隔符，并明确校验 macOS 与 Windows 的保护目录。跨平台公开发布沿用已验证的 1.0.39 应用功能。

## 1.0.39 - 2026-11-28

### English

- Move model-use explanations into the provider heading help and expose local AI / CC Switch import buttons above the provider manager. Keep one Settings entry at the sidebar footer.
- Add per-item and whole-group startup ignores with stable registration identities, immediate result updates, persistence across restarts and a restore list. Ignoring never changes the OS registration or records a cleanup operation.
- Let application, file, startup and privacy explanations run directly from their scoped metadata without a computer health scan. Use a separate runtime with no maintenance tools or executable plan, retaining cancellation, errors and history.

### 简体中文

- 模型用途说明收进标题旁的帮助，本机 AI 配置扫描和 CC Switch 复制按钮移到供应商列表上方；侧栏底部只保留一个“设置”入口。
- 启动项支持按单项或整组加入忽略列表，立即更新结果，按注册项稳定标识持久保存；可查看并恢复，不修改系统启动配置，也不计入清理记录。
- 应用、文件、启动项和隐私来源的 AI 单项解读无需电脑体检，直接使用所选元数据；独立只读运行入口不提供维护工具或执行计划，保留取消、错误提示和历史。

## 1.0.38 - 2026-11-28

### English

- Fix whole-folder Trash incorrectly refusing ordinary projects containing `.env`, built configuration copies or certificate files. Complete review now lists the number and sample names of those files and explains that they move with the selected folder; their contents are never read for classification.
- Keep system locations, credential stores, ignored paths, installed bundles, mount boundaries and special files protected. Report the exact blocking path and reason instead of one generic refusal.
- Revalidate every hidden descendant before the move, retain main-owned review tokens, and verify cancel and actual Trash behavior using owned project fixtures at four viewports.

### 简体中文

- 修复普通项目因包含 `.env`、构建产物中的配置副本或证书文件而无法整体移到废纸篓的问题。完整核验后提示数量和部分文件名，说明它们会随所选目录一并移动；分类不读取文件内容。
- 保留系统目录、凭据目录、忽略项、已安装应用包、磁盘挂载边界和特殊文件保护；拦截时显示具体路径和原因。
- 移动前继续复核全部隐藏子项，并要求主进程签发的核验令牌；用自建项目目录验证取消、实际废纸篓操作及四种窗口尺寸。

## 1.0.37 - 2026-11-28

### English

- Skip macOS relocated system security remnants, immutable files and files whose parent denies removal, while preserving writable descendants and bulk scan performance.
- Add persistent file/folder ignore actions to large files, duplicates, Space explorer and other file results. Reconcile existing indexes immediately without recording a deletion; manage or restore ignored paths in Settings.
- Unify Show in folder, Ask AI and More actions, with local properties showing full path, type, size, creation and modification times. Explain the optional model's uses, data sharing and billing directly in Settings and clarify the sidebar entry.

### 简体中文

- 扫描跳过 macOS 系统迁移保护内容、不可移除标记的文件和父目录拒绝移除的文件，继续扫描可清理的子目录，保留批量扫描性能。
- 大文件、重复文件、空间分析及其他文件结果支持加入持久化忽略列表，立即更新已有索引，不记为删除；可在设置中管理和恢复。
- 统一打开所在位置、询问 AI 和更多操作；属性显示完整路径、类型、大小、创建及修改时间。模型入口和设置直接解释可选 AI 的用途、数据发送及费用。

## 1.0.36 - 2026-11-28

### English

- Allow explicitly selected macOS third-party Application Support directories to be reviewed and moved to Trash from Space explorer, including leftover software data. Shared parent folders and known Apple-managed sources remain read-only.
- Show the full-folder footprint, explain settings/account/database loss and require a separate application-data acknowledgement in both Renderer and main before any move.
- Use native Trash first. If administrator permission is needed, bind a single explained authorization to the reviewed tree and an exclusive same-volume move into the current user's Trash; reject changes, redirects and destination collisions.

### 简体中文

- 空间分析支持核对并移走用户主动选择的 macOS 第三方 Application Support 目录，包括已不再使用的软件数据；共享父目录和已知 Apple 管理的数据仍保持只读。
- 显示完整目录统计，说明配置、账户和数据库等资料的影响，界面和主进程共同要求单独确认应用数据风险后再移动。
- 优先使用原生废纸篓；需要管理员权限时，一次明确授权绑定已核验目录，执行同卷、禁止覆盖的废纸篓移动，拒绝内容变化、路径替换和目标冲突。

## 1.0.35 - 2026-11-28

### English

- Replace the generic startup administrator password message with DiskCollie's operation, selected configuration count, application names, permission reason and preservation scope, using the current UI language.
- Show the same explanation before authorization and identify osascript as the system execution tool. Clarify that a later protected batch may require another authorization.
- Keep prompts as bounded data arguments, retain one request per protected batch, and verify the real AppleScript prompt syntax without requesting privileges.

### 简体中文

- 启动项管理员密码框显示 DiskCollie、具体操作、配置数量、软件名称、授权原因及保留范围，跟随当前界面语言。
- 确认页展示相同说明，解释系统为何显示 osascript，并明确以后处理其他批次时仍可能再次授权。
- 提示文字作为有长度限制的数据参数传入，保持同批一次授权，编译核验真实提示语法且不触发管理员授权。

## 1.0.34 - 2026-11-28

### English

- Combine selected macOS machine startup configurations into one administrator authorization per operation, with per-item outcomes and definition guards checked again inside the authorized command.
- Verify only changed launch configurations or login items after a startup action. Do not run a full background-task scan or request unrelated System Events/sfltool access after deleting leftovers.
- Preserve unrelated startup rows and native-state verification. Cover cancellation, partial failures, changed definitions, aliases and the authorization confirmation.

### 简体中文

- macOS 同批所选的机器级启动配置合并请求一次管理员授权，逐项记录结果，并在授权命令内再次检查配置是否变化。
- 操作后只核验相关启动配置或登录项，删除残留后不再完整重扫，避免额外触发 System Events／sfltool 授权。
- 保留其他启动项及原生结果核验，覆盖取消授权、部分失败、配置变化、别名与确认提示。

## 1.0.33 - 2026-11-28

### English

- Use Applications' localized macOS bundle-name rules for startup application groups, including `InfoPlist.strings`, so Chinese names such as 迅雷 replace internal bundle names such as Thunder.
- Refresh startup names when the interface language changes, retain native registration identifiers and paths for search, and localize applications linked through explicit background-task parent records.
- Batch localized metadata reads and cover Chinese/English names, nested helpers, stable native identities, search and the production Electron fixture.

### 简体中文

- 启动项应用分组复用应用管理的 macOS 本地化名称规则，读取 InfoPlist.strings 等资源，将 Thunder 等内部包名正确显示为“迅雷”等软件名称。
- 切换界面语言后刷新启动项名称，保留原始配置标识和路径供搜索；后台任务通过明确的父应用记录获取本地化名称。
- 保持批量读取，补充中英文名称、内嵌辅助程序、原始身份不变、搜索及真实 Electron 覆盖。

## 1.0.32 - 2026-11-28

### English

- Clean native null placeholders from startup names and publishers. List registered macOS startup sources rather than treating every bundled helper as a startup registration, explain unavailable states, and retain known enabled evidence in mixed groups.
- Keep displayed startup snapshots usable across idle time and read-only rescans, while revalidating the original selected definitions before any change.
- Check GitHub on every launch and hourly; fall back to diskcollie.app only when GitHub version, manifest or download access fails. Use the website's verified local updater payloads and retain checksum/signature checks.

### 简体中文

- 清理启动项名称、发布者中的 null 占位值；macOS 只显示已有注册证据的启动来源，不再把应用内置辅助组件本身当作启动项，明确说明无法读取的状态。
- 启动项页面停留或只读重扫描不再导致删除时报列表过期；所有调整仍在写入前复核原始配置，防止误操作已变化的项目。
- 每次启动及每小时优先检查 GitHub；版本接口、更新清单或下载网络不可用时回退官网，并从官网的已校验镜像下载安装，保留哈希和签名校验。

## 1.0.31 - 2026-11-28

### English

- Add Startup optimization under Utilities, following MangoDisk’s grouped startup management behavior with independent code: search, status/leftover filters, expanded source/trigger/path details, system visibility, enable/disable and registration-only removal.
- Add macOS launch/login/background/helper discovery, Windows registry/folder/task/service/packaged/advanced discovery, and Linux XDG/systemd discovery. Preserve unknown, protected and unavailable states explicitly.
- Revalidate registered definitions before changes, verify resulting native state, preserve application files, and retain local startup operation history and existing provider-based AI explanations.
- Cover owned startup fixtures through production Electron and include the new page in all four UI viewports.

### 简体中文

- 在实用工具下增加“启动项优化”，参考 MangoDisk 的功能独立实现应用分组、搜索、状态／残留筛选、来源／时机／路径详情、系统项显示、启停和仅移除启动配置。
- 新增 macOS 启动代理／守护进程／登录／后台与帮助程序发现，Windows 注册表／启动文件夹／任务／服务／打包与高级来源发现，以及 Linux XDG／systemd 发现；明确保留未知、受保护及权限不足状态。
- 操作前复核登记的配置，操作后读取原生状态，不删除应用和个人文件；增加启动项操作记录，并接入既有自选模型的 AI 说明。
- 真实 Electron 仅操作测试自有启动配置，四种界面尺寸同步覆盖新页面及功能流程。

## 1.0.30 - 2026-11-28

### English

- Rename the large-file batch action to “Delete selected items”; one confirmation immediately runs the existing validated Trash operation.
- Prevent hidden Space explorer trees from requesting removed application/configuration directories during reconciliation. Ignore stale navigation responses and return to the nearest surviving folder.
- Show file-operation waiting and uninstall progress instead of scan queue text; prevent detail expansion during uninstall.
- Keep Frisbee catch running after missed formations. Misses reset the streak without discarding points or ending the round; show catches instead of remaining lives.
- Cover queued app/config uninstall with a real Electron fixture and continuous frisbee play beyond 65 seconds, including missed catches and later scoring.

### 简体中文

- 大文件批量按钮改为“删除所选项目”，一次确认后立即执行已有的安全复核及移到废纸篓操作。
- 修复卸载应用及配置文件后，隐藏的空间分析目录树仍查询已删除目录并弹出“Item was removed”的问题；忽略过期导航响应并返回最近仍存在的目录。
- 卸载展示文件操作等待和卸载进度，移除扫描排队文案，执行期间禁用明细展开。
- 接飞盘漏接只中断连击，保留得分并继续本局；取消三次漏接结束规则，界面改为显示接住数量。
- 真实 Electron 冒烟覆盖排队卸载应用及配置、隐藏目录刷新；浏览器覆盖连续漏接超过 65 秒后继续接取计分。

## 1.0.29 - 2026-11-27

### English

- Inspect physical filesystem entries during folder Trash review and file/application snapshots. Electron's virtual ASAR directories use synthetic identities and previously caused an incorrect protected-content/cross-volume rejection for ordinary project folders containing packaged apps.
- Treat each ASAR as one physical file, preserve strict identity/tree-change checks, and avoid changing Electron's global ASAR behavior.
- Add a real ASAR archive to the production Electron smoke, verify physical size/counts, reject an archive changed after review, and move only the smoke-owned folder to Trash.

### 简体中文

- 目录移到废纸篓复核及文件／应用快照改为读取真实文件系统；修复 Electron 将 ASAR 归档虚拟成目录、返回合成标识后，项目目录被误判为跨盘受保护内容的问题。
- ASAR 按一个真实文件计数和计量，保留身份、完整目录与变化复核，不修改 Electron 的全局 ASAR 行为。
- 真实 Electron 冒烟加入真实 ASAR，校验物理体积和数量，拒绝复核后变化的归档，并验证仅将测试自有目录移到废纸篓。

## 1.0.28 - 2026-11-27

### English

- Remove the Deep cleanup workspace and sidebar entry. Overview now links directly to Large files; refresh the screenshot-led documentation and UI coverage.
- Include DiskCollie in the macOS user application inventory while keeping self-update/removal protected in Application manager.
- Batch Windows directory metadata and file IDs. Below-threshold files no longer require individual metadata handles during large-file discovery; retain hardlink allocation accounting, strict candidate/removal validation and a standard-reader fallback.
- Add malformed-record, Windows metadata/hardlink and large-file parity checks with a 20,000-file fixture. Fixture timings are not a full-disk performance guarantee.

### 简体中文

- 删除“深度清理”页面和侧栏入口，首页直接进入大文件，同步更新截图文档与界面覆盖。
- 修复 macOS 应用管理主动过滤 DiskCollie 自身的问题；在用户应用列表显示，仍保护自身更新与卸载操作。
- Windows 改为批量读取目录元数据和文件标识；大文件发现不再逐个打开低于阈值的小文件，保留硬链接空间去重、候选与删除前严格核验，以及标准遍历回退。
- 新增异常目录记录、Windows 元数据／硬链接、两万文件大文件扫描一致性验证；样本耗时不代表整盘性能承诺。

## 1.0.27 - 2026-11-27

### English

- Allow a fully reviewed project folder to move to Trash with uninstalled `.app` dependency runtimes and build outputs. Keep installed locations, selected app bundles, credential contents, excluded paths, changed trees and linked ancestors protected.
- Keep Space explorer actions in directory rows. Selecting map tiles or tree entries only highlights the selected item, without a second action panel or automatic scrolling.
- Give Terminal the shared three-game scan panel, omit empty counters during its first scan, and expand game canvases with the available window height, including 1080p and 1440p fullscreen sizes. Resizing still pauses and preserves the round.
- Extend directory, production Electron, tree-action and four-viewport/fullscreen layout coverage.

### 简体中文

- 完整核对项目目录后，允许随父目录将依赖运行时与构建产物中的未安装 `.app` 移到废纸篓；继续保护已安装位置、单独选中的应用包、凭据内容、排除目录、发生变化的目录和符号链接祖先。
- 空间分析的操作统一保留在目录树行内，选择图块或文件只高亮当前项，移除重复操作区和自动滚动。
- 终端页使用统一的三款扫描小游戏，首次扫描不显示空计数；画布按窗口可用高度伸展，支持 1080p、1440p 全屏，缩放仍会暂停并保留本局进度。
- 补充目录保护、真实 Electron、目录树操作、四种视口与全屏布局回归覆盖。

## 1.0.26 - 2026-11-27

### English

- Put direct installer downloads and real screenshots at the top of the repository documentation, move detailed features into linked guides, and keep the public release description focused on the current version.
- Publish DiskCollie for macOS, Windows and Linux on x64 and arm64 after the repository migration.
- Fix release collection to use Electron Builder’s actual Linux x64 names: `x86_64.AppImage` and `amd64.deb`. Preserve updater payload names and verify manifest hashes against collected files.
- Version 1.0.25 passed all six package builds but was not published because collection rejected the Linux filenames; its tag remains unchanged.

### 简体中文

- 仓库首页改用置顶安装包下载与真实截图，详细功能移入链接文档，公开发布说明仅保留当前版本。
- 完成仓库迁移后的 DiskCollie 正式发布，支持 macOS、Windows、Linux 的 x64 与 arm64。
- 修复发布收集脚本，使用 Electron Builder 实际生成的 Linux x64 文件名 `x86_64.AppImage` 和 `amd64.deb`，保留更新包名，并验证更新清单与文件哈希一致。
- 1.0.25 的六路打包全部成功，但 Linux 文件名校验导致发布中止，未公开发布，原标签保持不变。

## 1.0.25 - 2026-11-27 (unpublished / 未发布)

### English

- Publish the first DiskCollie release from `Cailiang/disk-collie`, following the migration from Memento, with the renamed application and compatible legacy profile migration.
- Ship macOS DMG/ZIP, Windows NSIS, and Linux AppImage/DEB packages for both x64 and arm64. Public macOS packages require Developer ID signing, notarization and stapled tickets.
- Include architecture-aware automatic-update manifests, updater blockmaps and `SHA256SUMS.txt` covering all eight installers.

### 简体中文

- 在从 Memento 迁移后的 `Cailiang/disk-collie` 仓库发布首个 DiskCollie 版本，包含统一的新品牌与兼容旧版的数据迁移。
- 为 x64、arm64 同时提供 macOS DMG/ZIP、Windows NSIS 和 Linux AppImage/DEB 安装包；公开 macOS 包必须完成 Developer ID 签名、公证与票据装订。
- 发布对应架构的自动更新清单、更新差分文件，以及覆盖全部八个安装包的 `SHA256SUMS.txt`。

## 1.0.24 - 2026-11-27

### English

- Rename the product to DiskCollie, package to `disk-collie`, application identifier to `com.fcl.diskcollie` and native engine to `disk-collie-engine`. Unify startup, branding, tray, prompts, preload/IPC, environment variables, installers and current documentation.
- Move source, updater, issue/security links and release workflows to Cailiang/disk-collie, preserving project history and the new repository's initial license commit. Retire and archive the original repository.
- Migrate old profiles using a consistent SQLite snapshot and the original encryption key. Retain provider credentials, settings, conversations and cleanup totals, preserve the old profile, and never overwrite existing new data or redirect custom profiles.
- Keep legacy database names, protected data folders, terminal markers and game scores compatible. Treat a new repository without a published release as up to date. Extend migration, updater, Electron and four-viewport branding checks.
- Normalize Windows exclusion paths consistently across canonical namespace prefixes, drive/UNC paths and casing so excluded folders are pruned before indexing and hashing.
- Resolve Chrome, Edge and Firefox icons from common Windows executable locations when installation metadata is missing, and match application names without case sensitivity.
- Make filesystem fixtures portable across separators, close fixture database handles before cleanup, split locked-browser checks by record type and bound CI test workers without relaxing assertions or timeouts.

### 简体中文

- 产品统一更名 DiskCollie，包名 `disk-collie`，应用标识 `com.fcl.diskcollie`，原生引擎 `disk-collie-engine`；同步启动页、侧栏、托盘、提示、通信接口、环境变量、安装包及现行文档。
- 代码、更新地址、问题／安全入口和发布流程迁至 Cailiang/disk-collie，保留原有历史和新仓库初始许可证提交；旧仓库停止维护并归档。
- 旧数据通过一致的 SQLite 快照连同原有加密密钥迁移，保留供应商、配置、对话与清理统计，原数据不删除，新数据不覆盖，手动指定的数据目录不重定向。
- 兼容旧数据库名、受保护目录、终端标记和游戏得分；新仓库尚无发布版本时显示已是最新，补充迁移、更新、Electron 与四尺寸品牌检查。
- 统一 Windows 忽略目录的命名空间前缀、盘符／网络路径和大小写比较，确保在建索引、计算哈希前跳过这些目录。
- Windows 缺少安装登记信息时，从常见可执行文件位置读取 Chrome、Edge、Firefox 图标，应用名称匹配兼容大小写差异。
- 修正跨平台测试的路径分隔符与数据库关闭流程，按记录类型拆分浏览器锁测试，并限制 CI 测试并发，保留原断言和超时限制。

## 1.0.23 - 2026-11-27

### English

- Turn the scene and lighting labels into selectors with Auto and explicit choices. Change the panorama and game-local palette immediately, including a distinct dark night, while preserving the current round.
- Fit the game camera and tiled scenery to actual canvas dimensions. Pause on window resize, preserve score and existing hazards, and keep new groups safely spaced after shrinking.
- Compact Terminal optimization counters, scan/game panel, results and footer; remove horizontal section separators and prevent text overlap or premature empty results.
- Add physics coverage for repeated resizing and browser checks for actual scene/light changes, state preservation and Terminal scanning/completion at four viewports.

### 简体中文

- 草地／白昼标签改为可操作的场景和光照选择，支持自动变化与手动切换，夜晚画面明显变暗，保留当前游戏进度。
- 按画布实际尺寸适配视野和背景，窗口缩放自动暂停，保留得分及已有障碍，缩小后新障碍仍有安全间距。
- 收紧终端优化摘要、扫描游戏、结果和底部操作区，去掉区块横线，修复文字遮挡，首次扫描时不再提前显示空结果。
- 补充反复缩放的物理验证，以及场景／光照实际变化、进度保留和四种窗口下终端扫描／完成布局的界面覆盖。

## 1.0.22 - 2026-11-27

### English

- Replace repeated boxes with ten runner obstacles, low/overhead birds and one/two/three-log groups; add varied frisbee trajectories and stone/bridge/wide-water/island pond formations. Shuffle pattern pools, introduce fresh rounds and unlock more patterns with distance.
- Reserve complete group spans plus landing/reaction intervals as speed increases. Add optional treats, higher-value lofted discs, catch streaks and formation-aware misses.
- Crossfade meadow, pine woods, river valley and village scenery with layered parallax, ground details and an independent sun/moon/star day-night cycle. Keep theme colors and freeze decorative movement under reduced motion.
- Verify two-minute physics rounds across six seeds per mode and real-keyboard browser journeys, covering obstacle variety, every landscape/light phase, fair spacing, collision rules, input isolation and scan completion.

### 简体中文

- 快跑增加十种障碍、低／高空飞鸟及单／双／三连木桩；飞盘增加不同轨迹，荷塘增加石台、断桥、宽水面和连续岛屿。随机池避免重复，新一局变化，随路程逐步解锁更多组合。
- 根据整组跨度预留落地和反应间距，逐步提速；增加骨头奖励、高抛飞盘分值、连击和整组漏接判断。
- 草地、松林、溪谷、小镇沿路渐变，加入分层远近景、地面细节及独立的日月星空昼夜周期，保持主题配色，减少动态效果时冻结装饰运动。
- 每款游戏以六个种子完成两分钟物理验证，并用真实空格按键进行界面长玩，覆盖全部障碍、场景和光照阶段，以及间距、碰撞、输入隔离和扫描完成。

## 1.0.21 - 2026-11-27

### English

- Use the approved upright-eared, left-facing border collie with a confident eye and playful smile. Trace the selected image into a themeable vector shared by branding, game characters and regenerated application icons.
- Replace passive pet stories with three opt-in, one-button scan games: Hurdle run, Frisbee catch and Pond hop. Space or click/tap starts, jumps, resumes and retries; show scores and separate local bests.
- Pause hidden/blurred games, isolate held keys, text fields and modal dialogs, and reduce decorative movement under reduced motion. Keep real scan progress/cancel controls available; completion immediately restores results.
- Replace retired story code/tests with physics and interactive UI coverage for playable jumps, catches, collisions, scoring, pause/retry, theme, responsive bounds and scan completion.

### 简体中文

- 使用选定的朝左竖耳边牧，保留坚定眼神和调皮笑意；效果图转为随主题换色的矢量标识，同步 Logo、游戏角色及重新导出的应用图标。
- 被动宠物动画改为越障快跑、接飞盘、荷塘跳跃三款小游戏，空格或点击／轻触即可开始、跳跃、继续和重试，展示得分及本机最佳成绩。
- 切页、失焦或进入后台时暂停，隔离长按、文本框及弹窗按键，减少动态效果时移除装饰运动；进度和取消独立保留，扫描完成立即返回结果。
- 删除旧故事组件、时间轴和测试，新增物理与交互验证，覆盖跳跃、接飞盘、碰撞、得分、暂停／重试、主题、窄窗口及扫描完成。

## 1.0.20 - 2026-11-26

### English

- Redraw the logo as a right-facing line-art border collie, with a folded ear tip, forehead blaze, long muzzle, playful tongue and neck ruff.
- Share the profile across sidebar, Cleanup advisor, startup, favicon and regenerated PNG/ICNS application icons, retaining theme colors.
- Verify profile visibility, bounds and theme color in the four-viewport UI coverage.

### 简体中文

- Logo 改为朝右的边牧侧脸简笔画，加入折耳尖、额头白斑、长吻、吐舌和颈部毛。
- 侧栏、清理顾问、启动页、网页图标和重新导出的 PNG／ICNS 应用图标同步使用侧脸，保留主题色。
- 四尺寸 UI 验证侧脸显示、边界和主题配色。

## 1.0.19 - 2026-11-26

### English

- Replace the photographic dog and raster frames with a cute code-drawn border collie, using the active theme's ink and soft surface colors. Share the SVG face across sidebar, advisor, startup and native icon exports.
- Replace the short repeating scan loop with four continuous twenty-second stories: ball chase/overshoot, frisbee catch/wobble, rope slip and basketball rebound/second shot. Endings automatically hand off to a different story; support pause/resume and manual next story.
- Expand the illustration into the scan workspace. Initial Deep cleanup and Privacy scans omit empty category/skeleton panels; file scans restore their retained results after completion.
- Honor reduced motion, suspend offscreen animations and keep actual progress/cancellation independent of the story clock. Remove the old photographic assets and document the new SVG sources/timelines.
- Cover full-story handoff, smooth poses, pause, theme changes, motion preferences and responsive stage bounds with automated checks.

### 简体中文

- 照片边牧改为可爱简笔线条画，线条与软件主题同色；侧栏、顾问、启动页和应用图标共用 SVG 形象。
- 短循环改为四段连续的约二十秒小故事：追球跑过头、接飞盘后踉跄、拔河绳子滑脱、篮球补投；结束后自动接不同故事，支持暂停／继续和手动切换。
- 动画放大到扫描工作区，首次深度／隐私扫描不再展示空分类和骨架列表；文件扫描完成后恢复保留的结果。
- 遵循减少动态效果设置，隐藏页面暂停绘制，真实扫描进度和取消独立运行；删除旧照片素材，同步 SVG 与时间轴说明。
- 自动验证完整故事交接、动作连续性、暂停、主题色、减少动态效果和四尺寸布局。

## 1.0.18 - 2026-11-26

### English

- Sort Deep cleanup categories, rules, source paths and file previews by descending size; preserve selections as remaining sizes change.
- Skip unsupported inspection-only sources before discovery/measurement, including model stores, container virtual disks, protected archives and app architecture analysis. Keep permission, active-app and incomplete-scan states for supported cleanup rules.
- Introduce the border collie application icon, startup/sidebar mark and four photographic scan animations: ball, frisbee, tug and basketball. Click to switch games; reduced-motion settings stop automatic animation. Actual progress and cancellation remain independent.
- Draw a consistent semantic icon family for every navigation item and remove horizontal Settings separators.
- Reposition AI assistant as Cleanup advisor: file identification, cleanup impact and size-based priorities, source-workspace links, retained questions across provider setup and contextual result navigation. Visiting the page no longer starts a scan; evidence is collected when a question is submitted. Show the execution rail only when a real plan exists.
- Update bilingual UI coverage, native/Electron fixture assertions and asset provenance/export instructions.

### 简体中文

- 深度清理的分类、项目、来源路径及文件明细按体积倒序，清理后依据剩余体积重新排序并保留选择。
- 在发现／测量前跳过模型库、容器虚拟盘、受保护归档和应用架构等仅供查看的来源；可清理规则的权限、占用和不完整状态继续明确展示。
- 更换边牧应用图标、启动页和侧栏标识，加入玩球、接飞盘、拔河、篮球四组照片扫描动画；点击可切换游戏，遵循系统减少动态效果设置，扫描进度与取消不受影响。
- 各菜单采用统一笔画、匹配功能的专属图标；移除设置页水平分隔线。
- AI 助手改为清理顾问，聚焦文件用途、清理影响和空间优先级，提供扫描结果入口；进入页面不自动扫描，提交问题时读取本机信息。配置模型往返保留问题，分析结果可回原页面，仅有真实执行计划时展示侧栏。
- 同步双语界面、UI 覆盖、原生／Electron 夹具及素材生成与导出说明。

## 1.0.17 - 2026-11-26

### English

- Fix Chrome history, search and download reads under SQLite lock contention with verified private temporary snapshots, and support WITHOUT ROWID related tables. Keep cleanup on the original database with closed-browser and content guards.
- Hide application-activity groups with zero actual traces, keep unknown/permission states, and add bidirectional name/count sorting. Combine macOS RecentHosts and RecentServers SFL2/3/4 into network connection history with local previews.
- Add reviewed whole-folder Trash in Space explorer, including hidden contents, complete-tree change validation, protected/excluded-path checks and reconciliation of retained results/statistics.
- Replace the ignored-item settings UI with persisted scan-excluded folders, native folder picking and removal. Apply exclusions to file, duplicate, space, deep and privacy discovery, and invalidate old results/plans when scope changes.
- Simplify model setup: custom OpenAI-compatible by default, name/address/key, explicit model fetching and selection, then save. Official service addresses are read-only; help sits behind a small question mark. Keep encrypted saved-key editing and stale-request protection.
- Extend native/Electron fixtures and four-viewport UI coverage for exclusions, folder review, privacy sorting/network records and model setup.

### 简体中文

- 修复 Chrome 数据库锁定与关联表 WITHOUT ROWID 导致的浏览历史、搜索、下载读取失败；锁定时使用经过校验的私有临时副本读取。清理仍操作原数据库，并检查浏览器退出与记录变化。
- 应用活动隐藏实际零痕迹的应用，保留数量未知／权限不足状态，增加名称和痕迹数量双向排序；合并 macOS RecentHosts／RecentServers 的 SFL2／3／4 网络连接历史，支持本地详情。
- 空间分析支持完整目录核对后移到废纸篓，包含隐藏内容；执行前重新校验目录树、保护路径和排除目录，成功后同步结果与清理统计。
- 设置页用可添加／移除的扫描排除目录替换旧忽略列表，持久化并作用于文件、重复、空间、深度及隐私扫描；范围变化时使旧结果与删除计划失效。
- 模型设置默认自定义 OpenAI 兼容接口，填写名称／地址／密钥后手动获取模型、选择并保存。官方地址只读，帮助收进问号；保留加密密钥编辑与过期请求防护。
- 扩展原生／真实 Electron 夹具及四尺寸 UI 覆盖，验证排除目录、整目录核对、隐私排序／网络记录和模型配置流程。

## 1.0.16 - 2026-11-26

### English

- Allow independent application updates with per-row progress, same-app deduplication/update-uninstall exclusion and independent failures. Keep other applications and page controls usable; merge concurrent completions and reject stale update-check results.
- Remove Cleanup history from the sidebar and its overview shortcut. Keep the local statistics ledger and the AI task history entry inside the assistant.
- Replace Smart cleanup with Deep cleanup: category → rule → source, measured size/file counts, paged file previews, Open/Ask AI, explicit risk/method/status, discovery filtering, recommendations and batch review.
- Discover system/user/app/browser/developer/Xcode caches, old logs, known project artifacts, AI caches/models and container data. Keep model stores, virtual disks, protected archives and application architecture inspection read-only where a dedicated safe mutation is not supported.
- Preflight every source, reject changed/partial/linked cache scans, preserve accounts/settings/source/keys, deduplicate overlapping rules and retain results after cleanup. Move complete verified project artifacts to Trash; remove only captured cache files. Add scoped cancellation and live application/tool guards.
- Extend real Electron fixture cleanup, independent-update regressions and four-viewport UI coverage, including retained selection and responsive batch actions.

### 简体中文

- 应用更新改为逐行状态，可同时发起多个应用更新；同一应用防重复、更新与卸载互斥，失败独立显示。其他应用与页面操作保持可用，并发结果合并且不被过期检查覆盖。
- 移除侧栏清理记录及首页跳转入口，本地统计继续用于累计／每日图表；AI 内保留任务历史入口。
- 智能清理升级为深度清理，按分类、规则和具体来源展示实际体积／文件数、分页文件明细、打开／询问 AI、风险／处理方式／状态及批量核对。
- 扫描系统／用户／应用／浏览器／开发工具／Xcode 缓存、旧日志、已识别项目产物、AI 缓存／模型及容器数据；模型库、虚拟盘、受保护归档和应用架构在没有安全专用处理时仅供查看。
- 清理前统一校验来源，变化／不完整／含链接的缓存拒绝处理，保留账户、设置、源码与密钥；重叠规则去重，清理后保留剩余结果。完整核验的项目产物移到废纸篓，缓存只删扫描快照内的文件，支持取消及实时占用检查。
- 补充真实 Electron 夹具清理、更新并发与四尺寸 UI 验证，覆盖选择保留和底部操作。

## 1.0.15 - 2026-11-26

### English

- Replace file-only privacy results with four layered categories, real source icons, actual record previews with pagination, real timestamp filters and explicit permission/range states.
- Separate Chromium browsing, search and download cleanup; preserve schema, bookmarks, downloaded files and unselected records. Add supported Firefox/Safari adapters and manual account/credential selections with redacted previews.
- Discover macOS SFL2/3/4 recent items, Finder history, clipboard summary, shell commands, known app recents/cache/logs and Code edit/workspace history. Keep native recent-list graphs intact.
- Warn separately about deleted edit versions and unsaved application recovery data; keep these sensitive selections manual.
- Add recommended/manual/all/none selection and bulk confirmation, running-browser close/skip guards, preflight snapshots, record-change validation and persisted measured outcomes. AI receives only type metadata.
- Make file deletion discoverable from both Space explorer tiles and tree selections through a labeled Open / Ask AI / Move to Trash action strip, retaining reviewed deletion and index reconciliation.
- Add synthetic database, native SFL, record/time/safety, Electron and four-viewport UI coverage. Safari and Windows capabilities remain explicit rather than implying complete cross-platform parity.

### 简体中文

- 隐私清理由文件路径升级为四类分层记录，提供真实应用图标、分页详情、真实时间范围及权限／范围能力状态。
- Chromium 浏览／搜索／下载分别清理，保留库结构、书签、下载文件及未选记录；增加已适配 Firefox／Safari 类型，账户和敏感项手动选择，预览隐藏秘密值。
- macOS 补齐 SFL2／3／4 最近项目、Finder 历史、剪贴板摘要、终端命令、特定应用最近项目／缓存／日志及 Code 编辑和工作区记录，清理保留原生记录结构。
- 本地编辑历史和应用恢复／工作区记录标为敏感项，分别提示无法恢复旧版本及未保存草稿风险。
- 新增推荐／手动／全选／取消、底部批量核对、运行中浏览器退出／跳过、全体快照预校验及记录内容变化检测；实际痕迹数、释放体积和失败信息持久保存，询问 AI 只发送类型元数据。
- 空间分析点击图块或目录树中的文件，直接显示带文字的打开／询问 AI／移到废纸篓操作栏，核对后删除并同步其他索引。
- 补充合成数据库、原生 SFL、记录／时间／边界、真实 Electron 和四尺寸 UI 验证，明确 Safari 和 Windows 的当前适配边界。

## 1.0.14 - 2026-11-26

### English

- Align large-file/duplicate discovery with deletion policy: prune protected system/app data, credentials and Trash before traversal/hash work, including `/private/var`, even with hidden directories enabled.
- Keep broad storage analysis read-only where required; protected file delete actions are disabled and explained, while Main independently validates every selection.
- Replace page-top operation alerts and transient toasts with persistent centered dialogs, with concurrent-message queuing, deduplication, Escape and focus restoration.
- Localize changed-file/protected-path errors and verify that failed deletion leaves the file and results available for rescan/retry.

### 简体中文

- 大文件／重复文件扫描与删除策略统一，扫描前跳过系统／应用数据、凭据和废纸篓，包含 `/private/var`；勾选隐藏目录也不会绕过保护，避免无效扫描及哈希。
- 空间分析保留只读查看，受保护文件的删除按钮禁用并说明原因，主进程继续独立校验。
- 操作提示由页顶提示条、短暂 Toast 改为居中弹窗，用户关闭前保留；并发提示排队去重，支持 Escape 和焦点返回。
- 文件变化及受保护位置改为对应语言提示，验证失败后保留文件和结果，可重新扫描后重试。

## 1.0.13 - 2026-11-26

### English

- Give large-file, duplicate and storage-analysis scans their own progress labels; add reviewed personal-file deletion to Space explorer with cross-index reconciliation.
- Remove Overview's repeated recent list and unify successful cleanup bytes across deletion methods, with processed-item and session totals.
- Persist cleanup records incrementally in the existing embedded SQLite database beside encrypted providers and custom settings; import legacy JSON once without losing or duplicating history.
- Replace application sort controls with bidirectional column headers and separate User/System tabs. Hide system uninstall and enforce protection in Main.
- Load real macOS bundle artwork for application logos and retry cached rows after live registration. Keep the app removable when related data is absent or cannot be measured.

### 简体中文

- 大文件、重复文件和空间分析分别显示对应扫描提示；空间分析文件行新增核对后移到废纸篓，并同步所有索引。
- 首页移除重复的最近记录，统一累计成功清理的体积，展示处理项目及清理次数。
- 清理记录改为增量写入现有内置 SQLite，与加密供应商和自定义配置同库；旧 JSON 一次迁入，保留历史并避免重复。
- 应用管理改为列标题双向排序、用户／系统应用标签；系统应用不展示卸载，主进程也拒绝卸载。
- 应用 Logo 优先使用真实 macOS 应用包图标，缓存转实时登记后重试；无关联数据或测量失败时仍可单独卸载应用本体。

## 1.0.12 - 2026-11-26

### English

- Compact Overview into a colored health gauge and one device panel: CPU line, segmented memory and storage ring, with expandable GPU/power/network details. Remove slogans, duplicated measurements and scoring-method UI; use green ≥80, amber 50–79 and red <50.
- Run independent storage workspaces concurrently, including privacy cleanup during file scanning. Keep same-scope work ordered, serialize mutations and cap heavy scans at two. Track removals through in-flight scans/hash replies so completed work cannot republish deleted entries.
- Rebuild Privacy as Browser activity / Browser accounts / Application activity / System activity, then application → profile → record → path with OS application icons. Discover supported Chromium profiles, Safari history/cookies, recent-item registries and scoped app logs. Cookie/session removal is unselected by default and explicitly explains sign-out/recovery effects; saved passwords and bookmarks are excluded.
- Move AI task access into the top bar with an anchored, dismissible panel and unread badges. Measure tooltip labels to keep them beside their action near window edges.
- Replace the smaller-item list with a Top 10 + Other treemap. Other opens subsequent groups; a minimum tile area keeps filename ellipses and exact byte labels visible. Geometry is a readable projection rather than strict byte proportionality.
- Extend concurrency/removal reconciliation, cookie/browser guards, profile discovery, score grades, tile geometry, Electron and four-viewport UI coverage.

### 简体中文

- 首页收紧为彩色健康评分和一个设备状态面板：CPU 折线、内存分段条、存储环图，可展开 GPU／电源／网络；移除标语、重复指标与评分依据入口。80 分起绿色，50–79 分橙色，低于 50 分红色。
- 不同存储页面可并行工作，包括扫描大文件时进行隐私清理；同类任务保持顺序，删除操作互斥，重扫描最多两个并行。扫描和哈希结果会同步清理期间的删除记录，避免已删文件重新出现。
- 隐私按浏览器活动／浏览器账户／应用活动／系统活动，再按应用、配置目录、记录、路径展开，提供系统应用 Logo。支持已适配 Chromium 配置、Safari 历史与 Cookie、最近项目及特定应用日志；Cookie／会话默认不选，确认时说明退出登录与恢复记录的影响，不涉及保存的密码或书签。
- AI 任务入口移入顶部工具栏，点击查看可收起的面板与未读结果；悬停提示按实际宽度贴近按钮定位。
- 空间图改为 Top 10＋其他，可继续展开剩余组；小块设置最小面积，文件名省略、实际大小常显，不再单列较小项目。图形面积为可读性调整，真实体积以标签为准。
- 补充并行协调、清理与扫描同步、Cookie 浏览器检查、配置发现、评分颜色、图块布局和真实 Electron／四尺寸界面验证。

## 1.0.11 - 2026-11-26

### English

- Warm the application inventory on launch, restore a local cache across launches and publish discovered apps before size measurement finishes. Refresh installed-app roots automatically and periodically; reuse unchanged bundle sizes and preserve IDs/selections. Cached entries require live registration before actions.
- Add one bottom batch action bar across duplicate groups, with total size/count, group count, clear selection and one confirmation. Preflight every group and rehash all survivors/selected copies before any file is moved. Large-file, cache/privacy and app-file review actions remain consistently available at the bottom.
- Default all file workspaces to excluding hidden directories and application data. Explain scan-time and application-data risks beside the opt-in; keep protected-path checks when expanded. Preserve the actual scan scope with retained indexes.
- Add cache lifecycle, progressive inventory, batch survivor/preflight and scan-scope tests, plus cold/warm Electron startup and four-viewport batch-action coverage.

### 简体中文

- 启动时后台读取应用，跨启动恢复本地缓存，先显示应用清单，再补齐体积；监听安装目录并定期维护，复用未变应用的体积，保留稳定 ID 和有效勾选。缓存记录操作前须重新核验。
- 重复文件新增跨组底部批量操作栏，显示数量、总体积及涉及组数，可清空选择，一次确认处理全部已选副本；移动前统一校验每组保留项及完整哈希。大文件、缓存／隐私与应用文件的底部核对入口保持一致。
- 所有文件扫描默认排除隐藏目录和应用数据；选项旁说明扫描时间与误删风险，扩大范围后仍保留路径保护；保留结果时同时恢复实际扫描范围。
- 新增缓存生命周期、渐进清单、跨组预校验与扫描范围测试，补充真实 Electron 冷／热启动及四种尺寸批量操作验证。

## 1.0.10 - 2026-11-26

### English

- Queue storage discovery and confirmed mutations across workspaces instead of rejecting navigation during another scan. Show waiting progress and cancel only the selected scan scope.
- Add a background AI task panel with queued/running/success states, unread result badges, cancellation/retry, provider setup continuation and a direct return to the source page with filters, selection and scroll preserved. Action buttons expose hover and keyboard-focus tooltips.
- Default Processes to user processes sorted by CPU descending. CPU/memory usage above 40% is orange and above 65% is red. Freeze rows during interaction; macOS app-helper actions target the owning app and verify actual exit, with process identity and system/self protection.
- Rebuild Overview around an explainable health score, CPU/memory live sample charts and storage capacity, direct process-sort/large-file navigation, and cumulative/daily cleanup value. Missing GPU/battery data is excluded from scoring.
- Extend queue/process unit tests and real Electron/UI regression coverage for concurrent discovery, owned-process termination, AI background work and provider onboarding.

### 简体中文

- 不同页面的扫描与确认清理按顺序排队，切页不再报另一个存储任务正在运行；显示等待状态，取消仅影响当前类别。
- 新增后台 AI 任务浮窗，支持排队／分析中／完成状态、新结果提示、取消重试；未配置供应商时保留任务，保存后自动继续；查看结果和配置后可返回原页面并保留筛选、勾选与滚动位置。操作按钮提供悬停和键盘聚焦提示。
- 进程默认只显示用户进程，按 CPU 降序；CPU／内存占用超过 40% 橙色、超过 65% 红色。交互时固定行位置；macOS 对应用辅助进程的退出操作作用于所属应用并验证实际退出，校验进程身份且保护系统和自身进程。
- 首页重做为可解释的健康度评分、CPU／内存实时采样图、存储容量及累计／每日整理价值图表；设备卡片直达对应排序的进程或大文件；缺失 GPU／电池数据不参与评分。
- 增补任务队列、进程身份与退出测试，以及真实 Electron 并发扫描、受控进程退出、AI 后台任务与供应商配置回归验证。

## 1.0.9 - 2026-11-26

### English

- Move Applications into Utilities and rebuild it as an application manager: OS logos, local size, real last-use metadata, search, sorting, unused/update filters, Open, Check updates, Update and Ask AI. Hide system apps by default and keep unknown activity dates explicit.
- Reuse deterministic Homebrew Cask, App Store and Sparkle discovery/install adapters through registered application IDs. Keep local inventory independent of network checks; distinguish completed installation from opening an external updater.
- Show uninstall file details inline with paths, sizes, rebuildable/personal-data labels and expandable directories. Related data stays unselected by default; directory/child selections are deduplicated and the complete app bundle remains required for uninstall.
- Make Help glyphs transparent and remove redundant help from Overview, Applications, Processes, History and Space explorer.
- Keep hidden/app-data inclusion checked for large files. Raise duplicate scanning's default and minimum to 10 MiB in the UI and IPC.
- Add a prominent Back to parent control and a scrollable list for treemap items too small to label. Chart area remains proportional to actual bytes, including extreme size differences.
- Extend UI and Electron smoke coverage, plus update-routing, descendant authorization and selection/usage regression tests.

### 简体中文

- 将应用入口移到实用工具，重做应用管理：真实 Logo、应用体积、最近使用时间、搜索排序、长期未用／可更新筛选、打开、检查更新、更新与询问 AI；默认隐藏系统应用，缺失使用记录明确显示未知。
- 通过已注册应用 ID 接入既有 Homebrew Cask、App Store 和 Sparkle 更新逻辑；本地清单不等待网络，区分已安装更新与打开外部更新器。
- 卸载明细直接展示路径、大小、可重建／个人数据标记，并可展开查看目录内容；关联数据默认不选，父子路径去重，卸载必须包含完整应用本体。
- 问号改为无背景小图标；首页、应用管理、进程、记录和空间分析移除多余帮助。
- 大文件默认勾选隐藏目录和应用数据；重复文件默认与最低阈值统一提高至 10 MiB，界面与 IPC 同步限制。
- 空间分析新增明显的返回上一级按钮，过小图块提供可滚动列表；图形面积仍按真实体积绘制，覆盖目录体积极度悬殊的情况。
- 补充界面、真实 Electron、更新方式、子路径授权与选择／使用时间回归测试。

## 1.0.8 - 2026-11-26

### English

- Keep scan results, filters, selections and directory navigation across workspace/AI switches. Large files, duplicates and disk analysis retain independent native sessions; a rescan replaces only its own session.
- Remove folder picking and scan the system drive in all file workspaces, including hidden/app-data locations by default. Existing protected-path and duplicate-survivor checks still apply.
- After cleanup, return to the remaining results and reconcile only confirmed successes across indexes. Retain failed items for review; show animated cleanup with actual processed-item progress.
- Add Show in folder and Ask AI to file, duplicate, directory, cleanup/privacy path and application-related rows. AI receives metadata with a return path to the original workspace.
- Update the homepage immediately with total organized bytes (permanent cleanup plus Trash), a 14-day cumulative line and daily bars. Preserve the full local ledger and distinguish permanently cleaned bytes from items still in Trash.
- Add native reconciliation, partial-failure/session and calendar aggregation regressions plus four-viewport and real Electron workflows.

### 简体中文

- 切换页面或进入 AI 后保留扫描结果、筛选、勾选和目录位置；大文件、重复文件、空间分析各自保留原生会话，重新扫描只替换当前类别。
- 移除选择文件夹入口，统一扫描系统磁盘，默认包含隐藏目录和个人应用数据；仍保留受保护路径与重复文件至少留一份的校验。
- 清理后回到剩余结果，只移除实际成功的项目并同步其他索引，失败项保留供检查；新增跟随实际处理数量推进的清理动画。
- 文件、重复副本、目录树、缓存／隐私路径及应用关联文件均提供打开位置和询问 AI，可返回原工作区；AI 解释使用文件元数据。
- 首页即时更新累计整理体积，增加最近 14 天累计折线图和每日柱状图；完整保存本地账本，分别展示永久清理与仍占用磁盘的废纸篓体积。
- 补充原生索引协调、部分失败、独立会话、自然日统计，以及四视口和真实 Electron 回归覆盖。

## 1.0.7 - 2026-11-25

### English

- Replaced explanatory page banners with compact headers and clickable Help; added large-file type filters and expandable duplicate, privacy and application hierarchies.
- Restored process icons, bidirectional sortable headers, user/system scope and inline actions. Moved the directory tree left of the disk chart; system-drive scans include Users.
- Removed the two-million-item cutoff. Compact parent/name records, efficient directory queues/child lookup, candidate-only projections and in-session verified hash caching reduce memory and focused duplicate latency. Duplicate defaults are visible: ≥200 KB, hidden/app-data inclusion optional.
- Real developer-home duplicate workload: 12.698 s total (524,692 enumerated; 816 groups); full home: 2,131,920 entries / 60.773 s. System drive: 3,682,623 / 99.773 s with inaccessible/skipped paths reported. These are local observations, not controlled MangoDisk comparisons.
- Fixed immediate duplicate-result loading, isolated scan purposes and added OS-icon fallback for bundles without ICNS resources. Bypassed hash-cache reads for recent files to handle equal-time NTFS writes, with an exact timestamp-preserving content-change regression. Stabilized Windows filesystem test timestamps.
- Updated bilingual docs, catalogs and UI smoke coverage; retained full content/path revalidation before Trash and the keep-one-copy guard.

### 简体中文

- 删除大段页面说明，改为紧凑表头和可点击问号；增加大文件类型筛选，以及重复文件、隐私记录和应用关联文件的展开层级。
- 恢复进程图标、表头双向排序、用户／系统筛选与行内操作；空间分析改为左目录树、右分布图，系统磁盘扫描包含 Users。
- 取消 200 万项上限，通过紧凑索引、目录队列、候选文件筛选和会话哈希缓存提速；重复扫描默认 ≥200 KB，隐藏目录和个人应用数据可勾选纳入。
- 本机默认重复扫描 12.698 秒，完整个人目录 213 万项／60.773 秒，系统磁盘 368 万项／99.773 秒；这些是本机观测，并非与 MangoDisk 的同条件比较。
- 修复快速扫描结果被重置及扫描用途混用；无 ICNS 的应用回退到系统图标。近期修改文件绕过哈希缓存，覆盖相同时间戳下内容变化的 Windows 回归。
- 同步中英文文档、语言资源和界面测试；移到废纸篓前仍完整校验内容、路径并至少保留一份重复文件。

## 1.0.6 - 2026-11-25

### English

- Rebuilt the storage product around large files, fully verified duplicates, an interactive treemap, explicit cache/privacy cleanup, application associations and persistent cleanup achievements.
- Added an independent Rust index with macOS bulk metadata, bounded workers, staged BLAKE3 hashing, cancellation, path/identity revalidation and portable Windows/Linux adapters.
- Retained user-configured AI, encrypted provider editing, confirmed plans and process management; added a dedicated live process workspace.
- Centralized Chinese/English resources, extracted 584 existing messages, added fallback/interpolation validation, redesigned navigation and verified four viewport layouts.
- Updated Zod and smol-toml to patched releases after the runtime audit.
- Added native architecture-aware packaging, three-OS verification and complete cross-platform release artifact collection. Windows/Linux runtime validation remains a CI boundary; app removal there uses the system package manager.

### 简体中文

- 以释放空间为核心重建首页、大文件、重复文件、可下钻空间分布图、缓存／隐私清理、关联文件卸载和持久化整理记录。
- 独立实现 Rust 索引，支持 macOS 批量元数据、有界并发、分阶段 BLAKE3 校验、取消、路径／身份复核与 Windows／Linux 适配。
- 保留自选模型、加密供应商配置与确认计划，进程管理改为独立实时工作区。
- 中英文资源集中管理，迁移 584 处既有文案，增加回退与插值校验；重设计导航并验证四种窗口尺寸。
- 将 Zod 与 smol-toml 更新到已修复的版本，通过运行时依赖审计。
- 增加按架构构建原生核心、三系统验证和全平台发布资产收集；Windows／Linux 运行验证由 CI 承担，卸载交由系统软件管理器。

## 1.0.5 - 2026-10-05

### English

- Fixed DuckDuckGo update detection when its static Sparkle appcast CDN is unavailable by falling back to the official macOS release tags on GitHub.
- Parsed Sparkle marketing versions separately from build numbers so same-version DuckDuckGo builds are compared correctly.

### 简体中文

- 修复 DuckDuckGo 的 Sparkle appcast 静态 CDN 不可用时无法检测更新的问题，改为回退到官方 GitHub macOS 发布标签。
- 将 Sparkle 的展示版本与构建号分开解析，正确比较同一展示版本下的 DuckDuckGo 构建更新。

## 1.0.4 - 2026-10-04

### English

- Fixed update discovery for receipt-backed applications such as DuckDuckGo that also publish a Sparkle appcast. Valid macOS App Store results remain preferred, while the appcast is now used when Apple has no matching macOS record.
- Added regression coverage for the App Store-to-Sparkle fallback selection.

### 简体中文

- 修复 DuckDuckGo 这类同时带有 Mac App Store 收据和 Sparkle 更新源的应用无法检测更新的问题。有效的 macOS App Store 结果仍优先，没有匹配记录时会回退到应用自己的 appcast。
- 新增 App Store 到 Sparkle 回退选择的回归测试。

## 1.0.3 - 2026-09-30

### English

- Fixed provider key editing so connection tests use the newly typed draft key, provider refreshes no longer erase unsaved edits, and a saved key is used by later requests after reopening Settings.
- Added Electron smoke coverage for key replacement, failed tests, encrypted persistence, and blank-key preservation.

### 简体中文

- 修复供应商密钥编辑：测试连接会使用刚输入的草稿密钥，刷新供应商列表不会再清空未保存的编辑内容，保存后重新打开设置时后续请求会使用新密钥。
- 新增 Electron 冒烟覆盖，验证密钥替换、失败测试、加密持久化和留空密钥保留逻辑。

## 1.0.2 - 2026-09-30

### English

- Changed CC Switch integration to a one-time, user-confirmed import. Imported providers are independent encrypted Memento copies that can be edited freely and are never synchronized, pruned, or written back to CC Switch.
- Added an explicit Settings action to copy CC Switch configurations again when the user chooses to do so.

### 简体中文

- 将 CC Switch 集成改为首次检测到配置时只询问一次、由用户确认的一次性导入。导入后的供应商会成为 Memento 独立加密副本，可以自由修改，不再同步、删除或回写 CC Switch。
- 设置页新增手动复制 CC Switch 配置入口，只有用户主动点击时才会再次读取。

## 1.0.1 - 2026-09-30

### English

- Added receipt-aware Mac App Store update detection through Apple's lookup service, so direct App Store installs such as DingTalk are detected even when `mas` is not installed.
- Distinguished updates that Memento can install from updates that require the App Store or the application's own updater, with matching card labels and filters.
- Hardened Homebrew Cask matching against the current `brew outdated --json=v2` field shape and ignored reports that are not newer than the installed version.

### 简体中文

- 新增基于 App Store 收据和 Apple 查询服务的更新检测，即使没有安装 `mas`，也能识别钉钉这类直接从 App Store 安装的软件更新。
- 区分 Memento 可直接完成的更新，以及需要打开 App Store 或应用自身更新器的更新，并在应用卡片和筛选器中明确展示。
- 兼容当前 `brew outdated --json=v2` 的字段形式，并忽略并未高于当前版本的误报。

Version 0.6.21 begins the rebuilt Memento Agent product line. Older entries are retained as historical records of the previous implementation.

0.6.21 版本开始记录从头重建的 Memento Agent 产品线；更早条目仅作为旧实现的历史记录保留。

## 1.0.0 - 2026-09-29

### English

- Clarified that Accessibility permission is only used to select Activity Monitor's Network panel automatically; the rest of the scan and cleanup workflow does not require it.
- Widened the default macOS window so application cards keep comfortable space for Agent, update, and management actions.
- Made Overview application-analysis shortcuts open Applications with the Unused or Updates available filter already selected.
- Marked the System process label in red in the live process list.

### 简体中文

- 明确说明“辅助功能”权限仅用于自动切换活动监视器的“网络”面板，扫描和清理主流程不依赖此权限。
- 调宽 macOS 默认窗口，给应用卡片中的 Agent、更新和管理操作留出更舒适的空间。
- 概览页应用分析中的“不常用”和“需要更新”数字现在会带着对应筛选条件进入应用管理。
- 进程列表中的“系统进程”标签改为红色，强化风险提示。

## 0.7.15 - 2026-09-29

### English

- Added direct application updates for Homebrew Casks, Mac App Store apps, and Sparkle appcasts. Sparkle archives are downloaded over HTTPS, checked against the current bundle identity and signing team, verified with strict codesign validation, and installed atomically when the appcast provides a package URL.
- Hid terminal startup diagnostics that have no registered fix from the actionable optimization list, so reference-only findings no longer look selectable.
- Increased process-list typography and row spacing in Overview for easier reading.
- Updated the updater, Renderer, documentation, and UI smoke coverage together.

### 简体中文

- 应用管理支持直接更新 Homebrew Cask、Mac App Store 和 Sparkle appcast 应用。Sparkle 更新包通过 HTTPS 下载，并校验 Bundle ID、签名团队和严格代码签名后再原子替换应用。
- 命令行启动优化只展示有已注册修复操作的项目；仅供查看的诊断不会再出现在可操作列表中。
- 调大概览页进程列表字号并增加行间距，提升可读性。
- 同步更新更新器、渲染层、文档和 UI 冒烟覆盖。

## 0.7.14 - 2026-09-29

### English

- Matched Mole's application activity strategy: read Spotlight `kMDItemLastUsedDate` first, then use the `.app` bundle modification time when Spotlight has no usage record.
- Added date validation and humanized application ages into day, week, month, and year units so older apps show values such as “7 months ago” or “2 years ago”.
- Documented that bundle mtime is an activity estimate tied to installation or update changes, not an exact launch event.

### 简体中文

- 对齐 Mole 的应用活跃时间策略：优先读取 Spotlight 的 `kMDItemLastUsedDate`，没有使用记录时使用 `.app` 包目录的修改时间兜底。
- 增加日期有效性校验，并将应用时间显示为天、周、月、年前，让旧应用可以显示“7 个月前”“2 年前”。
- 在本地 Agent 文档中说明包目录修改时间是安装或更新活动的估算值，不代表精确的启动事件。

## 0.7.13 - 2026-09-29

### English

- Added a compact animated progress bar to Overview's Application analysis card while the first inventory scan is running.
- Made application cards open the app when clicked or activated with the keyboard, removing the space-consuming standalone Open action.
- Moved update status into the application title area as a compact badge and kept update actions available without covering the card.

### 简体中文

- 概览页首次扫描应用时，在“应用分析”卡片内显示紧凑的动画进度条。
- 应用卡片支持鼠标点击和键盘激活打开应用，移除占空间的独立“打开”按钮。
- 将更新状态移到应用标题下方，用紧凑徽标标识，避免顶部标签遮挡内容并保留更新操作。

## 0.7.12 - 2026-09-29

### English

- Expanded application update detection beyond Homebrew Cask to Mac App Store apps through `mas` and Sparkle apps that publish a signed appcast; update actions use the matching package manager or open the app's updater.
- Overview now starts the application scan so application counts and process logos are available on first load, including Memento's own bundle icon.
- Network navigation now opens Activity Monitor and attempts to select its Network panel.

### 简体中文

- 应用更新检测不再只支持 Homebrew Cask：安装 `mas` 时可识别 Mac App Store 更新，也支持发布 Sparkle appcast 的应用；更新按钮会调用对应包管理器或打开应用自带更新器。
- 概览页进入时即启动应用扫描，首次加载就能显示应用统计和进程 Logo，也能显示 Memento 自身图标。
- 网络卡片现在打开活动监视器，并尝试直接切换到网络面板。

## 0.7.11 - 2026-09-29

### English

- Reworked Overview cards: replaced Performance with Application analysis, added click-throughs to Applications, Disk analysis, and macOS Battery/Network settings, and made CPU/Memory cards jump to the sorted process list.
- Replaced the high-usage process block with a larger process list sourced from up to 100 live processes, with User/System filters and distinct visual markers.
- Added Homebrew Cask update detection and per-application update actions where a safe package-manager source is available.
- Terminal startup diagnostics can now open the related shell configuration even when no automatic edit is safe.
- Updated Renderer, main-process IPC, documentation, and UI smoke coverage for these interactions.

### 简体中文

- 重做概览卡片：用“应用分析”替换“性能状态”，增加应用管理、磁盘分析和 macOS 电池/网络设置入口；CPU、内存卡片会跳到对应排序的进程列表。
- 用更完整的进程列表替换“高占用进程”板块，最多展示 100 个实时进程，支持用户/系统筛选，并用不同颜色标识。
- 增加 Homebrew Cask 更新检测；存在安全包管理来源的应用会显示更新按钮。
- 命令行启动诊断即使没有安全的自动修改，也可以打开相关 shell 配置文件查看和处理。
- 同步更新渲染层、主进程 IPC、文档和 UI 冒烟覆盖。

## 0.7.10 - 2026-09-28

### English

- Added matching application logos to Overview process rows when a sampled command belongs to an installed app bundle.
- Promoted Terminal startup optimization to a first-class primary module alongside Applications and Disk analysis; Cleanup now keeps only storage and background-service categories.
- Reworked cleanup execution feedback into an animated per-item progress surface. Completed and failed items remain visible with their messages, and failed registered operations can be retried as a smaller batch.
- Updated the Renderer, product documentation, and four-viewport UI smoke coverage for the new navigation and execution states.

### 简体中文

- 首页进程列表现在会在采样命令属于已安装应用时展示对应应用图标。
- 将命令行启动优化提升为与应用管理、磁盘分析同一级的主模块；清理页保留存储和后台服务分类。
- 清理执行反馈改为逐项动画进度，完成和失败项目都会保留并显示具体消息；失败的已注册操作可以单独重试。
- 同步更新渲染层、产品文档和四视口 UI 冒烟覆盖。

## 0.7.9 - 2026-09-28

### English

- Fixed the high-severity `js-yaml` advisory in the shipped `electron-updater` dependency chain by pinning its 4.x transitive dependency to `4.3.2`; the same safe patch is applied to Electron Builder's packaging tree.
- Added a runtime audit check to the release verification for this dependency update; the shipped dependency audit is clean.

### 简体中文

- 修复随应用发布的 `electron-updater` 依赖链中的 `js-yaml` 高危公告，将 4.x 间接依赖固定到安全版本 `4.3.2`；Electron Builder 的打包依赖树也同步使用该补丁版本。
- 为本次依赖更新补充运行时审计验证，应用实际发布依赖的审计结果已清零。

## 0.7.8 - 2026-09-28

### English

- Preserved Cleanup selections when opening an isolated AI explanation and returning to the source category.
- Added dedicated Cleanup menu categories for background services and terminal startup findings, including registered service actions and reversible shell configuration fixes.
- Added smoke coverage for selection restoration and service/terminal category visibility.

### 简体中文

- 进入独立 AI 解释并返回清理页时，保留原先已经勾选的清理项目。
- 清理菜单新增“后台服务”和“命令行启动项”，分别展示已注册的服务操作和可撤销的 shell 配置修复。
- 新增勾选状态恢复以及后台服务、命令行启动项菜单可见性的烟雾测试。

## 0.7.7 - 2026-09-28

### English

- Added bounded developer project artifact discovery for rebuildable folders such as `node_modules`, `target`, `build`, `dist`, `.build`, framework caches, test coverage, and project DerivedData. Project roots are inferred from common development folders and manifests; recent outputs and directories containing nested repositories or deployment key material remain protected from default selection.
- Outside-rule clues with a registered target can now be explicitly moved to Trash after confirmation instead of being display-only. The main process revalidates the target, project boundary, type, modification time, and protected entries before moving it.
- Added a staged Applications loading surface with animated skeleton cards and scan progress. Existing results remain visible during later refreshes, and scan failures provide a retry action.

### 简体中文

- 新增有边界的开发者项目产物扫描，识别 `node_modules`、`target`、`build`、`dist`、`.build`、框架缓存、测试覆盖率和项目 DerivedData 等可重建目录。项目根目录来自常见开发目录和项目清单；近期产物、包含嵌套仓库或部署密钥的目录会受保护，不会默认选择。
- 有已注册目标的“规则外线索”现在可以在明确确认后移到废纸篓，不再只是展示。主进程执行前会重新校验目标、项目边界、类型、修改时间和受保护内容。
- 应用管理新增分阶段加载界面、骨架卡片和扫描进度；后续刷新会保留已有列表，扫描失败时提供重试入口。

## 0.7.6 - 2026-09-28

### English

- Fixed the macOS updater remaining in the Installing state when Keep in menu bar was enabled. Update installation now marks the process as quitting before `quitAndInstall`, so the tray close handler cannot intercept the updater shutdown.

### 简体中文

- 修复开启“关闭后驻留菜单栏”时更新一直停留在“安装中”的问题。开始安装前会先标记应用即将退出，避免驻留逻辑拦截更新器关闭流程。

## 0.7.5 - 2026-09-28

### English

- Aligned Overview disk availability with macOS's native volume capacity estimate, including purgeable space, with decimal GB formatting and an explicit explanation in the disk card.
- Added parser, Renderer, documentation, and four-viewport UI coverage for the macOS capacity reading.

### 简体中文

- 概览磁盘可用空间改为使用 macOS 原生宗卷容量估算，包含可清除空间，并按十进制 GB 显示；磁盘卡片明确说明统计口径。
- 新增 macOS 容量解析器、渲染层、文档和四视口 UI 覆盖。

## 0.7.4 - 2026-09-23

### English

- Focused process prompts now render registered Quit process and Force quit process actions in Agent results. The main process revalidates ownership, the live command, and protected system boundaries before registering or executing either action.
- Enlarged the Overview CPU and memory Top 5 pie charts and removed the inner TOP label so the chart area stays clear.

### 简体中文

- 针对进程询问 AI 时，Agent 结果现在会展示已注册的“退出进程”和“强制退出进程”操作；主进程在注册和执行前都会重新校验进程所有者、实时命令和系统保护边界。
- 放大概览中的 CPU、内存 Top 5 饼图，并移除饼图内部的 TOP 文案，让图形区域更清晰。

## 0.7.3 - 2026-09-23

### English

- Stabilized the live Overview process list during pointer and keyboard interaction. The current row order and action menu remain fixed across refresh ticks, then resume live updates when focus leaves the panel.
- Added a UI smoke assertion that keeps a process action menu open across a refresh interval.

### 简体中文

- 稳定概览实时进程列表的交互：鼠标或键盘焦点位于列表内时，当前行顺序和操作菜单跨刷新保持不变，离开后恢复实时更新。
- 新增 UI 冒烟断言，验证进程操作菜单跨刷新周期仍保持打开。

## 0.7.2 - 2026-09-23

### English

- Expanded Overview high-usage process monitoring with name, CPU, and memory sorting plus CPU/memory Top 5 pie charts.
- Added process actions for Ask AI, copying the process name or PID, and graceful or force termination of non-system processes. Main-process validation rechecks ownership, live command path, and protected system boundaries before termination.
- Added deterministic demo coverage, Electron preload checks, and four-viewport UI smoke coverage for process charts and action menus.

### 简体中文

- 概览高占用进程新增按名称、CPU 和内存排序，并用两张饼图展示 CPU/内存 Top 5。
- 新增询问 AI、复制进程名称或 PID，以及退出/强制退出非系统进程的操作；主进程在执行前重新校验进程所有者、实时命令路径和系统保护边界。
- 补充确定性 demo、Electron preload 检查和四视口 UI 冒烟覆盖，验证进程图表与操作菜单。

## 0.7.1 - 2026-08-04

### English

- Reorganized the primary macOS product around Overview, Cleanup, Applications, and Disk analysis. Overview now presents live health, processor, graphics, memory, battery, disk, network, and process signals without making AI a prerequisite.
- Rebuilt Cleanup as a deterministic category workspace with Safe cleanup and Review first modes, safe-by-default selection, one confirmed batch execution, precise partial-success reconciliation, and non-selectable outside-rule clues. AI is limited to an optional explanation action on each finding.
- Added one shared cleanup-rule registry for both discovery and execution, covering explicit macOS, browser, Electron client, developer-tool, diagnostic, and simulator caches. Expanded dynamic discovery to all eligible application caches and bounded third-party Sandbox/Group Container cache folders, with Apple and credential identities protected.
- Removed the first-80 cache measurement limit and now rank candidates after complete eligible measurement. Real-device scan coverage increased from about 26.1 GB to 44.6 GB of trusted reclaimable data while remaining around nine seconds on the development Mac.
- Added rule-registry, symlink-ancestor, batch UI, Overview monitor, four-viewport, and real Electron regression coverage.

### 简体中文

- macOS 主产品结构调整为“概览、清理、应用管理、磁盘分析”。概览直接展示健康度、处理器、图形、内存、电池、磁盘、网络和进程状态，不把 AI 作为前置条件。
- 清理重做为确定性分类工作台，提供“安全清理”和“需要确认”两种模式；安全项默认选择，批量执行只确认一次，部分成功时精确更新结果，规则外弱线索不可勾选。AI 只保留为单项解释入口。
- 扫描与执行改为共用同一个清理规则注册表，覆盖 macOS、浏览器、Electron 客户端、开发工具、诊断和模拟器缓存；动态发现扩展到全部合格应用缓存，以及受限的第三方 Sandbox/Group Container 缓存目录，并保护 Apple 与凭据类身份。
- 移除只测量前 80 个缓存目录的限制，改为完成全部合格路径测量后再按价值排序。开发机实扫的可信可释放空间从约 26.1 GB 提升到 44.6 GB，总耗时仍保持在约 9 秒。
- 新增规则注册表、符号链接祖先、批量清理界面、概览监控、四视口和真实 Electron 回归覆盖。

## 0.7.0 - 2026-08-04

### English

- Rebuilt Health around explicit system status, safely reclaimable bytes, actionable findings, and weak review clues. Unmatched hidden Home/Application Support directories no longer reduce health, inflate reclaimable space, or affect the sidebar count.
- Added required finding confidence, stable reason codes, and estimate quality, backed by a shared pure trust policy and regression tests. Scans now report section/total timings and stable diagnostic codes.
- Changed startup to open the deterministic Health workflow. Scanning, trusted finding review, direct execution, and history work without a model provider; AI remains an optional explanation and planning layer.
- Added SQLite schema v4 with an Agent-independent maintenance ledger. Direct actions, disk-browser Trash, terminal fixes/restores, application removal, and Agent execution now record per-operation status, estimates, recovery availability, messages, and stable errors.
- Reworked History into Maintenance and Agent tabs, with local recovery-location actions and record-only deletion that never modifies filesystem targets or backup material.
- Added a security policy, contribution contract, private vulnerability route, bug form, privacy-conscious false-positive form, and pull-request safety checklist.
- Restricted public Releases to eight macOS assets and two DMG checksums. Windows and Linux remain temporary internal CI portability artifacts and are no longer published as supported products.

### 简体中文

- 电脑体检改为明确区分系统状态、安全可释放空间、可行动问题和弱审查线索；未匹配到身份的 Home/Application Support 隐藏目录不再扣健康分、虚增可释放空间或影响侧栏数量。
- Finding 新增必填置信度、稳定 reason code 和估算质量，并由共享纯策略与回归测试约束；扫描结果同时提供分模块/总耗时和稳定诊断码。
- 启动后直接进入确定性体检；扫描、可信发现审查、直接执行和历史查看均不依赖模型，AI 只作为可选的解释与计划层。
- SQLite 升级到 schema v4，新增独立于 Agent 对话的统一维护账本；直接操作、磁盘废纸篓、终端优化/恢复、应用移除和 Agent 执行都会逐项记录状态、估算、恢复可用性、消息与稳定错误码。
- 历史页拆为“维护账本”和“Agent 对话”，支持打开本机恢复位置；删除维护历史只删除审计记录，不会处理文件系统目标或备份材料。
- 新增安全策略、贡献合同、私密漏洞入口、Bug 表单、保护隐私的误报表单和 PR 安全检查清单。
- 公开 Release 收敛为 8 个 macOS 资产与 2 条 DMG 校验和；Windows/Linux 只保留临时内部 CI 可移植性产物，不再作为正式产品发布。

## 0.6.60 - 2026-08-03

### English

- Fixed public release collection for Linux x64 packages, whose native Electron Builder names use `x86_64` for AppImage and `amd64` for DEB instead of the repository's published `x64` convention.
- Normalized Linux x64 installer names and both references in `latest-linux.yml` during collection while preserving the package hashes used by the updater.
- Reworked release-collector fixtures to match real GitHub Actions output and assert the final canonical filenames, manifest URLs, 19-asset count, and eight installer checksums.

### 简体中文

- 修复 Linux x64 公开发布产物的收集问题：Electron Builder 生成的 AppImage 使用 `x86_64`、DEB 使用 `amd64`，与仓库对外发布约定的 `x64` 名称不同。
- 收集阶段现在会统一 Linux x64 安装包名称，并同步重写 `latest-linux.yml` 中的两个引用，同时保留自动更新校验所需的包哈希。
- 发布收集器测试改为使用 GitHub Actions 的真实产物名称，并校验最终规范名称、清单 URL、19 个发布资产及 8 条安装包校验和。

## 0.6.59 - 2026-08-03

### English

- Applied the same parallel, read-only credential, endpoint, and exact-model validation used by local AI discovery to the explicit CC Switch import action; unusable Claude, Codex, and Gemini suppliers are now filtered before persistence.
- Added managed synchronization for deterministic `cc-switch-*` providers. Re-importing removes entries that fail validation or were deleted from CC Switch and safely promotes a remaining provider when the removed entry was the default.
- Extended CC Switch import results and Settings feedback with rejected and removed counts while keeping credentials in the main process, and added focused validation, SQLite pruning, default-promotion, and UI-copy regression coverage.

### 简体中文

- 用户主动触发“导入 CC Switch”后，现在也会并行执行与本机 AI 配置相同的只读校验；密钥、服务地址和指定模型全部通过后才会保存，无法使用的 Claude、Codex 和 Gemini 供应商会被过滤。
- 为确定性的 `cc-switch-*` 供应商新增托管同步；再次导入会移除校验失败或已从 CC Switch 删除的条目，如果移除的是默认供应商，会安全选择一个剩余配置作为默认。
- CC Switch 导入结果与设置页提示新增过滤和移除数量，密钥仍只保留在主进程；同时补充共享校验、SQLite 清理、默认项迁移和界面文案回归覆盖。

## 0.6.58 - 2026-08-03

### English

- Changed local Claude, Codex, Gemini, and Grok configuration discovery from structural field checks to parallel, read-only provider validation. Credentials, endpoints, and exact configured models must now pass the provider's model catalog before import.
- Rejected unauthorized, unreachable, unsupported-catalog, and unavailable-model configurations without sending credentials to the Renderer or making a model-generation request.
- Added managed synchronization for deterministic `local-config-*` providers. A rescan removes earlier imports that still fail validation and safely promotes a remaining provider if the removed configuration was the default.
- Added a `local_ai_config_import_v2` upgrade marker so existing installations revalidate the untested imports created by version 0.6.56 once, plus focused discovery and SQLite synchronization regression tests.

### 简体中文

- 本机 Claude、Codex、Gemini 和 Grok 配置发现不再只检查字段完整性，改为并行请求供应商只读模型列表；密钥、服务地址和指定模型全部通过后才会导入。
- 认证失败、无法访问、不支持模型列表或指定模型不可用的配置会被过滤；密钥不会进入渲染层，也不会为校验发起模型生成请求。
- 为确定性的 `local-config-*` 供应商新增托管同步；再次扫描会移除仍未通过校验的旧导入，如果移除的是默认供应商，会安全选择一个剩余配置作为默认。
- 新增 `local_ai_config_import_v2` 升级标记，让现有安装对 0.6.56 导入但未测试的配置执行一次重新校验，并补充发现与 SQLite 同步回归测试。

## 0.6.57 - 2026-08-03

### English

- Fixed manual and hourly update checks when the latest public release predates the installed app and does not contain updater metadata. Memento now compares the stable GitHub release version first and reports the installation as up to date without requesting a missing manifest.
- Replaced raw updater HTTP exceptions with concise localized recovery messages while preserving automatic background download when a genuinely newer release is available.
- Restored the Settings update action to a stable compact size, kept long status text inside its own wrapping region, and added accessible error announcements plus visual size regression coverage.
- Made the repository's UI development contract self-contained after removal of the external prototype directory.

### 简体中文

- 修复最新公开版本早于当前安装版本且不包含更新元数据时，手动和每小时更新检查报错的问题。Memento 现在会先比较 GitHub 稳定版本；无需更新时直接显示已是最新版本，不再请求缺失的清单。
- 不再向界面暴露原始更新器 HTTP 异常，改为简短的本地化恢复提示；确有新版本时仍会自动在后台下载。
- “设置”中的更新操作恢复为尺寸稳定的紧凑按钮，长状态文字会在独立区域换行，并新增无障碍错误播报与按钮尺寸视觉回归检查。
- 删除外部原型目录后，将仓库 UI 开发契约调整为自包含。

## 0.6.56 - 2026-07-31

### English

- Replaced the one-time automatic CC Switch import with local discovery of usable Claude, Codex, Gemini, and Grok API configurations. Malformed, incomplete, OAuth-only, and unsupported session-token configurations are filtered without exposing credentials to the Renderer.
- Kept CC Switch as an explicit optional import, with idempotent synchronization shared by both import paths and a new one-time local-discovery marker for existing installations.
- Reworked provider setup around named providers with managed protocols, official endpoints, and Memento-tested recommended models. Model selection, manual model IDs, and custom endpoints now live under Advanced settings, and saved models are never silently replaced by discovery results.
- Made default and deletion actions explicit. The UI now explains which provider and model new Agent tasks use, requires confirmation before deletion, and states that external Claude, Codex, Gemini, Grok, and CC Switch configurations are not modified.

### 简体中文

- 首次启动不再自动读取 CC Switch，改为发现本机可用的 Claude、Codex、Gemini 和 Grok API 配置；损坏、不完整、只有 OAuth 或使用不受支持会话令牌的配置会被过滤，密钥不会进入渲染层。
- CC Switch 保留为用户主动触发的可选导入；两种导入路径共用幂等同步，并为现有安装新增一次性本机配置发现标记。
- 模型供应商设置改为选择明确的供应商，由 Memento 管理协议、官方服务地址和经过测试的推荐模型；模型选择、手动模型 ID 与自定义地址移入高级设置，模型发现不会静默替换已经保存的模型。
- “设为默认供应商”和“删除配置”现在明确说明影响；删除前必须确认，并明确不会修改 Claude、Codex、Gemini、Grok 或 CC Switch 中的原始配置。

## 0.6.55 - 2026-07-31

### English

- Replaced update notifications and the floating Release-page notice with hourly automatic checks and background package downloads.
- Added a compact version-adjacent progress control that becomes an Update button after download and installs the package before restarting Memento.
- Added typed updater states, accessible status text, retry handling, and regression coverage for download, ready, installation, error, and unsupported-package paths.
- Extended the release pipeline with signed-app macOS ZIPs, updater blockmaps, architecture-aware metadata merging, and strict validation of all 19 release assets while retaining checksums for the eight user-facing installers.

### 简体中文

- 移除系统更新通知和跳转 Release 页的悬浮提示，改为每小时自动检查并在后台下载新版本。
- 在侧边栏版本号旁新增紧凑的下载进度控件；下载完成后变为“更新”按钮，点击即可安装并重启 Memento。
- 新增类型化更新状态、无障碍状态文本、重试处理，以及下载、就绪、安装、错误和不支持安装包路径的回归测试。
- 发布流程新增包含已签名应用的 macOS ZIP、更新块映射、分架构元数据合并和 19 个发布资产的严格校验，同时继续只为 8 个面向用户的安装包生成校验和。

## 0.6.54 - 2026-07-31

### English

- Switched macOS packages from ad-hoc signing to the project Developer ID Application certificate with Hardened Runtime enabled.
- Added isolated temporary-keychain certificate import and Apple ID notarization to both Intel and Apple Silicon GitHub Actions builds.
- Made the final DMG receive its own Developer ID signature, Apple notarization submission, and stapled ticket before artifact upload.
- Strengthened release verification to require the expected signing authority and Team ID, strict app and DMG signatures, successful Gatekeeper assessments, and valid stapled tickets.

### 简体中文

- macOS 安装包从 ad-hoc 签名切换为项目 Developer ID Application 证书签名，并启用 Hardened Runtime。
- Intel 与 Apple Silicon GitHub Actions 构建新增隔离临时钥匙串证书导入和 Apple ID 公证。
- 最终 DMG 在上传前会单独完成 Developer ID 签名、Apple 公证提交和票据装订。
- 发布验证现在强制检查预期签名主体与 Team ID、应用和 DMG 严格签名、Gatekeeper 结果以及装订票据。

## 0.6.53 - 2026-07-31

### English

- Fixed Apple Silicon packages being reported as damaged because the arm64 application bundle contained only linker signatures instead of a valid complete bundle signature.
- Made macOS packaging explicitly apply an ad-hoc signature to the app, nested frameworks, and helper applications without using unrelated certificates, while disabling Hardened Runtime for compatibility with ad-hoc Electron signatures.
- Added release verification that mounts each final DMG and checks its checksum, package version, executable architecture, bundle identifier, and strict deep code signature before upload.
- Reworked the bilingual README and release documentation, removed obsolete server-era screenshots, and cleaned generated local build artifacts.

### 简体中文

- 修复 Apple Silicon 安装包因 arm64 应用只有链接器签名、缺少完整应用包签名而被 macOS 提示“已损坏”的问题。
- macOS 打包现在会明确对主应用、嵌套 Framework 和 Helper 应用执行 ad-hoc 签名，不使用无关证书；同时关闭与 Electron ad-hoc 签名不兼容的 Hardened Runtime。
- 发布流程新增最终 DMG 挂载验证，上传前检查镜像校验和、应用版本、可执行架构、Bundle ID 和严格深层代码签名。
- 重写中英文 README 与发布文档，移除旧服务端时期的过时截图，并清理本地生成的构建产物。

## 0.6.52 - 2026-07-31

### English

- Added deterministic detection of stale literal `*_HOME` exports in zsh startup files. Focused service analysis now correlates registered terminal fixes and keeps them visible in the same result as optional plan items, including old `POSTGRESQL_HOME` paths found while inspecting PostgreSQL 14.
- Added filtered select-all and confirmed bulk deletion to Task History. The main process validates every selected run before deleting all records and cascaded tool calls in one SQLite transaction.
- Extended review-only leftover discovery to first-level directories in `~/Library/Application Support`, retaining the 30-day age gate, installed app and CLI identity filtering, directory-only scope, symlink rejection, and explicit Apple/shared-data protection.
- Added **Ask AI** to disk-browser directory context menus. The main process resolves the opaque scanned node, provides focused shallow evidence, registers Trash only for validated targets, revalidates before execution, and removes the completed subtree without rescanning the disk.
- Synchronized the interactive prototype, bilingual product documentation, release notes, tests, and release examples for version 0.6.52.

### 简体中文

- 新增 zsh 启动文件中过期字面量 `*_HOME` 导出的确定性检测。聚焦分析服务时会关联已注册的终端修复，并把它作为同一结果中的可选计划项；例如分析 PostgreSQL 14 时发现旧的 `POSTGRESQL_HOME` 路径。
- 任务记录新增当前筛选结果全选和确认后批量删除；主进程先验证全部所选任务，再用一个 SQLite 事务删除任务及级联工具调用记录。
- 需要确认的卸载残留扫描扩展到 `~/Library/Application Support` 一级目录，继续执行 30 天门槛、已安装应用与 CLI 身份过滤、仅目录、拒绝符号链接以及 Apple/共享数据保护。
- 磁盘浏览目录右键菜单新增“询问 AI”。主进程解析不透明扫描节点、提供聚焦浅层证据，只为通过校验的目标注册废纸篓操作，执行前再次校验，并在不重扫磁盘的情况下移除已完成子树。
- 同步更新交互原型、中英文项目文档、发布说明、测试和 0.6.52 发布示例。

## 0.6.51 - 2026-07-31

### English

- Made successful direct Storage cleanup remove the exact originating finding by its stable candidate ID, in addition to reconciling the completed operation ID.
- Changed the health-score destination from a narrow anomaly category to the module containing the most actionable findings. The button now names that destination and its visible count; Services opens in the broad All view.
- Added unit and browser regressions for a 37-to-1 Storage/Services split and for removing exactly one permanently cleaned finding from the current list.

### 简体中文

- 存储建议直接清理成功后，除核对已完成操作 ID 外，还会按稳定候选项 ID 精确移除发起操作的当前行。
- 电脑体检评分入口不再跳进只有少量项目的异常子分类，改为打开可执行建议最多的模块；按钮会直接说明目标模块和可见数量，后台服务统一打开“全部”。
- 新增存储 37 项、服务 1 项时的目标选择单元测试，以及永久清理后当前列表只移除一行的浏览器回归检查。

## 0.6.50 - 2026-07-31

### English

- Replaced the hidden-artifact ownership table with dynamic Agent evidence correlation. Focused analysis now matches exact identity tokens across storage, background services, installed applications, allowlisted filesystem names, package receipts, shallow target entries, and redacted shell references.
- Added explicit `confirmed-local`, `strong-signature`, and `unconfirmed` evidence levels. General model knowledge may explain an exact product name, but local state claims must remain tied to observed evidence.
- Split background-service resource findings into separate high-CPU and high-memory categories while retaining exact runtime metrics in each result.
- Replaced the ambiguous health-score message with a concrete review action that opens the highest-priority finding category.
- Restricted automatic Storage cleanup findings to directories. Personal files under Downloads, Desktop, and Movies and the Docker virtual-disk file remain visible only in the user-initiated Disk browser.
- Added regression coverage for dynamic Cisco correlation, shell-secret redaction, independent CPU and memory thresholds, directory-only hidden cleanup, actionable health review, and personal-file exclusion.

### 简体中文

- 移除隐藏配置归属表，改为 Agent 动态关联证据。聚焦分析现在会按精确身份 token 关联存储项、后台服务、已安装应用、受限目录文件名、软件包收据、目标目录浅层结构和已脱敏的 shell 引用。
- 新增“本机确认”“明确签名”“未确认”三级证据。模型可以用通用知识解释明确产品名，但关于本机状态的结论必须基于现场证据。
- 后台服务资源异常拆分为 CPU 占用异常和内存占用异常，并继续展示精确运行指标。
- 电脑体检评分不再显示含糊的“建议进一步检查”，改为可点击的明确待确认项入口，并自动打开最高优先级分类。
- 自动存储清理建议现在只生成目录候选；下载、桌面、影片中的个人文件和 Docker 虚拟磁盘文件只在用户主动打开的磁盘浏览中显示。
- 新增 Cisco 动态关联、shell 密钥脱敏、CPU/内存独立阈值、隐藏目录限制、体检操作入口和个人文件排除的回归覆盖。

## 0.6.49 - 2026-07-31

### English

- Changed direct Storage cleanup to finish with a compact three-stage feedback sequence of about three seconds. Successful registered operations update the current candidate list without blocking on a full computer scan; service, terminal, and confirmed Agent-plan operations retain full verification scans.
- Added deterministic ownership metadata for known hidden configuration directories. `.lingma` is now identified as Alibaba Cloud Tongyi Lingma and described as an AI coding-assistant configuration directory that an IDE extension or command-line tool may still use.
- Required specific storage-item and background-service analyses to begin by directly identifying the product, vendor, and purpose from scan evidence. Unknown ownership is stated explicitly instead of guessed.
- Fixed the Agent task switcher to use conversation IDs rather than individual run IDs, so follow-up questions remain in one tab while explicit new tasks and isolated module analyses stay separate.
- Added unit and browser regression coverage for known configuration identity, conversation-level task tabs, and the three-second direct-storage feedback window.

### 简体中文

- 存储空间的直接清理改为约 3 秒的紧凑三阶段反馈。已注册操作成功后直接更新当前候选列表，不再阻塞等待整机重扫；服务、终端和 Agent 确认计划仍保留完整复检。
- 为已知隐藏配置目录增加确定性归属信息；`.lingma` 现在明确识别为阿里云「通义灵码」，并说明它是仍可能被 IDE 插件或命令行工具使用的智能编码助手配置目录。
- 分析具体存储项或后台服务时，Agent 必须根据扫描证据在第一句话直接说明产品、厂商和用途；无法确认归属时明确说未知，不再猜测。
- 修复 Agent 任务切换器按单次运行 ID 建标签的问题，改为按会话 ID 管理；同一会话的后续提问保留在一个标签，明确新任务和业务模块隔离分析仍分别显示。
- 新增已知配置识别、会话级任务标签和存储直接操作三秒反馈窗口的单元与浏览器回归覆盖。

## 0.6.48 - 2026-07-31

### English

- Fixed hidden Home leftover detection so existing command-line tools are treated as installed software instead of relying only on the macOS application inventory.
- Indexed executable names from the inherited `PATH`, Homebrew bin directories, and common user-level bin directories before classifying hidden configuration candidates.
- Added a regression fixture and real-scan assertion proving that an installed `ipatool` command suppresses the `~/.ipatool` cleanup finding.
- Updated candidate copy and bilingual storage documentation to describe both application and command matching.

### 简体中文

- 修复 Home 隐藏残留判断，不再只依赖 macOS 应用清单；仍然存在的命令行工具也会被视为已安装软件。
- 在分类隐藏配置候选项之前，索引当前 `PATH`、Homebrew bin 目录和常见用户级 bin 目录中的可执行命令名称。
- 新增回归夹具和真实扫描断言，确保 `ipatool` 命令存在时不会再建议清理 `~/.ipatool`。
- 同步更新候选项文案和中英文存储说明，使其明确包含应用与命令两类匹配。

## 0.6.47 - 2026-07-31

### English

- Added review-only scanning for hidden application data directly under the user's Home directory and one level below `.config`, `.cache`, and `.local/share`.
- Hidden items must be unchanged for at least 30 days and must not clearly match an installed application's name, bundle ID, executable, or URL scheme; shell, credential, package-manager, and container roots remain protected.
- Added a dedicated reversible `trash-home-artifact` action that revalidates the exact real parent, file type, and modification time before moving a confirmed item to Trash.
- Added regression coverage and real-scan smoke reporting for unmatched hidden data, then updated the bilingual storage and release documentation.

### 简体中文

- 新增 Home 目录隐藏应用数据扫描，覆盖 Home 根目录的隐藏项目以及 `.config`、`.cache`、`.local/share` 的一级子项目，并统一标记为需要人工确认。
- 候选项必须至少 30 天未修改，且不能与已安装应用的名称、Bundle ID、可执行文件或 URL 协议明确匹配；shell、凭据、包管理器和容器根目录继续受到保护。
- 新增可恢复的 `trash-home-artifact` 动作，执行前重新校验精确的真实父目录、文件类型和修改时间，确认后只移到废纸篓。
- 补充隐藏残留回归测试和真实扫描冒烟摘要，并同步更新中英文存储与发布文档。

## 0.6.46 - 2026-07-31

### English

- Fixed Antigravity connection probes by declaring `connection_probe` as a strict tool, so the Vercel Google adapter actually sends Gemini `VALIDATED` mode instead of permissive `AUTO`.
- Kept the gateway-compatible `auto` tool choice while requiring schema-valid function calls; no separate Antigravity SDK is needed.
- Added a request-level two-step regression test that verifies `VALIDATED`, executes the probe, sends its `functionResponse`, and switches the continuation request to `NONE`.
- Updated the English and Simplified Chinese provider documentation and release metadata for the corrected protocol behavior.

### 简体中文

- 将 `connection_probe` 声明为严格工具，修复 Antigravity 连接探针，使 Vercel Google 适配器实际发送 Gemini `VALIDATED`，不再退化为宽松的 `AUTO`。
- 保留网关兼容的 `auto` 工具选择，同时要求函数调用符合 Schema；无需新增 Antigravity SDK。
- 新增请求级两步回归测试，验证 `VALIDATED`、实际执行探针、续传 `functionResponse`，并在后续请求切换为 `NONE`。
- 同步更新中英文供应商说明与发布元数据，使其与修正后的协议行为一致。

## 0.6.45 - 2026-07-30

### English

- Upgraded artifact upload and download steps to `actions/upload-artifact@v7` and `actions/download-artifact@v8`.
- Removed the remaining Node.js 20 action-runtime deprecation annotations from all six platform build jobs.
- Retained the verified eight-package checksum manifest and cross-platform release matrix unchanged.
- Updated release metadata and operator documentation for the current GitHub Actions artifact runtime.

### 简体中文

- 将产物上传与下载步骤升级到 `actions/upload-artifact@v7` 和 `actions/download-artifact@v8`。
- 移除六个平台构建任务中剩余的 Node.js 20 action 运行时弃用注解。
- 保持已验证的 8 安装包校验清单与跨平台发布矩阵不变。
- 同步更新当前 GitHub Actions 产物运行时对应的版本元数据和操作文档。

## 0.6.44 - 2026-07-30

### English

- Restricted `SHA256SUMS.txt` generation to the eight platform packages so the checksum manifest no longer includes an invalid self-reference.
- Added an explicit eight-line checksum-manifest assertion before publishing a GitHub Release.
- Upgraded the release artifact download action to a Node.js 24-based major version, removing the deprecation warning from the publishing job.
- Updated release metadata and operator documentation for the corrected publication pipeline.

### 简体中文

- 将 `SHA256SUMS.txt` 的生成范围限制为 8 个平台安装包，校验清单不再包含无效的自身引用。
- 发布 GitHub Release 前新增校验清单必须恰好为 8 行的断言。
- 将发布产物下载 action 升级到基于 Node.js 24 的主版本，消除发布任务中的 Node.js 20 弃用警告。
- 同步更新修正后发布流程的版本元数据与操作文档。

## 0.6.43 - 2026-07-30

### English

- Raised the minimum development runtime to Node.js 22.13, where built-in SQLite no longer requires the experimental flag.
- Changed release runners to the latest patched Node.js 22.x runtime and added an explicit SQLite availability check before tests and platform builds.
- Preserved the failed `v0.6.42` tag instead of rewriting release history; `v0.6.43` is the corrected automated multi-platform release.
- Updated the setup, development, release, changelog, and bilingual release documentation for the corrected runtime requirement.

### 简体中文

- 将最低开发运行时提高到 Node.js 22.13，该版本的内置 SQLite 不再需要实验开关。
- 发布 runner 改用最新补丁版 Node.js 22.x，并在测试和各平台构建前显式检查 SQLite 可用性。
- 保留失败的 `v0.6.42` 标签而不改写发布历史；`v0.6.43` 是修正后的自动化多平台版本。
- 同步更新环境配置、开发说明、发布流程、变更日志和双语发布说明中的运行时要求。

## 0.6.42 - 2026-07-30

### English

- Added a tag-driven GitHub Actions release pipeline that validates package metadata, runs tests and type checking, and builds native packages on macOS, Windows, and Linux runners.
- Added Intel and Apple Silicon DMGs, x64 and arm64 NSIS installers, and x64 and arm64 AppImage and DEB packages to each public release, together with `SHA256SUMS.txt`.
- Kept manual workflow runs available for non-publishing validation, with all platform artifacts retained temporarily for inspection.
- Documented the complete release contract, version and tag requirements, supported package matrix, unsigned-package status, and the current macOS scope of full scanning and cleanup.
- Updated the English and Simplified Chinese project descriptions, packaging guidance, development notes, and repository contributor instructions for automated releases.

### 简体中文

- 新增由版本标签触发的 GitHub Actions 发布流程：校验包元数据、运行测试与类型检查，并在 macOS、Windows 和 Linux 原生 runner 上构建安装包。
- 每次公开发布提供 Intel 与 Apple Silicon DMG、x64 与 arm64 NSIS 安装包、x64 与 arm64 AppImage 和 DEB，并附带 `SHA256SUMS.txt`。
- 保留手动运行 workflow 的非发布验证能力，所有平台产物会作为临时 Actions Artifacts 供检查。
- 完整记录发布约束、版本与标签要求、支持的安装包矩阵、未签名状态，以及完整扫描和清理目前仍以 macOS 为目标的范围说明。
- 更新中英文项目介绍、打包指南、开发文档和仓库贡献规则，使其与自动发布流程一致。

## 0.6.41 - 2026-07-30

### English

- Added a dedicated Antigravity provider type for Sub2API's Gemini-native `/antigravity/v1beta` protocol, model discovery, and `x-goog-api-key` authentication without adding another SDK.
- Made Antigravity connection probes use the gateway-compatible `VALIDATED` tool mode while still requiring a real tool callback and tool-result continuation; Gemini 3 probes retain `LOW` thinking.
- Migrated existing Google provider rows whose URL contains `/antigravity`, and classified matching CC Switch imports as Antigravity automatically.
- Stopped rescanning the full disk after every successful Trash operation. The removed subtree now disappears immediately, visible ancestor sizes update locally, and unrelated IDs from the same scan remain valid for consecutive removals.
- Added provider migration, protocol, capability-registry, immutable-tree, and two-removal UI smoke coverage; updated all current project and release documentation.

### 简体中文

- 新增 Antigravity 独立接口类型，明确适配 Sub2API 的 Gemini 原生 `/antigravity/v1beta` 路由、模型发现和 `x-goog-api-key` 认证，无需引入另一套 SDK。
- Antigravity 连接探针改用网关兼容的 `VALIDATED` 工具模式，同时仍要求真实执行工具回调和工具结果续传；Gemini 3 继续使用 `LOW` 推理级别。
- 自动迁移服务地址包含 `/antigravity` 的已有 Google 配置，CC Switch 中匹配的配置也会自动归类为 Antigravity。
- 停止在每次成功移到废纸篓后重扫整块磁盘；被删子树立即消失、可见祖先容量本地更新，同轮扫描的其他 ID 继续有效，可连续删除。
- 新增供应商迁移、协议、能力注册表、不可变树和连续两次删除 UI 冒烟覆盖，并同步更新当前项目与发布文档。

## 0.6.40 - 2026-07-30

### English

- Fixed Gemini 3.1 Pro connection tests by using its supported `LOW` thinking level instead of `MINIMAL`; the probe still requires a real tool call and tool-result continuation.
- Removed a successfully trashed disk-browser item from the current column immediately, then kept the full disk rescan in the background to reconcile capacity and hierarchy without leaving stale UI behind.
- Added focused immutable-tree tests and UI smoke coverage that confirms a trashed disk node actually detaches from the rendered browser.
- Updated the English and Simplified Chinese project READMEs, local Agent development guide, release notes, package metadata, and Gemini proxy authentication documentation.

### 简体中文

- 修复 Gemini 3.1 Pro 连接测试：使用模型支持的 `LOW` 推理级别替代 `MINIMAL`，同时继续要求真实完成工具调用和工具结果续传。
- 磁盘浏览项目成功移到废纸篓后立即从当前分栏移除，完整磁盘重扫改在后台校准容量和层级，不再让旧项目残留在界面中。
- 新增不可变磁盘树单测与 UI 冒烟覆盖，确认删除后的节点确实从渲染列表脱离。
- 更新中英文项目 README、本地 Agent 开发说明、发布说明、包元数据和 Gemini 代理认证文档。

## 0.6.39 - 2026-07-30

### English

- Isolated every analysis launched from Computer Health into its own Agent conversation, matching Application analysis. Concurrent tasks no longer mix unrelated prompts, results, plans, or follow-up context.
- Prevented a completing background task from taking focus back after the user has selected another conversation, and extended UI coverage to verify both isolation and reopening.
- Replaced the confirmed-plan Trash animation with a compact Run, Verify, Done status pipeline. The new motion follows real execution state, uses stable dimensions, supports reduced motion, and remains free of horizontal overflow on mobile.
- Fixed Gemini high-reasoning connection tests by using minimal reasoning for the capability probe and allowing enough output tokens for the required function call to complete.
- Added a guarded disk-browser Trash fallback for macOS-protected report types. After the native Trash API fails, Memento tries a verified move into the current user's Trash and requests administrator authorization only for filesystem permission failures.
- Kept the disk fallback behind the existing scan capability registry, realpath and symbolic-link checks, protected-root rules, collision-safe Trash naming, and post-move verification.

### 简体中文

- 从电脑体检发起的每个分析现在都会创建独立 Agent 会话，与应用分析保持一致；并行任务不再混合无关的提示、结果、计划或追问上下文。
- 修复后台任务完成时抢回当前会话的问题；用户切换会话后保持原选择，并新增会话隔离与重新打开的 UI 回归覆盖。
- 将确认计划后的垃圾桶动画替换为紧凑的“执行、复检、完成”状态管线；新动效跟随真实执行阶段，尺寸稳定，支持减少动态效果，并在手机宽度下无横向溢出。
- 修复 Gemini 高推理模型的连接测试：能力探针使用最低推理级别，并提供足够的输出 token 让必须执行的函数调用完成。
- 为 macOS 受保护的诊断报告等项目增加磁盘浏览废纸篓降级；原生废纸篓 API 失败后，先尝试移动到当前用户废纸篓，仅在文件系统权限不足时请求管理员授权。
- 磁盘删除降级继续受本轮扫描能力注册表、realpath 与符号链接校验、受保护根目录规则、废纸篓重名处理和移动后验证约束。

## 0.6.38 - 2026-07-30

### English

- Fixed disk-browser removal while fullscreen: the Trash confirmation dialog now renders above the fullscreen browser instead of being hidden behind it.
- Extended the UI smoke test to open the disk browser fullscreen, invoke Move to Trash from the context menu, and interact with the confirmation dialog.
- Aligned custom Google Gemini provider URLs with Gemini CLI semantics by appending `/v1beta` when the address does not already include an API version.
- Google model discovery and Agent requests now use the native `x-goog-api-key` authentication behavior for official and proxied Gemini endpoints.
- Added regression coverage for custom Gemini proxy routing, authentication, explicit API versions, and diagnostic endpoint reporting.

### 简体中文

- 修复全屏磁盘浏览中的删除操作：移到废纸篓确认框现在显示在全屏浏览器之上，不会再被遮挡。
- UI 冒烟测试现在会进入磁盘浏览全屏模式，通过右键菜单触发移到废纸篓，并实际操作确认框。
- Google Gemini 自定义供应商地址与 Gemini CLI 语义对齐：地址未包含 API 版本时自动补充 `/v1beta`。
- Google 模型发现和 Agent 请求对官方及代理 Gemini 接口统一使用原生 `x-goog-api-key` 认证方式。
- 新增自定义 Gemini 代理路由、认证、显式 API 版本和诊断请求地址的回归覆盖。

## 0.6.37 - 2026-07-30

### English

- Added one-click terminal optimization that batches every registered safe fix from the current scan, backs up affected shell files, validates zsh syntax, and automatically scans again to verify the result.
- Promoted per-finding Optimize actions ahead of optional AI analysis so terminal findings with deterministic fixes can be resolved directly.
- Reused the existing confirmation and execution progress workflow for terminal batches, including accurate item counts, grouped per-file writes, stale-content rejection, and backup-based recovery support.
- Added independent close controls to concurrent Agent task tabs. Closing removes a task only from the current workspace, preserves history, lets running work continue in the background, and selects a neighboring task when the active tab closes.
- Added UI smoke coverage for terminal batch confirmation and task-tab closure without history deletion.

### 简体中文

- 终端诊断新增一键优化：合并执行本轮扫描注册的全部安全修复，自动备份受影响的 shell 配置、校验 zsh 语法，并在完成后重新体检验证。
- 单项问题把“直接优化”提升到 AI 分析之前，具备确定性修复的问题可以直接解决。
- 终端批量操作复用现有确认和执行进度流程，准确显示项目数量，按配置文件合并写入，拒绝已变化的内容，并保留基于备份的恢复能力。
- 并行 Agent 任务标签新增独立关闭按钮。关闭只移出当前工作区，不删除历史；运行中任务继续在后台执行，关闭当前标签时自动选择相邻任务。
- UI 冒烟新增终端批量确认和任务标签关闭且不删除历史的覆盖。

## 0.6.36 - 2026-07-30

### English

- Cleanup findings now show their registered file or folder path directly in each row. Clicking the path opens the exact folder or reveals the file in Finder without accepting arbitrary Renderer paths.
- Replaced vertically stacked background-service groups with a compact horizontal category switcher for all, orphaned, failed, resource-heavy, long-running, stale, and other startup items.
- Added a disk-browser context menu with Finder reveal and Move to Trash actions. Removal always requires a second confirmation and refreshes the disk scan after completion.
- Kept disk removal inside the current scan's ID-to-path capability registry, rejected symbolic links and paths outside the scanned volume, and blocked the volume root, top-level volume folders, and the user home directory itself.
- Added UI smoke coverage for clickable cleanup paths, service category switching, disk context menus, and removal-scope confirmation, plus focused disk-trash path validation tests.

### 简体中文

- 清理建议现在直接展示已注册的文件或目录路径；点击路径会打开准确目录或在 Finder 中定位文件，Renderer 不能传入任意路径。
- 后台服务从纵向分组改为紧凑的水平分类切换，包含全部、残留、启动失败、资源异常、长期运行、长期未使用和其他启动项。
- 磁盘浏览新增右键菜单，可在 Finder 中显示或移到废纸篓；移除前必须二次确认，完成后自动刷新磁盘扫描。
- 磁盘移除严格使用本轮扫描的 ID 到路径能力注册表，拒绝符号链接和扫描卷外路径，并禁止移除卷根目录、卷顶层目录和用户主目录本身。
- UI 冒烟新增清理路径点击、服务分类切换、磁盘右键菜单与移除范围确认覆盖，同时补充磁盘废纸篓路径安全测试。

## 0.6.35 - 2026-07-30

### English

- Grouped multiple large files in the same user folder into one cleanup finding. Ignoring the finding now covers the folder once, while cleanup remains explicitly file-by-file and never removes the whole folder.
- Added background-service anomaly categories for orphaned startup items, startup failures, high CPU or memory usage, services running continuously for at least 30 days, and stopped configurations unchanged for at least 180 days.
- Added read-only PID, CPU, memory, and elapsed-runtime sampling to service evidence and Agent context without expanding automatic cleanup permissions.
- Included failed Homebrew services as analysis findings while retaining direct stop actions only for running services.
- Added a fullscreen disk browser with a dedicated toggle, complete viewport coverage, and Escape-key exit.
- Added parser and anomaly-threshold tests, and verified the production build, real-device scan, Electron startup, responsive UI, and Intel x64 installer.

### 简体中文

- 同一用户目录中的多个大文件现在合并为一条清理建议；忽略一次即可覆盖该目录，但清理仍需逐个选择文件，绝不会直接移除整个目录。
- 后台服务新增异常分类：残留启动项、启动失败、CPU 或内存占用异常、连续运行至少 30 天，以及停止且配置至少 180 天未变化的项目。
- 服务证据和 Agent 上下文新增只读 PID、CPU、内存和连续运行时长采样，不扩大自动清理权限。
- Homebrew 启动失败的服务现在会作为分析项展示；只有正在运行的服务才提供直接停止操作。
- 磁盘浏览新增全屏切换，完整覆盖视口并支持 Esc 退出。
- 补充解析和异常阈值测试，并验证生产构建、真实设备扫描、Electron 启动、响应式界面和 Intel x64 安装包。

## 0.6.34 - 2026-07-30

### English

- Added a persistent Agent task switcher. Starting another analysis no longer hides the first task: concurrent and recently completed tasks retain their own status and can be reopened without merging isolated contexts.
- Split Storage into **Cleanup findings** and **Disk browser**. The existing count now explicitly represents safety-filtered actionable findings rather than every item on disk.
- Added a cancellable asynchronous main-data-volume scan powered by macOS `du`. It streams elapsed time, current location, scanned-entry count, and inaccessible-location count without showing a fabricated percentage.
- Added an OmniDiskSweeper-inspired column browser that sorts folders and large files by size, drills through the hierarchy, shows the selected item’s share of scanned space, and can reveal only registered scan results in Finder.
- Retains items of at least 5 MB, caps exceptionally wide folders at 200 visible children with an aggregate remainder, and never exposes arbitrary disk-browser paths as cleanup actions.
- Added parser, real-directory scan, hierarchy, sorting, truncation, concurrent-task, responsive disk-browser, and overflow coverage.

### 简体中文

- Agent 新增持续可见的任务切换条。开始第二项分析后，第一项不会再从界面消失；并行任务和最近完成的任务保留独立状态，也可以随时切回，不会混合隔离任务的上下文。
- 存储空间拆分为“清理建议”和“磁盘浏览”。原有数量现在明确表示经过安全规则筛选、可以处理的建议，而不是磁盘中的全部内容。
- 新增基于 macOS `du` 的主数据卷异步扫描，可取消，并实时显示耗时、当前位置、已检查项目数和无权限位置数，不使用虚假的百分比。
- 新增参考 OmniDiskSweeper 的分栏容量浏览器：按大小排列目录和大文件，逐层展开，显示选中项占扫描容量的比例，并且只能在 Finder 中定位本轮扫描注册的项目。
- 只保留不小于 5 MB 的管理目标；异常宽的目录最多展示 200 个直接子项，其余容量合并显示；磁盘浏览中的任意路径不会直接成为清理操作。
- 补充解析、真实目录扫描、层级、排序、截断、并行任务、响应式磁盘浏览和横向溢出测试。

## 0.6.33 - 2026-07-30

### English

- Rebuilt the confirmed-action progress dialog so it paints before IPC execution starts, begins at 8%, follows actual verification scan progress, and uses a quieter cleanup animation with reduced-motion support instead of jumping to a fixed 78%.
- Reconciled unchanged registered action and terminal-fix capabilities across verification scans. A task can now execute selected steps in multiple batches, retains prior results, and prevents already completed steps from running twice.
- Added live task-history search across prompts, providers, models, statuses, responses, and errors; removed the low-value history export action.
- Fixed Google-compatible proxies such as Antigravity by sending API credentials in an Authorization header for both model discovery and model execution. The official Google endpoint uses `x-goog-api-key`; credentials are no longer placed in the model-list URL.
- Expanded storage inspection with grouped rebuildable caches for Claude, Codex, Antigravity, and Grok, plus iOS simulator caches, large application logs, and large files under Downloads, Desktop, and Movies.
- Kept AI settings, credentials, conversations, sessions, workspaces, and projects outside cleanup allowlists. Rebuildable caches and logs require explicit permanent-cleanup confirmation; large user files can only be moved to Trash after their size, timestamp, real path, and parent folder are revalidated.
- Updated the interactive prototype, focused safety tests, visual smoke coverage, product documentation, and release documentation for version 0.6.33.

### 简体中文

- 重做确认执行进度弹层：先完成首帧绘制再调用 IPC，初始进度为 8%，复检阶段跟随真实扫描进度，并使用更克制的清理动效与减少动态效果支持，不再直接跳到固定 78%。
- 复检后会对内容未变化的操作与终端修复能力进行安全对账。同一任务现在可以分批执行选中步骤，保留之前的真实结果，并阻止已完成步骤被重复执行。
- 任务记录新增按任务、供应商、模型、状态、回答和错误即时搜索；删除价值较低的任务记录导出功能。
- 修复 Antigravity 等 Google 兼容代理：模型发现和模型调用都使用 Authorization Header；Google 官方地址使用 `x-goog-api-key`，模型列表 URL 不再携带密钥。
- 存储检查新增 Claude、Codex、Antigravity、Grok 可重建缓存分组，同时增加 iOS 模拟器缓存、大体积应用日志，以及下载、桌面和影片目录中的大文件。
- AI 设置、密钥、对话、会话、工作区和项目始终不进入清理白名单。可重建缓存和日志需要明确确认后永久清理；大文件只允许在重新校验大小、时间、真实路径和所属目录后移到废纸篓。
- 同步更新 0.6.33 交互原型、安全测试、视觉冒烟覆盖、产品文档和发布记录。

## 0.6.32 - 2026-07-30

### English

- Upgraded the supported build chain from Vite 5 to Vite 7.3.6, electron-vite 2 to 5.0.0, electron-builder 25 to 26.15.3, React's Vite plugin 4 to 5.2.0, and Vitest 2 to 3.2.7.
- Raised the development requirement to Node.js 22.12 or newer to satisfy the current packaging toolchain and recorded the same constraint in package metadata.
- Added repeatable full and runtime-only npm audit commands. The shipped dependency audit is clean; the full development audit dropped from 33 findings, including 2 critical, to 16 high-severity findings inherited from electron-builder's latest stable packaging dependencies.
- Verified that unit tests, type checking, production main/preload/Renderer builds, device scanning, real Electron startup, and the four-viewport UI suite remain compatible with the upgraded toolchain.
- Updated the interactive HTML prototype, product documentation, development notes, and release documentation for version 0.6.32.

### 简体中文

- 构建工具链从 Vite 5 升级至 Vite 7.3.6、electron-vite 2 升级至 5.0.0、electron-builder 25 升级至 26.15.3、React Vite 插件 4 升级至 5.2.0、Vitest 2 升级至 3.2.7。
- 本地开发环境提高到 Node.js 22.12 或更高版本，以满足当前打包工具链要求，并在包元数据中记录同一约束。
- 新增可重复执行的完整审计与仅运行时依赖审计命令。随应用发布的运行时依赖审计为 0；完整开发依赖审计从 33 项（含 2 项严重问题）降至 16 项高危问题，剩余项均继承自 electron-builder 最新稳定版的打包依赖。
- 已验证单元测试、类型检查、主进程/preload/Renderer 生产构建、设备扫描、真实 Electron 启动和四视口 UI 测试均兼容升级后的工具链。
- 同步更新 0.6.32 交互 HTML 原型、产品文档、开发说明和发布记录。

## 0.6.31 - 2026-07-30

### English

- Removed the clock, duplicate version badge, Quick Scan, and Settings actions from the upper-right toolbar; the exact build version now replaces “Local Agent” below the Memento name.
- Added a GitHub Releases update check shortly after launch and every hour, with trusted-link validation, semantic version comparison, a native notification, a compact in-app notice, and a manual Settings check.
- Changed CC Switch discovery to a one-time automatic import recorded in SQLite, so user-deleted providers remain deleted across launches; Settings now offers an explicit re-import action with detected and imported counts.
- Moved provider connection state back to a short status label and added wrapping, selectable error alerts that retain the failed endpoint and bounded server response without exposing credential query parameters.
- Updated the interactive HTML prototype, unit coverage, browser smoke checks, Electron smoke selectors, product documentation, and release documentation for the new behavior.

### 简体中文

- 移除顶部右侧的时钟、重复版本标签、快捷体检和设置操作；准确版本号改为显示在 Memento 名称下，替换无意义的“Local Agent”。
- 新增启动后及每小时一次的 GitHub Releases 更新检查，包含可信链接校验、语义版本比较、系统通知、紧凑应用内提醒和设置中的手动检查。
- CC Switch 改为使用 SQLite 标记的一次性自动导入，用户删除的供应商不会在下次启动时恢复；设置中新增明确的手动重新导入，并反馈检测与导入数量。
- 供应商连接状态恢复为短标签，完整错误改用可换行、可选中的告警区展示，同时保留失败地址和有限长度的服务端响应，并去除凭据查询参数。
- 同步更新交互 HTML 原型、单元测试、浏览器冒烟检查、Electron 版本选择器、产品文档和发布文档。

## 0.6.30 - 2026-07-30

### English

- Added search to the shared ignored-items manager across applications, services, and storage, including name, Bundle ID, and path matching.
- Preserved read-only metadata and icon access for ignored applications so their real localized name and app logo remain visible after a scan or restart, while their uninstall and reveal capabilities stay revoked.
- Removed the duplicate Agent plan dialog: Confirm and run is now the single confirmation and immediately opens a cleanup-themed progress surface driven by actual executing, verifying, completed, and failed states.
- Added source-aware Agent navigation that remembers Application Management or the exact Computer Health tab, item, and scroll position, then restores and highlights that working position on return.
- Added registered direct actions to storage, service, and terminal findings so experienced users can clean, stop, remove, or optimize without first requesting AI analysis; each system-changing action still has one explicit confirmation and post-action verification.
- Added regression coverage for ignored-app metadata, search and logos, single-confirmation execution, direct actions, and source restoration.

### 简体中文

- 统一忽略列表新增搜索，支持应用、后台服务和存储项目，并可按名称、Bundle ID 与路径匹配。
- 扫描和重启后仍保留已忽略应用的只读元数据与图标入口，可展示真实中文名和应用 Logo；卸载与定位能力仍会被白名单撤销。
- 移除 Agent 计划的重复确认弹窗：“确认并执行”就是唯一确认，点击后立即进入由真实执行、复检、完成和失败状态驱动的清理进度界面。
- Agent 新增来源返回能力，记住应用管理或电脑体检的精确标签、项目与滚动位置，返回后恢复并短暂高亮刚才的工作位置。
- 存储、后台服务和终端建议新增已注册的直接操作，熟练用户无需先做 AI 分析即可清理、停止、移除或优化；所有系统修改仍保留一次明确确认和操作后复检。
- 新增已忽略应用元数据、搜索与 Logo、单次确认执行、直接操作和来源恢复的回归覆盖。

## 0.6.29 - 2026-07-30

### English

- Added a visible ignored-applications entry to Application Management that opens the shared ignored-items dialog directly on its Applications tab.
- Renamed Computer Health's ambiguous Handle and Ask Agent row actions to AI analysis, with a Sparkles icon and prompts that explicitly prevent execution or automatic plan selection.
- Replaced the mixed Safe to handle and Needs review labels with the number of available operations plus a clear “choose after AI analysis” explanation; analysis-only findings explicitly state that no system changes occur.
- Changed health-item prompts to compare every registered operation instead of silently choosing the first operation for the confirmation plan.
- Added safe Markdown rendering for Agent prose, including semantic bullet and numbered lists, bold text, line breaks, code, blockquotes, and tables while keeping raw HTML disabled.
- Added Markdown security/semantics coverage and browser checks for direct ignored-app access and unambiguous health actions.

### 简体中文

- 应用管理顶部新增清晰可见的“已忽略 N 项”入口，点击后直接打开忽略列表的“应用”标签。
- 电脑体检中含义模糊的“处理”和“问 Agent”统一改为带图标的“AI 分析”，提示词明确禁止直接执行或自动选择计划操作。
- 移除混在分析入口旁的“可安全处理 / 需要确认”，改为显示可选操作数量和“AI 分析后再选择”；只读发现会明确显示“不会修改系统”。
- 体检项目会让 Agent 比较该项目的全部已注册操作，不再默认把第一项加入确认计划。
- Agent 正文新增安全 Markdown 渲染，支持语义化项目符号、编号列表、粗体、换行、代码、引用和表格，同时禁用原始 HTML。
- 新增 Markdown 安全与语义测试，以及应用忽略入口和体检分析文案的浏览器回归检查。

## 0.6.28 - 2026-07-29

### English

- Added read-only automatic import of usable Claude, Codex, and Gemini providers from the local CC Switch SQLite database, including its custom configuration-directory override.
- Mapped CC Switch API formats to the matching Vercel AI SDK provider, parsed Codex TOML with a real parser, skipped credential-free placeholders, and de-duplicated both repeated imports and matching manual configurations.
- Kept imported credentials inside the Electron main process and immediately re-encrypted them with Memento's existing AES-256-GCM storage before exposing only masked provider metadata to the Renderer.
- Added the package version to the persistent top toolbar so desktop and mobile layouts identify the exact build being tested.
- Replaced redundant large headings on Computer Health, Applications, Task History, and Settings with compact status/action rows or direct content.
- Increased Agent response, progress, structured-result, health, application, history, and settings text sizes while retaining the compact utility layout across four responsive viewports.
- Added CC Switch database, provider mapping, custom-path, encryption, de-duplication, build-version, and compact-layout regression coverage.

### 简体中文

- 新增对本机 CC Switch SQLite 的只读自动导入，支持其自定义配置目录，并同步可用的 Claude、Codex 和 Gemini 供应商。
- 按 CC Switch 的 API 格式映射到对应 Vercel AI SDK 供应商，使用正式 TOML 解析器读取 Codex 配置，跳过无密钥占位项，并对重复启动和相同手工配置去重。
- 导入密钥始终留在 Electron 主进程，并立即使用 Memento 既有 AES-256-GCM 方案重新加密；Renderer 仍只接收掩码后的供应商信息。
- 顶部工具栏持续显示软件版本号，桌面与移动布局都能确认正在测试的准确版本。
- 电脑体检、应用管理、任务记录和设置移除重复的大标题区，改为紧凑状态/操作栏或直接进入内容。
- 提高 Agent 回复、进度、结构化结果、体检、应用、任务记录和设置文字字号，同时保持四种响应式视口下的紧凑工具界面。
- 新增 CC Switch 数据库、供应商映射、自定义路径、加密、去重、构建版本和紧凑布局回归覆盖。

## 0.6.27 - 2026-07-29

### English

- Replaced the single Agent spinner with a compact animated progress surface that starts below 25%, advances gradually through real run phases, reports elapsed time, and never reaches completion before a result arrives.
- Added confirmed task-history deletion backed by SQLite; deleting a run also removes its related tool-call records through the existing foreign-key cascade.
- Expanded Application Management to include read-only apps from `/System/Applications`, including App Store, while keeping uninstall unavailable for macOS-protected bundles.
- Added application ignored items to Settings and enforced them across the visible inventory, application findings, registered actions, reveal targets, and Agent inspection context.
- Added a per-application Ask Agent action with exact name, Bundle ID, version, path, last-used record, executable, background-only role, and URL schemes for precise purpose and uninstall-impact analysis.
- Added root `InfoPlist.strings` name resolution so apps such as Thunder use their official Simplified Chinese display name; unknown Spotlight dates now read “No usage record” instead of implying a scan failure.
- Expanded unit, browser, and real-Electron smoke coverage for low-start progress, task deletion, application ignoring, localized Thunder naming, App Store protection, and helper metadata.

### 简体中文

- 使用紧凑的动画进度界面替代单一 Agent 转圈：从 25% 以下开始，按真实任务阶段缓慢推进，显示已用时间，并在结果返回前不会假装完成。
- 新增带确认的任务记录删除；SQLite 删除任务后会通过既有外键级联同步清除对应工具调用记录。
- 应用管理新增 `/System/Applications` 只读应用，包括 App Store；macOS 受保护应用仍不会提供卸载操作。
- 忽略列表新增应用分类，并同时约束可见应用、应用建议、已注册操作、定位目标和 Agent 检查上下文。
- 每张应用卡片新增“问 Agent”，携带精确名称、Bundle ID、版本、路径、最后使用记录、可执行文件、后台组件标记和 URL 协议，用于分析用途与卸载影响。
- 新增根目录 `InfoPlist.strings` 名称解析，迅雷等应用会显示官方简体中文名；Spotlight 没有日期时改为“无使用记录”，不再让人误以为扫描失败。
- 扩展单元、浏览器和真实 Electron 冒烟测试，覆盖低位起步进度、历史删除、应用忽略、迅雷中文名、App Store 保护和辅助组件元数据。

## 0.6.26 - 2026-07-29

### English

- Added persisted conversation IDs, focused entities, structured presentations, and pending-plan context so follow-up references resolve to the previous exact service, application, storage item, or terminal finding.
- Restricted referential follow-up inspections to the focused entity, preventing unrelated services from displacing requests such as “stop and remove this service.”
- Added a validated `present_results` Agent tool and trusted React result components instead of rendering arbitrary model-generated HTML.
- Added compact, interactive application-logo grids plus storage, service, and terminal result rows with Open and registered Add to plan actions.
- Kept all result actions behind current-scan operation validation and the existing user-confirmation boundary.
- Made the application language authoritative for Agent instructions, statuses, summaries, plans, errors, provider tests, and language-triggered scan refreshes.
- Migrated SQLite to schema version 2 and expanded unit and four-viewport visual coverage for context, structured results, direct actions, and English-only Agent output.

### 简体中文

- 持久化会话 ID、焦点实体、结构化展示和待确认计划上下文，让后续指代继续绑定上一轮的精确服务、应用、存储项目或终端发现。
- 指代上一轮对象时只检查焦点实体，避免“停止并删除这个服务”被无关服务列表干扰。
- 新增受校验的 `present_results` Agent 工具和可信 React 结果组件，不渲染模型生成的任意 HTML。
- 新增带 Logo 的紧凑应用结果网格，以及存储、服务、终端结果行，可直接打开或把已注册操作加入计划。
- 所有结果动作仍需通过当前扫描操作注册表和既有用户确认边界。
- 应用语言现在统一控制 Agent 提示词、状态、摘要、计划、错误、供应商测试，并在切换语言后重新体检。
- SQLite 升级到 schema 2，补充上下文、结构化结果、直接操作和 Agent 全英文输出的单元与四视口视觉测试。

## 0.6.25 - 2026-07-29

### English

- Fixed application uninstall failures when Electron's macOS Trash API reports an unrelated privacy or DiagnosticReports permission error for a valid application.
- Uninstall now verifies the registered target, tries the native Trash API first, and safely falls back to moving the application into the current user's Trash when the native call leaves it in place.
- The fallback accepts only real `.app` bundles under `/Applications` or the user's Applications directory, rejects protected and nested application bundles, and chooses a non-conflicting Finder-style name.
- Applications that genuinely require elevated filesystem access now use the existing macOS administrator authorization flow, with source and destination verification before the action is marked complete.
- Added focused allowlist, collision, and permission-error tests, plus a local `/Applications` to Trash round-trip check.

### 简体中文

- 修复 Electron 的 macOS 废纸篓接口对正常应用误报隐私或 DiagnosticReports 权限错误时无法卸载的问题。
- 卸载现在会先验证已注册目标并调用系统废纸篓接口；如果系统调用后 APP 仍在原位，会安全回退到当前用户的废纸篓。
- 回退只接受 `/Applications` 或用户应用目录中的真实 `.app`，拒绝系统受保护和嵌套应用，并使用 Finder 风格的无冲突名称。
- 真正需要更高文件权限的应用会继续使用 macOS 管理员授权，并在标记成功前验证原路径和废纸篓目标。
- 新增应用白名单、重名、权限错误测试，并完成 `/Applications` 到废纸篓的本机往返验证。

## 0.6.24 - 2026-07-29

### English

- Fixed false connection-test timeouts for slower reasoning and coding models such as `gpt-5.6-sol`.
- The full tool probe now allows up to 60 seconds overall and 45 seconds per provider step instead of applying a fragile 20-second limit to both model requests.
- The first probe step still requires a tool call, while the follow-up step now correctly requires a normal response after receiving the tool result instead of forcing the same tool a second time.
- Updated the in-progress state to identify the model being verified and replaced the misleading URL/network timeout hint with a response-latency message.

### 简体中文

- 修复 `gpt-5.6-sol` 等推理、编程模型在连接测试中被错误判定为超时的问题。
- 完整工具验证的总上限由容易误判的 20 秒调整为 60 秒，并为每次供应商请求设置 45 秒上限。
- 第一步仍强制调用测试工具；第二步收到工具结果后会正确要求普通回复，不再错误地强制模型再次调用同一工具。
- 测试中状态会显示正在验证的模型，误导性的地址/网络超时提示也改为响应耗时提示。

## 0.6.23 - 2026-07-29

### English

- Fixed an early preload DOM access that disabled the entire Electron bridge and made the production app silently show five demo applications without real icons.
- Restored the complete manageable application inventory and lazy real-icon loading; the current-device Electron check now sees 62 non-system applications instead of demo data.
- Added a production Electron smoke test that requires the preload API, real application cards, and a real application icon so browser-only UI checks cannot hide this regression again.
- Filtered image, audio, realtime, embedding, moderation, and internal-only entries out of mixed OpenAI model catalogs while preferring provider capability metadata when available.
- Model discovery now reports how many incompatible models were excluded; the provider editor explains the filtered Agent-ready result and still retains manual entry as a fallback.
- Verified the supplied OpenAI endpoint directly: its `/v1/models` route is healthy, but its 20-entry catalog mixes 14 Agent-ready text models with 6 incompatible entries.

### 简体中文

- 修复 preload 在 DOM 创建前访问页面导致整个 Electron 桥接失效的问题；该回归会让生产应用静默退回 5 个演示 APP，并失去所有真实 Logo。
- 恢复完整的可管理应用列表和真实 Logo 懒加载；当前设备的 Electron 检查从演示数据恢复为 62 个非系统应用。
- 新增生产 Electron 冒烟测试，强制验证 preload API、真实应用卡片和真实应用 Logo，避免纯浏览器 UI 测试再次掩盖同类问题。
- 对混合 OpenAI 模型目录过滤图片、音频、实时、Embedding、审核和内部专用模型；供应商提供能力元数据时优先使用元数据判断。
- 模型发现会返回过滤数量，设置页明确显示 Agent 可用模型与不兼容模型数量，同时保留手动填写兜底。
- 已直接验证用户提供的 OpenAI 入口：`/v1/models` 正常，但 20 项目录中混有 14 个 Agent 文本模型和 6 个不兼容项目。

## 0.6.22 - 2026-07-29

### English

- Replaced the first-launch blank surface with an immediate, theme-matched Memento boot animation that does not use fake progress.
- Reserved a macOS title-bar safe area above the sidebar brand and added draggable regions so the logo and name no longer overlap the window controls.
- Added a dedicated uninstalling state in the confirmation dialog, disabled repeated input, and animated the application card out of the grid before a background verification scan.
- Added automatic model discovery after a provider URL and credential are available, including loading, retry, error, manual-entry fallback, and model selection states.
- Normalized root and full endpoint URLs to provider API bases; `https://code.tczor.cn` now resolves to `https://code.tczor.cn/v1` for model discovery and Agent requests.
- Reused encrypted stored credentials when refreshing an existing provider's models, shortened connection-test timeouts, and added actionable sanitized errors.
- Extended provider and UI smoke coverage for URL normalization, model parsing, stored-key reuse, discovery timeout, uninstall feedback, and the inline boot surface.

### 简体中文

- 使用立即可见、配色一致且不伪造进度的 Memento 启动动画替代首次启动白屏。
- 在侧栏品牌上方预留 macOS 标题栏安全区，并加入窗口拖动区域，Logo 和名称不再与关闭按钮重叠。
- 卸载确认窗口新增明确的“正在卸载”状态并阻止重复操作；成功后应用卡片先退出网格，再在后台复检。
- 用户填写供应商地址和密钥后会自动获取模型列表，提供加载、重试、错误提示、手动填写兜底和模型选择状态。
- 根域名和完整接口地址会统一解析为模型 API 基地址；`https://code.tczor.cn` 现在会解析为 `https://code.tczor.cn/v1` 后再获取模型或发起 Agent 请求。
- 编辑已有供应商时可复用加密保存的密钥刷新模型；连接测试超时更短，错误提示可操作且会清除敏感信息。
- 补充地址归一化、模型解析、密钥复用、发现超时、卸载反馈和内联启动画面的测试与 UI 冒烟覆盖。

## 0.6.21 - 2026-07-29

### English

- Rebuilt the product from scratch against `prototypes/memento-agent/index.html`, with new Agent, Computer Health, Applications, Task History, and Settings work areas across desktop and mobile layouts.
- Replaced the old hosted AI/Gateway flow with a local Vercel AI SDK `ToolLoopAgent` supporting OpenAI-compatible, OpenAI, Anthropic, and Google Gemini providers.
- Added multiple-provider management, required tool-calling connection tests, default-model selection, and Electron `node:sqlite` persistence.
- Added AES-256-GCM API-key encryption with a separate `0600` master-key file; plaintext credentials stay out of the Renderer, SQLite, logs, and Agent context.
- Added read-only inspection tools and confirmed plan execution through the existing registered cleanup and terminal-fix boundaries, followed by a fresh verification scan.
- Added persisted cancellation and strict rejection of invented, stale, oversized, empty, or unconfirmed operation IDs.
- Rebuilt application management as a real-icon grid showing manageable apps, last-used time, size, Open, and confirmed Uninstall while excluding protected system apps.
- Kept storage/service ignored items outside visible scans, action registries, reveal targets, and Agent context.
- Removed the old AI service, hosted authentication, Gateway providers and examples, AI Renderer pages, old settings store, protocol registration, and obsolete documentation.
- Added AgentStore encryption/migration/provider/history tests, plan-validation tests, and an automated 20-screenshot UI smoke test covering four viewports and critical interactions.
- Rewrote the English and Chinese READMEs, Local Agent architecture, release notes, and repository development contract for the rebuilt product.

### 简体中文

- 严格按照 `prototypes/memento-agent/index.html` 从头重建产品，实现新的 Agent、电脑体检、应用管理、任务记录和设置工作区，并覆盖桌面与移动布局。
- 使用本地 Vercel AI SDK `ToolLoopAgent` 替代旧 Hosted AI/Gateway 流程，支持 OpenAI 兼容、OpenAI、Anthropic 和 Google Gemini。
- 新增多供应商管理、真实工具调用连接测试、默认模型选择，以及 Electron `node:sqlite` 持久化。
- 使用 AES-256-GCM 加密 API Key，主密钥单独保存在权限为 `0600` 的文件中；明文密钥不会进入 Renderer、SQLite、日志或 Agent 上下文。
- 新增只读检查工具，处理计划仍通过现有清理与终端修复注册表确认执行，结束后重新体检验证。
- 取消等待确认的计划会真正持久化；伪造、过期、超量、空或未确认的操作 ID 会被严格拒绝。
- 将应用管理重建为真实 Logo 网格，展示可管理 APP、最后使用时间、大小、打开和确认卸载，同时排除系统受保护应用。
- 存储/服务忽略项会同时离开可见体检、操作注册表、Finder 定位目标和 Agent 上下文。
- 删除旧 AI 服务、Hosted 登录、Gateway Provider 与示例、旧 AI 页面、旧设置存储、协议注册和过时文档。
- 新增 AgentStore 加密/迁移/供应商/历史测试、计划校验测试，以及覆盖四种视口和关键交互的 20 张截图 UI 冒烟测试。
- 完整重写中英文 README、本地 Agent 架构、发布说明和仓库开发约束，使文档与重建后的产品一致。

## 0.6.20 - 2026-07-29

### English

- Replaced exposed whitelist controls with the compact Ignored items interaction approved in the Memento Agent prototype.
- Background-service and storage rows now place Ignore item in a `...` menu and explain the exact effect before confirmation.
- Added a centralized Ignored items manager in Settings with storage/service tabs, live counts, empty states, and Restore detection actions.
- Ignored candidates leave current and future scan results immediately; their cleanup actions and Finder targets are also revoked so AI or Agent flows cannot bypass the rule.
- Documented the Agent prototype as the production UI source of truth and made versioned, verified local DMG delivery mandatory after every code or UI change.

### 简体中文

- 将直接暴露的白名单控件替换为 Memento Agent 原型中确认的紧凑“忽略列表”交互。
- 后台服务和存储空间行把“忽略此项”收纳到 `...` 菜单，并在确认前明确说明实际影响。
- 设置页新增统一的忽略列表管理窗口，包含存储空间/后台服务分类、实时数量、空状态和“恢复检测”操作。
- 忽略项会立即从当前及后续扫描结果中移除，同时撤销清理动作与 Finder 定位能力，AI 或 Agent 流程无法绕过。
- 将 Agent 原型写入文档作为正式 UI 的实现真源，并明确每次代码或 UI 修改后都必须升级版本、验证并交付本地 DMG。

## 0.6.19 - 2026-07-26

### English

- App cleanup now uses each application bundle's official Simplified Chinese display name when available, while retaining the official bundle or file name when no localization exists.
- Added an Open action to every application card, with progress and result feedback and main-process validation against the current scanned application allowlist.
- Kept Open visually secondary and Uninstall destructive, with a stable two-column action layout and the existing uninstall confirmation.

### 简体中文

- 应用清理现在会优先显示 APP 安装包自带的官方简体中文名称；没有中文本地化资源时保留官方 Bundle 名称或文件名。
- 每张应用卡新增“打开”操作，提供执行中和结果反馈，并由主进程根据当前扫描清单校验可启动路径。
- “打开”保持中性次操作，“卸载”继续使用危险操作样式和二次确认，双按钮布局保持稳定。

## 0.6.18 - 2026-07-26

### English

- Replaced the App cleanup table with a responsive application grid that keeps app identity and cleanup controls easy to scan.
- Added real macOS application icons loaded on demand through a path-validated main-process API; offscreen icons are deferred and unavailable icons use a consistent fallback.
- Each application card now shows the app icon, name, version, last-used date, relative age, size, install scope, Finder location, selection control, and confirmed uninstall action.
- Removed protected macOS system applications and the currently running Memento app from the inventory, counts, and filters.
- Replaced the redundant removable filter with useful shared-app and user-app filters while preserving search, unused-app filtering, sorting, and batch selection.

### 简体中文

- 将应用清理表格改为响应式应用网格，让应用识别信息和清理操作更便于浏览。
- 新增真实 macOS 应用图标，通过主进程校验路径后按需加载；屏幕外图标延迟读取，无法获取图标时使用统一占位图标。
- 每张应用卡现在会展示图标、名称、版本、最后使用日期、相对天数、大小、安装范围、Finder 位置、选择框和需确认的卸载操作。
- macOS 系统受保护应用和当前运行的 Memento 不再进入应用清单、数量统计和筛选结果。
- 使用共享应用与个人应用筛选替代重复的“可卸载”筛选，同时保留搜索、闲置筛选、排序和批量选择。

## 0.6.17 - 2026-07-26

### English

- App cleanup now inventories installed apps from shared, user, and macOS system application directories instead of showing only duplicate or long-unused findings.
- Every app row shows its version, Finder location, bundle size, and exact Spotlight last-used date with a relative age; missing usage metadata is labeled as unknown and is never treated as unused.
- Added app search, removable/unused/system filters, last-used/size/name sorting, per-app uninstall actions, and batch selection for removable apps.
- macOS system apps and the running Memento app remain visible but protected from uninstall; other app bundles move to the Trash only after explicit confirmation, while documents and app data remain.
- Preserved duplicate and 3-month-unused findings for overview health calculations while keeping the complete installed-app inventory separate.

### 简体中文

- 应用清理现在会罗列共享目录、用户目录和 macOS 系统目录中的已安装 APP，不再只显示重复安装或长期未使用的项目。
- 每个应用都展示版本、Finder 位置、应用大小、Spotlight 最后使用日期和相对天数；缺少使用记录时明确标为未知，且不会误判为闲置应用。
- 新增应用搜索、可卸载/闲置/系统筛选、按最后使用时间/大小/名称排序、单项卸载和可卸载应用批量选择。
- macOS 系统应用和当前运行的 Memento 会显示但受保护；其他应用必须确认后才会移到废纸篓，文稿和应用数据仍会保留。
- 重复应用与近 3 个月未使用的发现仍用于概览健康度计算，完整应用清单与问题建议保持独立。

## 0.6.16 - 2026-07-26

### English

- Synchronized candidate-analysis actions between the desktop app and Memento Server, including permanent storage cleanup and service-directory cleanup.
- Fixed storage AI analysis failing when a candidate included the newer `delete-storage` action.
- Gateway request-format errors now appear as an app/server compatibility issue instead of the misleading “AI service unavailable” message.
- Added client and server regression tests and verified the repaired path against the real local Gateway and configured model provider.

### 简体中文

- 同步桌面客户端与 Memento Server 的候选分析动作协议，补齐永久存储清理和服务目录清理。
- 修复存储项目包含新版 `delete-storage` 操作时 AI 分析失败的问题。
- Gateway 请求格式错误现在会明确提示客户端与服务端不兼容，不再误报“AI 服务暂时不可用”。
- 新增客户端和服务端回归测试，并使用本地真实 Gateway 与已配置模型完成修复链路验证。

## 0.6.15 - 2026-07-26

### English

- Redesigned the startup scan with a restrained radar animation, visible states for all four modules, and an accessible overall progress indicator.
- Startup progress now begins at 4%, stays at 10% while parallel checks start, and advances only when a real scan module finishes instead of jumping immediately to 62%.
- Homebrew old-version findings now come from `brew cleanup --dry-run` rather than raw Cellar directory counts, so formulas that Homebrew refuses to clean are no longer shown as actionable.
- Homebrew cleanup revalidates the dry-run immediately before execution and reports failure unless every listed old keg directory is actually removed.
- Added a repository release workflow requiring a patch-version bump, release notes, verification, a local x64 DMG, checksum, and source commit for every completed change.

### 简体中文

- 重做启动扫描界面，新增克制的雷达扫描动画、四个模块的实时状态，以及具备无障碍语义的总体进度。
- 启动进度从 4% 开始，并行检查启动时保持在 10%；之后只在真实模块完成时推进，不再一启动就跳到 62%。
- Homebrew 旧版本候选改为依据 `brew cleanup --dry-run`，不再只看 Cellar 目录数量；Homebrew 当前拒绝清理的配方不会再误显示为可操作项。
- Homebrew 清理执行前会重新校验 dry-run，执行后逐个检查旧 keg 目录；未实际移除时不会误报完成。
- 新增仓库发布流程，要求每次完成改动都升级补丁版本、更新发布说明、完成验证、构建本地 x64 DMG、生成校验值并提交源码。

## 0.6.14 - 2026-07-26

### English

- Renamed the Applications module to **App cleanup** so it is clear that the page shows actionable findings rather than every installed application.
- Reduced the unused-application threshold from 180 days to 90 days while continuing to exclude applications with unknown Spotlight usage metadata.
- Added a specific empty state explaining that no confirmed duplicate apps or apps unused for more than three months were found.
- Corrected application size reporting by using Spotlight logical bundle size instead of the directory entry size.
- Kept duplicate detection for matching Bundle IDs across `/Applications` and `~/Applications`.

### 简体中文

- 将“应用版本”更名为“应用清理”，明确该页面展示的是可处理建议，而不是全部已安装应用。
- 应用未使用阈值从 180 天缩短为 90 天；Spotlight 使用时间未知的应用仍不会被误判为清理候选。
- 新增专用空状态，明确说明没有发现可确认的重复应用或超过 3 个月未使用的应用。
- 改用 Spotlight 的应用包逻辑大小，修复 `.app` 大小可能错误显示为 `1 B` 的问题。
- 保留 `/Applications` 与 `~/Applications` 中相同 Bundle ID 的重复副本检测。

## 0.6.13 - 2026-07-26

### English

- Storage cleanup now permanently removes strictly allowlisted rebuildable targets, verifies that the source disappeared, and rescans so released space is reflected immediately; Xcode Archives and other protected data remain analysis-only.
- Permanent storage actions show an explicit irreversible confirmation with the affected size and no longer imply that moving data to Trash releases disk space.
- Terminal diagnostics can automatically apply deterministic local fixes for repeated initialization, synchronous startup requests, version-manager startup loading, and invalid or duplicate PATH entries.
- Shell configuration changes are hash-checked, syntax-validated, backed up, written atomically, and reversible unless the user edits the file afterward.
- Automatic terminal optimization never runs AI-generated commands; the confirmation dialog lists every built-in change before execution.

### 简体中文

- 存储清理现在会永久删除严格限制在白名单内的可重建目标，检查原路径已经消失，并重新扫描以立即反映释放的空间；Xcode Archives 等受保护数据仍然只分析、不自动清理。
- 永久存储操作会明确提示不可撤销和影响大小，不再把“移到废纸篓”误当成已经释放磁盘空间。
- 终端诊断可自动处理重复初始化、启动阶段同步网络请求、版本管理器启动加载，以及无效或重复 PATH 等确定性本地问题。
- shell 配置修改会校验扫描时哈希与 zsh 语法，自动备份并原子写入；如果用户之后没有再次编辑，可一键撤销。
- 终端自动优化绝不运行 AI 生成的命令，执行前会逐项列出所有内置变更。

## 0.6.12 - 2026-07-25

### English

- Removed redundant item detail drawers from service, storage, and application lists; useful context and actions now stay directly in each row.
- Consolidated general and AI preferences under one Settings destination with a compact two-tab switcher.
- Replaced large theme previews with concise palette swatches while preserving all eight themes.
- Clarified inline AI states for starting, running, viewing, and collapsing an analysis.
- Reduced the primary navigation to six items and tightened desktop and mobile layouts.

### 简体中文

- 移除后台服务、存储空间和应用列表中信息重复的详情侧栏；有效说明与操作直接保留在每一行。
- 将通用设置和 AI 设置合并到同一个“设置”入口，并使用紧凑的双标签切换。
- 使用简洁色板替代大幅主题预览，同时保留全部八套主题。
- 明确 AI 分析的开始、进行中、查看结果和收起状态。
- 主导航精简为六项，并收紧桌面与手机布局。

## 0.6.11 - 2026-07-25

### English

- Moved service and storage whitelist management into **Results / Whitelist** tabs within each module.
- Replaced oversized module introductions with compact headers that keep the list in the first viewport.
- AI analysis now expands directly below the selected item instead of opening in the details sidebar.
- Simplified directory links to quiet inline paths with a Finder icon and removed duplicate storage paths.
- The async AI task center now hides the task currently open inline and restores it after users leave the item.

### 简体中文

- 服务和存储白名单并回对应模块，通过“扫描结果 / 白名单”标签切换。
- 移除占用空间过大的模块说明，改为紧凑页头，让列表更早进入首屏。
- AI 分析改为在所选项目下方直接展开，不再出现在详情侧栏中。
- 目录入口改为轻量行内路径加 Finder 图标，并去除存储项目的重复路径。
- 当前行内展开的 AI 任务不再重复出现在任务中心；离开项目后仍可从任务中心找回。

## 0.6.10 - 2026-07-25

### English

- Added a dedicated sidebar whitelist manager with separate service and storage sections.
- Added storage-item whitelisting based on stable item locations.
- Removing a whitelist entry automatically rescans and restores the item.
- Whitelisting immediately unregisters the item's cleanup and Finder capabilities in the main process.
- Removed ambiguous service checkboxes in favor of explicit row actions, while preserving batch selection for storage and applications.

### 简体中文

- 侧栏新增独立白名单管理，分别展示服务和存储项目。
- 新增基于稳定路径的存储项目白名单。
- 移出白名单后自动重新扫描并恢复项目。
- 加入白名单时，主进程会立即注销项目的清理和 Finder 定位能力。
- 移除含义不明确的服务复选框，改用明确的行内操作；存储和应用仍支持批量选择。

## 0.6.9 - 2026-07-25

### English

- Fixed privileged LaunchAgent removal by using the valid macOS `/bin/test` command instead of the nonexistent `/usr/bin/test`.
- Added an application-owned staging step before sending protected items to Trash.
- Added verification for both source removal and staged files, with a recoverable fallback location if the Trash API fails.
- Cleanup failures now show the concrete macOS error message.
- Real-world verification successfully removed `com.sogou.SogouTaskManager.plist` from `/Library/LaunchAgents` and preserved it in Trash.

### 简体中文

- 将授权清理脚本中不存在的 `/usr/bin/test` 修正为 macOS 有效的 `/bin/test`。
- 受保护项目在进入废纸篓前会先移动到应用自己的暂存目录。
- 新增原位置和暂存文件双重检查；废纸篓 API 失败时会保留可恢复的暂存位置。
- 清理失败时直接显示 macOS 返回的具体错误信息。
- 已真实验证成功移除 `/Library/LaunchAgents/com.sogou.SogouTaskManager.plist`，文件保留在废纸篓中。

## 0.6.8 - 2026-07-25

### English

- Added a service whitelist. Whitelisted services are hidden from scan results and can be restored from Settings.
- Fixed **Keep in menu bar after closing** by creating and validating the menu bar icon before the main window is hidden.
- Added exact, clickable Finder locations to every storage candidate.
- Fixed privileged startup-item removal so an expected `launchctl bootout` failure cannot prevent the configuration from moving to Trash.
- Added post-authorization source checks so cleanup is never reported as complete while a target still exists.
- Verified `com.sogou.SogouTaskManager` has one removal action and follows the corrected root-owned LaunchAgent cleanup path.

### 简体中文

- 新增服务白名单。加入白名单的服务不再出现在扫描结果中，可在设置中恢复显示。
- 修复“关闭后驻留菜单栏”：主窗口隐藏前会先创建并验证菜单栏图标。
- 所有存储空间项目新增准确且可点击的 Finder 位置。
- 修复授权移除启动项：预期内的 `launchctl bootout` 失败不会再阻止配置移到废纸篓。
- 新增授权后的源文件检查，清理目标仍存在时不会误报操作完成。
- 已确认 `com.sogou.SogouTaskManager` 只显示一个移除操作，并使用修复后的 root LaunchAgent 清理流程。

## 0.6.7 - 2026-07-25

### English

- Removed duplicate **Remove startup item** actions from stale LaunchAgents such as `com.sogou.SogouTaskManager`.
- Service locations now prefer the owning application, a specific user project, or the Homebrew formula directory. Broad working directories such as `/usr/local/var` are no longer shown when a more specific configured program location exists.
- Missing configured programs are reported as missing instead of linking to an unrelated working directory.
- Removing a startup item now keeps the service visible when a related software or directory cleanup choice remains, so users can decide on that second step separately.
- AI service analysis now explains the software's real purpose instead of repeating LaunchAgent state. It also distinguishes removing a startup item from deleting software or a directory.
- Parallel AI analyses now run independently, and strict structured responses prevent malformed model output from hiding completed results.

### 简体中文

- 移除 `com.sogou.SogouTaskManager` 等失效 LaunchAgent 上重复的“移除启动项”操作。
- 服务位置优先显示所属应用、具体的用户项目目录或 Homebrew formula 目录。存在更具体的程序位置时，不再显示 `/usr/local/var` 这类宽泛工作目录。
- 配置指向的程序已不存在时，会明确说明，不再链接到无关目录。
- 移除启动项后，如果仍有关联软件或目录清理选项，服务会继续保留在列表中，用户可以再单独决定第二步。
- AI 服务分析现在会说明软件的真实用途，不再复述 LaunchAgent 状态，并严格区分“移除启动项”与“删除软件或目录”。
- 多项 AI 分析现在可独立并行执行，严格的结构化响应会避免模型格式异常导致结果无法显示。

## 0.6.6 - 2026-07-25

### English

- Every non-Apple LaunchAgent can now remove its startup item independently while keeping the program directory and user data.
- LaunchAgents with an explicit user-owned working directory also offer a separate, clearly warned option to move the related startup items and entire directory to Trash.
- Related services that share a working directory are stopped and handled together, while broad, protected, or symbolic-link directory targets are rejected.
- AI analyses can now run in parallel. Hosted authentication refresh is shared safely across concurrent requests, and server timeouts are no longer reported as rate limits.
- The local development gateway allows four concurrent analyses per user, with higher development-only request limits. Two real hosted analyses were verified concurrently.

### 简体中文

- 所有非 Apple LaunchAgent 现在都可以单独“移除启动项”，同时保留程序目录和用户数据。
- 如果 LaunchAgent 明确声明了当前用户所有的工作目录，还会提供独立的“删除关联目录”选项，并在执行前明确警告影响。
- 共用工作目录的相关服务会一起停止和处理；过于宽泛、受保护或符号链接目录会被拒绝。
- AI 分析现在可以并行运行。并发请求会安全共用登录 Token 刷新，服务端超时也不再被误报为请求过于频繁。
- 本地开发 Gateway 允许每个用户同时进行 4 项分析，并提高了仅用于开发环境的请求频率上限。已使用两条真实 AI 请求并发验证。

## 0.6.5 - 2026-07-25

### English

- **Ask AI** now starts analysis immediately without a request preview, token estimate, or second confirmation. The internal allowlist, redaction, and request integrity checks remain enforced.
- Replaced the single transient AI status bar with a persistent task panel. Multiple running and completed analyses show their original item names, and completed results remain available until opened or dismissed.
- Running services now show a verified service location when one can be derived from their launch configuration. The path can be opened directly in Finder.
- Added real-scan coverage for service locations and Finder reveal-target registration.

### 简体中文

- 点击“问 AI”后直接开始分析，不再展示请求预览、Token 预估或二次确认；内部字段白名单、脱敏和请求完整性校验仍然保留。
- 将单条短暂的 AI 状态提示改为常驻任务面板。多个进行中和已完成的分析都会显示原项目名称，完成结果会保留到用户查看或关闭。
- 从启动配置中能可靠识别位置时，运行中的服务会显示服务目录，并可直接在 Finder 中打开。
- 真实扫描验证新增服务目录和 Finder 打开目标的检查。

## 0.6.4 - 2026-07-25

### English

- AI analysis now continues as a background task when users close the inspector, switch views, or inspect another service. List actions and a global activity bar show the current task state.
- Stopped non-Apple LaunchAgents remain visible after a new scan and no longer show an invalid Stop action.
- Services that share an application or exact data directory now expose the same deduplicated uninstall action from every related row.
- Added safe cleanup for services such as ShadowsocksX-NG whose launch configuration points to a dedicated directory under Application Support instead of an application bundle.

### 简体中文

- AI 分析改为后台任务。关闭详情、切换页面或查看其他服务时分析会继续，列表入口和全局状态条会显示当前进度。
- 已停止的非 Apple LaunchAgent 在重新扫描后仍会显示，并且不再提供无效的“停止”操作。
- 同一应用或同一精确数据目录下的多个服务会共享去重后的卸载操作，每一条相关服务都能发起清理。
- 支持安全清理 ShadowsocksX-NG 这类没有应用包、但启动配置明确指向 Application Support 专用目录的服务。

## 0.6.3 - 2026-07-25

### English

- Removed Electron `safeStorage` and macOS Keychain access from AI credential storage.
- AI login tokens and API keys are now stored in Memento's local application data with current-user-only file permissions.
- Legacy encrypted credentials are ignored, so users may need to reconnect Memento Server or enter their API key once after upgrading.

### 简体中文

- AI 凭据存储不再使用 Electron `safeStorage`，也不再请求访问 macOS 钥匙串。
- AI 登录 Token 和 API Key 改为保存在仅当前系统用户可读的 Memento 本地应用数据中。
- 旧版加密凭据将被忽略，升级后可能需要重新连接一次 Memento Server 或重新填写 API Key。

## 0.6.2 - 2026-07-25

### English

- Changed the application Bundle ID to `com.fcl.memento`.
- Added Chinese and English interface settings, window behavior controls, and eight visual themes.
- Made AI answers shorter and easier to understand, with a direct answer about whether an item can be stopped, removed, or cleaned.
- Kept stopped services visible so users can still review or uninstall the related software.
- Fixed action labels that remained in English after switching back to Chinese.
- Added reproducible release builds for macOS x64/arm64, Windows x64, and Linux x64.
- Expanded the public documentation, security boundaries, build instructions, and release process.

### 简体中文

- 应用 Bundle ID 修改为 `com.fcl.memento`。
- 新增中英文界面设置、窗口行为配置和八种视觉主题。
- AI 回答改为更短、更容易理解的表达，直接说明项目能否停止、删除或清理。
- 停止服务后继续保留条目，用户仍可查看详情或卸载相关软件。
- 修复切换回中文后部分操作按钮仍显示英文的问题。
- 新增 macOS x64/arm64、Windows x64 和 Linux x64 的可重复发布构建。
- 补充开源项目说明、安全边界、构建方式和发布流程。
