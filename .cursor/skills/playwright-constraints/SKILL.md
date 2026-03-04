---
name: playwright-constraints
description: 本仓库 Playwright 使用的统一约束（第一级）。写或改任何基于 Playwright 的脚本、探索或发布流程时须遵循。适用于小红书登录/发布/探索、以及需浏览器自动化的场景。
---

# Playwright 使用约束（第一级）

本技能为**技能体系第一级**：所有使用 Playwright 的脚本与流程须先满足下列约束。第二级为页面自探索（explore-ui-to-script、dom-self-explore），第三级为小红书具体操作（skills/xiaohongshu-*）。

---

## 1. 浏览器与启动

| 约束 | 说明 |
|------|------|
| **使用有头浏览器** | 登录、发布、探索等需用户可见或扫码的场景一律 `headless: false`。仅截二维码、`--check-login` 等极少数只读检测可用无头。 |
| **使用系统 Chrome** | `channel: 'chrome'`，不下载 Chromium。依赖用户本机已安装 Chrome。 |
| **严禁 `browser_install`** | 不要尝试安装浏览器（Chrome for Testing / Chromium）。遇 "browser not installed" 直接失败并提示用户安装 Chrome，不自动拉取。 |
| **不用 @playwright/test** | 脚本使用 `playwright` 的 `chromium.launch` / `launchPersistentContext`，不依赖 `@playwright/test` 的 test runner。 |

---

## 2. Profile 与多开占用

| 约束 | 说明 |
|------|------|
| **独立 profile** | 项目脚本使用独立目录（如 `.playwright-xhs-profile`），与 Cursor 的 Playwright MCP（mcp-chrome-profile）分离。运行时可能同时存在「脚本拉起的 Chrome」与「MCP 的 Chrome」，属正常。 |
| **异常时关闭 context** | 在 finally 或 catch 中执行 `context.close().catch(() => {})`，避免孤儿进程占用 profile。 |
| **ProcessSingleton 占用** | profile 目录同一时刻只能被一个进程使用。若报 `Failed to create a ProcessSingleton`：1) 若 Chrome 仍可见，先手动关闭；2) 删除 `.playwright-xhs-profile/SingletonLock` 等锁文件后重试。 |
| **登录模式勿强杀** | 使用 `--login-only` 或交互登录时，用 **Ctrl+C** 正常退出，不要用 `kill`，以便脚本有机会导出 storage state 并执行 `context.close()`。 |

---

## 3. 登录态与 storage state

- **优先使用导出的 storage state**（如 `temp_assets/xhs_storage_state.json`）加载会话，减少长期占用 profile；无该文件时再使用持久化 profile（`launchPersistentContext(profileDir)`）。
- **多站点同账号**：同一 profile 下不同域名（如 www.xiaohongshu.com / creator.xiaohongshu.com）的 cookie 与 localStorage 按域名隔离，可单 profile 双站登录后导出一份 storage state 共用。

---

## 4. 从页面提取 data URL / base64 时（MCP 或脚本）

当需要把页面内图片的 `src`（data URL）保存为文件时：

- **禁止**：先用 `page.evaluate` 或 `browser_evaluate` 取出 data URL 字符串，再在**外部**用 `Buffer.from(str, 'base64')` 或 Shell/Write 保存。MCP 或传输层可能在字符串前附加 "Result" 等前缀，导致 base64 解码产生活头（如 `45 EB 2E 96` 而非 PNG/JPEG magic）。
- **必须**：在**页面内**一步完成「提取 → 解码 → 写入」：用 `page.evaluate` / `browser_run_code` 在浏览器上下文中完成 base64 解析与 `fs.writeFileSync`（路径由调用方传入或替换占位符），再返回成功/失败。保存后可用 `file` / `xxd -l 8` 校验文件头。

---

## 5. 与 cursor-ide-browser 的边界

- 需要**持久化登录态、独立 profile、上传文件、长时间流程**时，使用 Playwright 脚本（本项目各技能目录内 `skills/*/scripts/*.mjs`）或 user-playwright MCP，**不要**用 cursor-ide-browser 替代。

---

## 6. 相关资源

- **第二级（页面自探索）**：`.cursor/skills/explore-ui-to-script/SKILL.md`、`.cursor/skills/dom-self-explore/SKILL.md`
- **第三级（小红书）**：`skills/xiaohongshu-login/SKILL.md`、`skills/xiaohongshu-publish/SKILL.md`、`skills/xiaohongshu-comments/SKILL.md`、`skills/xiaohongshu-creator-stats/SKILL.md`
- **脚本**：`scripts/README.md`；登录 `skills/xiaohongshu-login/scripts/xhs_login.mjs`，发布图文 `skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs`，探索 `skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs` 等
