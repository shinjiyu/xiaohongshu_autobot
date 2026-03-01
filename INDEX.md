# 文件索引

## 技能体系（三级）

见 [docs/SKILLS_STRUCTURE.md](docs/SKILLS_STRUCTURE.md)。**第一级** Playwright 约束 → **第二级** 页面自探索 → **第三级** 小红书具体技能。

## Skills（见 [skills/README.md](skills/README.md) 总览）

| 路径 | 名称 | 说明 |
|------|------|------|
| .cursor/skills/playwright-constraints/SKILL.md | playwright-constraints | 【第一级】有头、不下载、profile/多开、data URL 提取、与 MCP 边界 |
| .cursor/skills/explore-ui-to-script/SKILL.md | explore-ui-to-script | 【第二级】探索 UI → JSON+截图 → 生成/校准脚本 |
| .cursor/skills/dom-self-explore/SKILL.md | dom-self-explore | 【第二级】多步 DOM 探索模式（tab 精确定位、弹窗只点容器内） |
| .cursor/skills/xhs-add-topic-tag/SKILL.md | xhs-add-topic-tag | 【第三级】发布页添加 #话题 |
| skills/xiaohongshu-login/SKILL.md | xiaohongshu-login | 【第三级】双站登录、扫码等待、保存 profile |
| skills/xiaohongshu-publish/SKILL.md | xiaohongshu-publish | 【第三级】发布工作流、脚本用法、故障排除 |
| skills/xiaohongshu-publish/reference.md | — | 发布参考：路径、登录态、可迁移性 |
| skills/xiaohongshu-comments/SKILL.md | xiaohongshu-comments | 【第三级】读评论、探索、通知页；回复入口说明 |
| skills/xiaohongshu-creator-stats/SKILL.md | xiaohongshu-creator-stats | 【第三级】创作者平台创作数据 |

## Rules

无。

## Agents

无。发布通过**技能 + 脚本**完成（见 [SKILLS_STRUCTURE](docs/SKILLS_STRUCTURE.md)）。

## 工作成果（发布相关）

| 文档 | 说明 |
|------|------|
| [docs/WORK_SUMMARY.md](docs/WORK_SUMMARY.md) | 当前打通流程（上传图文→文字配图、上传图片）、通用 addTopicTag、保留临时文件说明 |

## Scripts（见 scripts/README.md）

脚本位于各技能目录内，项目根执行：`node skills/<技能名>/scripts/<脚本>.mjs`。

| 技能 | 脚本 | 说明 |
|------|------|------|
| xiaohongshu-login | scripts/xhs_login.mjs, xhs_check_login_state.mjs | 双站登录、离线检查登录态 |
| xiaohongshu-publish | scripts/publish_xhs.mjs, xhs_publish_longform_test.mjs, xhs_explore_*.mjs, lib/xhs_add_topic_tag.mjs | 发布、长文测试、探索、话题 tag |
| xiaohongshu-comments | scripts/xhs_read_comments.mjs, xhs_explore_comments_*.mjs, xhs_explore_notification.mjs, xhs_comments_test.mjs | 读评论、探索、通知页 |
| xiaohongshu-creator-stats | scripts/xhs_creator_data.mjs | 创作数据 |
