---
name: xiaohongshu-login
description: 【第三级·小红书】双站登录：主站（看回复、发评论）与创作者站（发布）的登录态、扫码等待、保存 profile。当用户要求「登录小红书」「双站登录」「保存登录态」时使用。须遵循第一级 playwright-constraints（有头、profile/ProcessSingleton 等）。
---

# 小红书登录（双站）

运营需要**两个网站**的登录态，且需**同时可用**：

| 站点 | 用途 | 域名 |
|------|------|------|
| **主站** | 看回复、发评论 | www.xiaohongshu.com |
| **创作者站** | 发布笔记 | creator.xiaohongshu.com |

本流程不做多账号切换，仅维护**一套**登录态（一个 profile + 一份导出的 storage state）。

---

## 1. 触发场景

- 用户说「登录小红书」「双站登录」「保存登录态」「扫码登录」
- 发布 / 读评论 / 创作数据脚本提示未登录时，引导执行本登录工作流

---

## 2. 推荐工作流：`skills/xiaohongshu-login/scripts/xhs_login.mjs`（弹出两次浏览器，关闭窗口即完成）

**全程只用一个标签页，由你在终端按回车确认每一步**：

1. 运行：`node skills/xiaohongshu-login/scripts/xhs_login.mjs`
2. **步骤 1/2 — 主站登录**  
   第一次弹出浏览器，打开主站探索页。你在页面内完成主站登录（如扫码）。**完成后直接关闭该浏览器窗口**，脚本检测到关闭后保存主站登录态并进入下一步。
3. **步骤 2/2 — 创作者站登录**  
   第二次弹出浏览器，打开创作者站（已带入主站登录态）。在页面内完成创作者站登录（如需）。**完成后直接关闭该浏览器窗口**，脚本保存双站登录态并退出。
4. 登录态写入 `temp_assets/xhs_storage_state.json`，供发布、读评论、创作数据等脚本共用。

---

## 3. 登录态存储

- **持久化 profile**：`.playwright-xhs-profile`（Chrome 用户数据目录）。
- **导出文件**：`temp_assets/xhs_storage_state.json`。  
  各脚本优先加载该文件，避免长期占用 profile，便于迁移。该文件含敏感会话，应加入 `.gitignore`。

---

## 4. 检查登录态

- 发布脚本支持 `--check-login`：用当前 profile 或已保存的 storage state 打开创作者站，看是否被重定向到登录页。  
  推荐先跑一次本技能登录脚本再发布；需要单独检查时可用 `node skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs --check-login`。

---

## 5. 迁移与环境

- **迁移**：将 `temp_assets/xhs_storage_state.json` 或整个 `.playwright-xhs-profile` 拷贝到新环境同路径即可复用。
- **环境**：需安装 Chrome；登录为有头浏览器，Windows / OpenClaw 等需有可见桌面或远程桌面。  
  若遇 `Failed to create a ProcessSingleton`，关闭已打开的 Chrome 并删除 `.playwright-xhs-profile/SingletonLock` 后重试。

---

## 6. 相关资源

- **登录脚本**：`skills/xiaohongshu-login/scripts/xhs_login.mjs`（推荐）
- **发布脚本内登录**：`skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs` 的 `--login-only`、`--login-qr`（仅创作者站或主站单一入口，不保证双站；推荐以本技能登录脚本为准）
- **发布参考**：`skills/xiaohongshu-publish/reference.md`（可迁移性等）
