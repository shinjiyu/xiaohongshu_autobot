---
name: xiaohongshu-publish
description: 【第三级·小红书】小红书创作者平台发布。两种方式：发布图文（提供图片+文字）；文字生图（仅提供文字时，先按生图技能生成图再发布图文）。发长文流程当前处于调度中。用户说「发小红书」「发笔记」「上传图文」「文字生图」等时使用。执行前须遵循第一级 playwright-constraints；新页面/新流程可先做第二级页面自探索。
---

# 小红书发布工作流

本技能覆盖创作者平台上的发布能力，按**输入形态**区分如下。

---

## 1. 发布方式区分

| 方式 | 输入 | 说明 | 状态 |
|------|------|------|------|
| **发布图文** | 图片 + 文字 | 用户提供已有图片与标题/正文，上传后发布 | ✅ 可用 |
| **文字生图** | 仅文字 | 用户只提供文字；先按生图技能生成图片，再按发布图文流程发布 | ✅ 可用（生图见下） |
| **发长文** | 标题 + 正文（长文） | 创作者平台「写长文」tab，填标题与正文；相关脚本在调度中 | ⏳ 调度中 |

- **发布图文**：对应脚本 `xhs_publish_image_text.mjs`，支持队列或单条。
- **文字生图**：仅文案时，**先调用生图技能**（见 [2. 生图与发布图文](#2-文字生图与生图技能关联)）得到图片，再走同一套上传/发布流程，即「有能力根据需要自己生图再发布图文」。
- **发长文**：对应测试脚本 `xhs_publish_longform_test.mjs`，目前仅作流程验证，**状态为调度中**（非正式发布入口）。

---

## 2. 文字生图与生图技能关联

当用户**只提供文字**、需要「先生图再发笔记」时：

1. **生图**：使用 [gemini-api-image-generation](.cursor/skills/gemini-api-image-generation/SKILL.md) 技能，按用户文案或衍生 prompt 调用 Gemini API 生成图片，保存到本地路径（如 `temp_assets/` 或脚本约定目录）。须确保 `.env` 中已配置 `GEMINI_API_KEY`。
2. **发布图文**：将生成的图片路径与用户文字（标题/正文/标签）作为输入，调用本技能发布脚本 `xhs_publish_image_text.mjs`，按「发布图文」流程上传并发布。

这样无需区分「主/次」：有图则直接发布图文；无图则先按生图技能生图，再发布图文。生图技能负责 API 调用、响应解析、校验与 404 回退；本技能负责创作者平台上传与发布。

---

## 3. 触发场景

- **发布图文**：用户说「发小红书」「发布到小红书」「发笔记」「上传图文」；提供**图片路径**与可选标题/正文/标签。
- **文字生图**：用户说「文字生图」「只给文字帮我发」「根据这段文字生成图并发布」等；仅提供**文字**时，先按生图技能生图，再发布图文。
- **发长文**：用户说「发长文」「写长文」「发布长文」；提供标题与正文。当前发长文脚本处于调度中，可先做探索或测试，不作为正式发布入口。

---

## 4. 执行方式：本技能目录内脚本

- **发布图文**：`node skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs`  
  支持队列或单条；常用 `--dry-run`（只生成文案不发布）、`--test-upload`（上传图文·上传图片流程测试）。  
  发布前需已登录，登录态由 `skills/xiaohongshu-login/scripts/xhs_login.mjs` 或 `--login-only` 写入。话题 tag 使用本技能 `scripts/lib/xhs_add_topic_tag.mjs`。

- **文字生图**：先按 [gemini-api-image-generation](.cursor/skills/gemini-api-image-generation/SKILL.md) 生图并得到本地图片路径，再以该路径 + 用户文字调用 `xhs_publish_image_text.mjs`（或同一上传流程），发布为图文。

- **发长文（调度中）**：`node skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs`  
  用于流程测试：上传图文 → 文字配图 → 发布页填标题+话题等；可选 `--no-wait`、`--publish`。**状态：调度中**，不作为正式「发长文」发布入口。

---

## 5. 故障排除

- **首个「上传图文」按钮不可见**：尝试点击第二个「上传图文」/「发笔记」等同类型按钮。
- **默认在「上传视频」tab**：必须先切换到「上传图文」再找图片 input。
- **`Failed to create a ProcessSingleton`**：关闭已打开的 Chrome，删除 `.playwright-xhs-profile/SingletonLock` 后重试；登录时用 Ctrl+C 正常退出。
- **登录**：见 `skills/xiaohongshu-login/SKILL.md`；推荐 `node skills/xiaohongshu-login/scripts/xhs_login.mjs` 完成双站登录后再发布。
- **文字生图失败**：检查生图技能所需 `GEMINI_API_KEY` 与 API 可用性；生图产出路径需与发布脚本入参约定一致。

---

## 6. 发长文（调度中）说明

- **测试脚本**：`scripts/xhs_publish_longform_test.mjs` — 打开发布页 → 写长文/文字配图相关 tab → 填标题+正文；默认不点发布，浏览器保持打开，终端按回车后关闭。
- **探索**：可先跑 `node skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs` 生成 `longFormDetail`，供选择器优化。
- **详细流程**：`skills/xiaohongshu-publish/docs/publish-longform.md`  
  发长文作为正式能力**尚未交付**，当前仅作调度/测试。

---

## 7. 相关资源

- **第一级约束**：`.cursor/skills/playwright-constraints/SKILL.md`
- **生图（文字生图时必用）**：`.cursor/skills/gemini-api-image-generation/SKILL.md`
- **发布脚本**：`scripts/xhs_publish_image_text.mjs`（发布图文）、`scripts/lib/xhs_add_topic_tag.mjs`（话题 tag）；`xhs_publish_longform_test.mjs`（发长文，调度中）
- **登录**：`skills/xiaohongshu-login/SKILL.md`、`skills/xiaohongshu-login/scripts/xhs_login.mjs`
- **参考**：`skills/xiaohongshu-publish/reference.md`（路径、登录态迁移等）、`docs/publish-longform.md`（发长文流程说明）
