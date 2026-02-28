# 文件索引

## Skills

| 路径 | 名称 | 说明 |
|------|------|------|
| skills/xiaohongshu-publish/SKILL.md | xiaohongshu-publish | 小红书发布工作流（粤若计划生物图鉴） |
| skills/xiaohongshu-publish/reference.md | — | 发布参考：路径、队列、多账号、登录、可迁移性 |
| skills/lifestyle-image-generation-lessons/SKILL.md | lifestyle-image-generation-lessons | 生活图生成技巧（ID 必传、Banana2、视角、禁止文字） |

## Rules

| 路径 | 说明 |
|------|------|
| rules/creature-image-generation-preference.mdc | 生物图片生成方式偏好：Gemini/Banana2 API、模型切换、调用链路、禁止浏览器生图 |

## Agents (Subagents)

| 路径 | 名称 | 说明 |
|------|------|------|
| agents/xiaohongshu-publisher.md | xiaohongshu-publisher | 小红书发布：Playwright 上传与发布 |
| agents/creature-lifestyle-growth-image-generator.md | creature-lifestyle-growth-image-generator | 生活图/发育图生成（Banana2/Gemini API） |
| agents/creature-id-card-generator.md | creature-id-card-generator | ID 卡生成（Gemini API） |
| agents/creature-id-image-generator.md | creature-id-image-generator | 仅 ID 卡图片生成（Gemini API） |
| agents/playwright-image-generator.md | playwright-image-generator | 已废弃，API 失败时回退 |

## Scripts（见 scripts/README.md）

| 脚本 | 说明 |
|------|------|
| scripts/publish_xhs.mjs | 小红书批量发布（队列、登录、多账号） |
| scripts/xhs_read_comments.mjs | 读评论（用户端笔记详情） |
| scripts/xhs_explore_comments_step.mjs | 探索：我页 → 抓笔记列表 |
| scripts/xhs_explore_comments_step2.mjs | 探索：笔记详情 → 抓评论 API/DOM |
| scripts/xhs_explore_notification.mjs | 通知页进入、可选打开第一条笔记读评论 |
| scripts/xhs_creator_data.mjs | 创作者平台创作数据 |
| scripts/xhs_explore_comments.mjs | 旧版探索（直接打开笔记） |
| scripts/xhs_comments_test.mjs | 登录态测试 |
| scripts/generate_menna_lifestyle_api.mjs | Gemini 生图示例（参考图+prompt） |
| scripts/lifestyle_model_comparison.mjs | Banana2 vs Flash 模型对比 |
