---
name: xiaohongshu-publish
description: 【第三级·小红书】将图文笔记或长文发布到小红书创作者平台。当用户要求「发小红书」「发布到小红书」「发笔记」「发长文」「写长文」时使用。执行前须遵循第一级 playwright-constraints；新页面/新流程可先做第二级页面自探索。
---

# 小红书发布工作流

将**图文笔记**或**长文**通过创作者平台发布到小红书：上传图片（图文）/ 填写标题+正文（长文），并发布。**直接调用脚本**（`publish_xhs.mjs`、`xhs_publish_longform_test.mjs`）执行，无需子代理。

---

## 1. 触发场景

- **图文**：用户说「发小红书」「发布到小红书」「发笔记」「上传图文」；提供图片路径与可选标题/正文/标签
- **长文**：用户说「发长文」「写长文」「发布长文」；提供标题与正文（见 [发长文技能](#4-发长文)）

---

## 2. 执行方式：本技能目录内脚本

- **图文发布**：`node skills/xiaohongshu-publish/scripts/publish_xhs.mjs` — 支持队列或单条；常用 `--dry-run`（只生成文案不发布）、`--test-upload`（上传图文·上传图片流程测试）。
- **长文测试**：`node skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs` — 上传图文→文字配图→发布页填标题+话题；可选 `--no-wait`、`--publish`。
- 发布前需已登录，登录态由 `skills/xiaohongshu-login/scripts/xhs_login.mjs` 或 `--login-only` 写入。入参通过脚本参数或项目内队列传递；话题 tag 见本技能 `scripts/lib/xhs_add_topic_tag.mjs`。

---

## 3. 故障排除

- **首个「上传图文」按钮不可见**：尝试点击第二个「上传图文」/「发笔记」等同类型按钮。
- **默认在「上传视频」tab**：必须先切换到「上传图文」再找图片 input。
- **`Failed to create a ProcessSingleton`**：关闭已打开的 Chrome，删除 `.playwright-xhs-profile/SingletonLock` 后重试；登录时用 Ctrl+C 正常退出。
- **登录**：见 `skills/xiaohongshu-login/SKILL.md`；推荐 `node skills/xiaohongshu-login/scripts/xhs_login.mjs` 完成双站登录后再发布。

---

## 4. 发长文

- **测试脚本**：本技能 `scripts/xhs_publish_longform_test.mjs` — 打开发布页 → 写长文 tab → 填标题+正文，**默认不点发布**，浏览器保持打开，终端按回车后关闭。
- **建议先跑探索**：`node skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs` 生成 `longFormDetail`，测试脚本会据此优化选择器。
- **详细流程与故障排除**：`skills/xiaohongshu-publish/docs/publish-longform.md`

---

## 5. 相关资源

- **第一级约束**：`.cursor/skills/playwright-constraints/SKILL.md`
- **发布脚本**：本技能 `scripts/publish_xhs.mjs`（图文）、`xhs_publish_longform_test.mjs`（长文测试）、`scripts/lib/xhs_add_topic_tag.mjs`（话题 tag）
- **登录**：`skills/xiaohongshu-login/SKILL.md`、`skills/xiaohongshu-login/scripts/xhs_login.mjs`
- **参考**：`skills/xiaohongshu-publish/reference.md`（路径、登录态迁移等）、`skills/xiaohongshu-publish/docs/publish-longform.md`（发长文）
