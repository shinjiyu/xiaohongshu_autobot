# 小红书发布 · 参考

## 发布用图 = index 主图（不发旧图）

- **脚本** `publish_xhs.mjs` 的 `getImages(creatureId)` 已改为：对有 index 条目的生物，**只从 index 取主图**（1 张 ID 卡，优先 watercolor；生活图每场景 1 张，优先 watercolor[0]），不再把目录下所有文件（含旧 concept、多余 .02）都发出去。
- 无 index 或读 index 失败时，才退回「id_cards + lifestyle 目录下全部文件」。

## 路径格式（校验用）

- **正确**：`docs/creatures/creatures/CR.shadow.phantom_lure_hare/images/id_cards/ID.CR.shadow.phantom_lure_hare.watercolor.png`
- **错误**：`docs/creatures/images/creatures/creatures/...`（重复 `creatures/`）
- 路径相对于**项目根**；子代理或脚本内会转为绝对路径再上传。

## 队列与脚本用法

- 队列定义在 `scripts/publish_xhs.mjs` 的 `PUBLISH_QUEUE`。
- 命令示例：
  - `node scripts/publish_xhs.mjs --creature=CR.shadow.phantom_lure_hare`：发布该生物（若在队列中）
  - `node scripts/publish_xhs.mjs --creature=id1,id2 --force`：多生物或补发
  - `node scripts/publish_xhs.mjs --dry-run`：只生成文案不发布
  - `node scripts/publish_xhs.mjs --login-only`：仅打开浏览器登录
- **多账号隔离**（`--account=<id>`）：
  - 每个账号使用独立 Chrome profile（`.playwright-xhs-profile-<id>`）和独立发布状态文件（`temp_assets/xhs_publish_status_<id>.json`）。
  - 不传 `--account` 时行为与原先一致（profile: `.playwright-xhs-profile`，状态: `xhs_publish_status.json`）。
  - 示例：`--account=main` 发布用账号 main；`--login-only --account=main` 为账号 main 打开浏览器登录；同一生物可在不同账号下各发一次（状态按账号分开）。
- **推荐登录方式**（`--login-only`）：
  - 直接弹出有头 Chrome，打开**创作平台（开发者界面）**。在页面内用扫码或账号密码完成登录，**登录完成后在终端按 Ctrl+C** 退出即可，登录态会写入 `.playwright-xhs-profile`。
  - 示例：`node scripts/publish_xhs.mjs --login-only`、`node scripts/publish_xhs.mjs --login-only --account=main`。
- **扫码登录**（`--login-qr`，有头）：打开探索页，二维码在窗口内，扫码后关闭窗口或等脚本检测到登录后保存。需要时可用。
- **仅截二维码**（`--login-qr-only`）：无头截取二维码图后退出，不保存登录态。

- **全程有头**：登录与发布均使用有头浏览器，便于 **Windows** 与 **OpenClaw** 等环境（需有可见桌面或远程桌面）。

## 主流程委派 subagent 时建议参数

```text
creature_id: string
images_ordered: string[]   // 首项为 ID 卡，其余为生活图路径（项目根相对）
title?: string            // 可选，须以【粤若计划】开头
content?: string          // 可选，动物世界风
publish_options?: { draft: boolean }
```

## 输出含义

- `published`：已发布；可查 `publish_url`（多为创作后台成功页，前台链接需在 App/内容管理查看）。
- `draft_saved`：已存草稿。
- `needs_login`：需用户登录后 resume 再发。
- `failed`：见 `error_message`。

---

## 可迁移性（Windows / OpenClaw）

### 当前登录态存在哪

- 脚本使用 **Chrome 持久化 profile**：`launchPersistentContext(ROOT/.playwright-xhs-profile)`（路径用 `path.join`，Windows 下为反斜杠）。
- 登录态保存在项目下的 **`.playwright-xhs-profile`** 目录中。扫码登录（`--login-qr`）成功后还会导出到 **`temp_assets/xhs_storage_state.json`**，发布时若存在该文件则优先加载。

### 多环境使用（Windows、OpenClaw）

- **Windows**：需安装 Chrome；脚本中 `channel: 'chrome'` 会使用系统 Chrome。路径已用 `path.join`，跨平台一致。创建哨兵文件示例：PowerShell 下 `New-Item -Path "temp_assets\xhs_login_ok" -ItemType File`。
- **OpenClaw**：需运行环境有**可见桌面**（本机或远程桌面），以便有头浏览器弹出窗口；登录与发布均为有头，二维码在浏览器内可见，无需在对话里展示图片。

### 登录态迁移

- **方式 A：拷贝 profile 目录**：将整个 `.playwright-xhs-profile`（或 `.playwright-xhs-profile-<id>`）拷贝到另一台机器同一项目路径下即可复用。注意：同一时刻只能有一个 Chrome 进程使用同一 profile。
- **方式 B：拷贝 storageState 文件**：将 `temp_assets/xhs_storage_state.json` 拷到新环境的同路径；发布时脚本会优先用该文件加载登录态。该文件含敏感会话，应加入 `.gitignore`。
- 部分站点会做设备/环境绑定或风控，迁移后可能要求重新登录，属平台策略。
