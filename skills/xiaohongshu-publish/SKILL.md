---
name: xiaohongshu-publish
description: 将粤若计划生物图鉴（ID 卡 + 生活图）发布到小红书。当用户要求「发小红书」「把某生物图发小红书」「发布到小红书」或指定生物发小红书时使用；定义图片顺序、文案规范与 subagent/脚本分工。
---

# 小红书发布工作流

将项目中某生物的 **ID 卡 + 生活图** 以图文笔记形式发布到小红书，标题带「粤若计划」、正文为动物世界式叙述、固定标签。

---

## 1. 触发场景

- 用户说「把 XX 发小红书」「兔子所有图发小红书」「发布到小红书」「发小红书」
- 用户指定某个 `creature_id` 或中文名（如幻诱兔、影鬣狼）要求发小红书
- 用户要求「粤若计划小红书」或「小红书方案」相关操作

适用对象：`docs/creatures/creatures/<creature_id>/` 下已有 ID 卡与生活图、且可在 `docs/creatures/images/index.json` 或发布队列中解析到图片路径的生物。

---

## 2. 发布规范（必须遵守）

### 2.1 标题

- **格式**：`【粤若计划】` + 生物中文名（可加副标题，如「·非陆影兽」）。
- 示例：`【粤若计划】幻诱兔·非陆影兽`。

### 2.2 正文

- **风格**：「动物世界式」沉稳叙述——客观、不夸张、无俚语；可含栖息地、生态位、核心能力与感性收尾。
- 若 subagent 自动生成，需基于生物卡（`<creature_id>.md`）抽取一句话概述、habitat、niche 等。

### 2.3 标签

- **必须包含**：`#异世界`、`#生物图鉴`、`#ai绘图`。
- **建议追加**：`#影之大陆` / `#非陆`（非陆生物）、`#粤若计划`、生物中文名或英文名、`#幻想生态`、`#生物设计` 等。

### 2.4 图片顺序

- **第一张**：必须为该生物的 **ID 卡**（主图，优先 `watercolor`，无则 `concept`）。
- **后续**：该生物全部 **生活图**（lifestyle），按场景名或展示顺序排列；若有发育图（growth/development）可接在生活图之后。
- **路径格式**：`docs/creatures/creatures/<creature_id>/images/id_cards/...` 与 `.../images/lifestyle/...`；禁止出现重复的 `creatures/` 层级（如 `docs/creatures/images/creatures/creatures/...` 为错误）。

---

## 3. 执行流程

### 3.1 主流程职责（调用本 Skill 的 Agent）

1. **解析发布对象**：从用户输入得到 `creature_id`（或中文名映射到 id）。
2. **收集图片列表**：
   - 从 `docs/creatures/images/index.json` 的 `creatures[creature_id]` 读取 `id_card.watercolor`（或 concept）与 `lifestyle` 下各场景的 watercolor（或 concept）首图。
   - 得到有序数组：`[ id_card_path, lifestyle_1_path, lifestyle_2_path, ... ]`。
3. **路径校验**：每条路径需包含 `creature_id`，且为 `docs/creatures/creatures/<creature_id>/images/...`；若异常则报错并中止。
4. **委派发布**：将 `creature_id`、`images_ordered`（上序列表）、以及可选的 `title`/`content` 交给 **xiaohongshu-publisher** 子代理执行上传与发布。
5. **结果处理**：若返回 `needs_login`，提示用户运行 `--login-only` 或 `--login-qr` 完成登录；若 `published`，可回报笔记链接或创作后台 URL。

### 3.2 子代理职责（xiaohongshu-publisher）

- 再次校验 `images_ordered` 与路径格式；若 title/content 为空则按生物卡生成文案。
- 使用 Playwright 打开小红书创作平台，上传图片、填写标题/正文/标签并发布。
- 严禁调用 `browser_install`；登录需交互时返回 `needs_login`。

### 3.3 脚本与子代理分工

- **脚本 `scripts/publish_xhs.mjs`**：维护发布队列（`PUBLISH_QUEUE`），支持 `--creature=id`、`--all`、`--dry-run`、`--login-only`、`--login-qr`（扫码登录并保存登录态）、`--login-qr-only`（仅截二维码）、`--check-login`、`--account=id`（多账号隔离）；适合批量或队列内生物。
- **子代理 xiaohongshu-publisher**：适合单生物、按需指定图片顺序（如用户指定「兔子所有图」）、或队列外生物。主流程准备好 `images_ordered` 后委派即可。
- 若生物已在队列且顺序无特殊要求，可优先用 `node scripts/publish_xhs.mjs --creature=<id>`；若需自定义顺序或队列外生物，用 subagent 并传入完整 `images_ordered`。

---

## 4. 图片顺序约定（从 index 生成）

- **ID 卡**：`creatures[creature_id].id_card.watercolor` 或 `.concept`，取其一作为首张。
- **生活图**：遍历 `creatures[creature_id].lifestyle`，按 **场景名字典序** 或项目约定顺序，每个场景取 `watercolor[0]`（或 `concept[0]` 当无 watercolor）。
- 若有「希望先展示某几张」的用户要求，可在主流程中重排 `images_ordered` 再交给 subagent。

---

## 5. 故障排除（Troubleshooting）

- **首个「上传图文」按钮不可见**：让子代理尝试点击第二个「上传图文」/「发笔记」等同类型按钮。
- **默认在「上传视频」tab**：必须先切换到「上传图文」再找图片 input，否则会报 `Non-multiple file input can only accept single file`。
- **Chrome 多窗口**：脚本使用 `.playwright-xhs-profile`，与 Cursor Playwright MCP 分离，可能同时存在两个 Chrome，属正常。
- **`Failed to create a ProcessSingleton`**：关闭已打开的 Chrome，删除 `.playwright-xhs-profile/SingletonLock` 等锁文件后重试；登录模式勿强杀进程，用 Ctrl+C 正常退出。
- **登录态迁移 / 多环境（Windows、OpenClaw）**：登录与发布均为有头浏览器；登录态保存在 `.playwright-xhs-profile`，可整体拷贝迁移，或使用导出的 `temp_assets/xhs_storage_state.json`。详见 `reference.md` 中「可迁移性（Windows / OpenClaw）」。

---

## 6. 相关资源

- **子代理**：`agents/xiaohongshu-publisher.md`
- **发布脚本**：`scripts/publish_xhs.mjs`（队列、文案模板、Playwright 流程）
- **发布状态**：`temp_assets/xhs_publish_status.json`（已发布记录）
- **图片索引**：`docs/creatures/images/index.json`（creatures[].id_card / lifestyle）
