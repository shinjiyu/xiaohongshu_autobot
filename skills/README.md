# 小红书运营相关 Skills 总览

本仓库采用**三级技能结构**（详见 [docs/SKILLS_STRUCTURE.md](../docs/SKILLS_STRUCTURE.md)）：**第一级** Playwright 使用约束 → **第二级** 页面自探索 → **第三级** 小红书具体操作。本目录为**第三级**小红书能力，按**登录**、**发布**、**评论/回复**、**统计数据**分类。  
脚本在项目根执行：`node skills/<技能名>/scripts/xxx.mjs`（见 `scripts/README.md`）。发布直接调用脚本，无需子代理。

---

## 1. 登录（双站）

| Skill | 说明 |
|-------|------|
| [xiaohongshu-login](xiaohongshu-login/SKILL.md) | 双站登录：主站（看回复/发评论）+ 创作者站（发布）；扫码等待 → 自动检测双站 → 保存 profile |

**推荐脚本**：`node skills/xiaohongshu-login/scripts/xhs_login.mjs` — 有头打开主站探索页 → 用户扫码 → 轮询检测主站与创作者站均登录后保存到 `temp_assets/xhs_storage_state.json`。  
**备用**：`skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs --login-only` / `--login-qr`（仅单站入口）。  
**依赖**：Chrome、Playwright；登录态存 `.playwright-xhs-profile` 或 `temp_assets/xhs_storage_state.json`。

---

## 2. 发布

| 方式 | 说明 | 状态 |
|------|------|------|
| **发布图文** | 提供图片 + 文字，上传后发布 | ✅ 可用 |
| **文字生图** | 仅提供文字；先按生图技能（gemini-api-image-generation）生图，再发布图文 | ✅ 可用 |
| **发长文** | 平台「写长文」tab，标题+正文；相关脚本调度中 | ⏳ 调度中 |

| Skill | 说明 |
|-------|------|
| [xiaohongshu-publish](xiaohongshu-publish/SKILL.md) | 发布工作流：发布图文、文字生图（关联生图技能）、发长文（调度中）；脚本用法、故障排除 |
| [xiaohongshu-publish/reference.md](xiaohongshu-publish/reference.md) | 路径、登录态、可迁移性 |

**脚本**：发布图文 `xhs_publish_image_text.mjs`；发长文测试（调度中）`xhs_publish_longform_test.mjs`。文字生图时先调用 [gemini-api-image-generation](../.cursor/skills/gemini-api-image-generation/SKILL.md) 生图再走发布图文。须遵循第一级 [playwright-constraints](../.cursor/skills/playwright-constraints/SKILL.md)。

---

## 3. 评论与回复

| Skill | 说明 |
|-------|------|
| [xiaohongshu-comments](xiaohongshu-comments/SKILL.md) | 读评论（用户端笔记详情）、探索评论、通知页；回复入口与能力边界说明 |

看/回评论在**用户端** `www.xiaohongshu.com` 笔记详情页。**脚本**：`xhs_read_comments.mjs`、`xhs_explore_comments_step*.mjs`、`xhs_explore_notification.mjs`、`xhs_comments_test.mjs`。回复评论暂无专用脚本。

---

## 4. 统计数据

| Skill | 说明 |
|-------|------|
| [xiaohongshu-creator-stats](xiaohongshu-creator-stats/SKILL.md) | 创作者平台创作数据：拉取数据分析页，输出 `temp_assets/xhs_creator_data.json` |

**脚本**：`skills/xiaohongshu-creator-stats/scripts/xhs_creator_data.mjs`。

---

## 能力检查清单

| 能力 | 是否覆盖 | 说明 |
|------|----------|------|
| 登录（双站） | ✅ | xiaohongshu-login + xhs_login.mjs |
| 发布 | ✅ | xiaohongshu-publish + xhs_publish_image_text.mjs |
| 读评论 | ✅ | xiaohongshu-comments + xhs_read_comments.mjs |
| 回复评论 | ⚠️ | 入口说明有；暂无自动化脚本 |
| 统计数据 | ✅ | xiaohongshu-creator-stats + xhs_creator_data.mjs |

---

## 使用方式

- 将本仓库 `skills/` 拷贝到你的项目（如 `.cursor/skills/`），或通过 Cursor Skill 配置引用。
- 脚本需在**项目根目录**执行，依赖 `scripts/README.md` 中的环境（Node、Chrome、Playwright）。路径规范：脚本归属技能，位于 `skills/<技能名>/scripts/`。
