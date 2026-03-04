# 技能体系结构

本仓库采用**三级技能结构**：先满足通用 Playwright 约束，再通过页面自探索确定选择器与流程，最后在小红书具体技能中执行操作。

---

## 第一级：Playwright 使用约束

**作用**：所有基于 Playwright 的脚本与流程须先遵循，与具体站点无关。

| Skill | 说明 |
|-------|------|
| [playwright-constraints](.cursor/skills/playwright-constraints/SKILL.md) | 有头、不下载浏览器、不用 @playwright/test、profile/多开占用、storage state、data URL 提取须在页内一体化、与 cursor-ide-browser 边界 |

**何时用**：写或改任何技能目录内 `skills/*/scripts/*.mjs` 中的浏览器自动化、或新增探索/发布脚本时，先查阅并遵守第一级约束。

---

## 第二级：页面自探索

**作用**：在选择器或流程不确定时，先做「仅探索、不提交」的采集（DOM + 截图 + JSON），再据此写或校准脚本。

| Skill | 说明 |
|-------|------|
| [explore-ui-to-script](.cursor/skills/explore-ui-to-script/SKILL.md) | 通用流程：打开页 → 采集 tabs/inputs/buttons → 输出 JSON + 截图 → 生成/校准脚本；禁止点击最终提交 |
| [dom-self-explore](.cursor/skills/dom-self-explore/SKILL.md) | 易错场景模式：顶栏 tab 精确定位、弹窗只点容器内项、分步产出；与 explore-ui-to-script 互补 |

**何时用**：新页面、新 tab/弹窗、改版后选择器失效时，先跑探索脚本（如 `xhs_explore_publish_forms.mjs`），再按产出写业务脚本。须遵守第一级约束（有头、不点发布等）。

---

## 第三级：小红书具体操作技能

**作用**：在已满足第一级、且必要时做过第二级探索的前提下，执行登录、发布、评论、数据等具体操作。

| Skill | 说明 |
|-------|------|
| [xiaohongshu-login](skills/xiaohongshu-login/SKILL.md) | 双站登录、扫码等待、保存 profile / storage state |
| [xiaohongshu-publish](skills/xiaohongshu-publish/SKILL.md) | 发布图文（图片+文字）、文字生图（仅文字时先按 gemini-api-image-generation 生图再发布）、发长文（调度中）；脚本用法、故障排除 |
| [xiaohongshu-comments](skills/xiaohongshu-comments/SKILL.md) | 读评论、探索评论、通知页；回复入口与能力边界 |
| [xiaohongshu-creator-stats](skills/xiaohongshu-creator-stats/SKILL.md) | 创作者平台创作数据拉取 |
| [xhs-add-topic-tag](.cursor/skills/xhs-add-topic-tag/SKILL.md) | 发布页添加 #话题（#openclaw 等），供各发布方式复用 |

**何时用**：用户要求「登录小红书」「发笔记」「读评论」「拉取创作数据」「加话题」等时，直接使用对应第三级技能；实现时调用该技能目录内 `scripts/` 下脚本，并遵循第一级约束。新流程或选择器不确定时，先做第二级探索。

---

## 关系小结

```
第一级 playwright-constraints  ←── 所有 Playwright 脚本/探索/发布均须遵循
         ↓
第二级 explore-ui-to-script / dom-self-explore  ←── 新页面或选择器不明时先探索
         ↓
第三级 xiaohongshu-* / xhs-add-topic-tag  ←── 具体业务：登录、发布、评论、数据、话题
```

发布流程**直接调用** 各技能目录内脚本（如 `skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs`、`xhs_publish_longform_test.mjs`），无需通过 agent；技能与脚本即为主入口。
