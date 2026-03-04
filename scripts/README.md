# 脚本位置说明

脚本已按规范迁入**各技能目录**，与技能一一对应。请在**项目根目录**执行以下路径。

## 运行方式（项目根）

```bash
node skills/<技能名>/scripts/<脚本名>.mjs [参数]
```

## 技能与脚本对应

| 技能 | 脚本路径 | 常用命令示例 |
|------|----------|--------------|
| **xiaohongshu-login** | `skills/xiaohongshu-login/scripts/` | `node skills/xiaohongshu-login/scripts/xhs_login.mjs` |
| | | `node skills/xiaohongshu-login/scripts/xhs_check_login_state.mjs` |
| **xiaohongshu-publish** | `skills/xiaohongshu-publish/scripts/` | `node skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs` |
| | | `node skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs` |
| | | `node skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs` |
| **xiaohongshu-comments** | `skills/xiaohongshu-comments/scripts/` | `node skills/xiaohongshu-comments/scripts/xhs_read_comments.mjs` |
| | | `node skills/xiaohongshu-comments/scripts/xhs_explore_comments_step.mjs` 等 |
| **xiaohongshu-creator-stats** | `skills/xiaohongshu-creator-stats/scripts/` | `node skills/xiaohongshu-creator-stats/scripts/xhs_creator_data.mjs` |

发布流程使用的公共模块：`skills/xiaohongshu-publish/scripts/lib/xhs_add_topic_tag.mjs`（由 xhs_publish_image_text、xhs_publish_longform_test 内部 import，无需直接运行）。

## 环境要求

- Node.js（ES modules）
- Chrome，Playwright：项目根 `npm install` 或 `pnpm install`
- 登录态：`temp_assets/xhs_storage_state.json` 或 `.playwright-xhs-profile`（运行登录脚本后生成）

详细用法见各技能的 SKILL.md：`skills/xiaohongshu-login/SKILL.md`、`skills/xiaohongshu-publish/SKILL.md` 等。
