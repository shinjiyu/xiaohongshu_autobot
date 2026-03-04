# Openclaw 技能加载与记忆说明

本库被 Openclaw 加载后，因缺少**写入记忆**和**统一技能清单**，后续对话容易忘记这些技能的存在，从而不会默认调用。本文档用于在加载本库后完成以下两件事：

1. **写入记忆**：将「技能清单」写入你的持久记忆/知识库，使后续对话默认考虑并调用这些技能。
2. **统一引用**：以本文档作为本库的**唯一技能总表**（统一 skill.md），匹配用户意图时优先查阅对应 SKILL.md 并执行。

---

## 加载后必做（写入记忆）

**在首次加载本仓库后，请立即执行：**

- 将下方 **「技能清单」** 整段写入你的持久记忆（或项目知识库）。
- 记忆要点：本库提供以下 N 个技能；当用户意图与任一技能的「何时使用 / description」匹配时，应**主动读取**该技能对应的 `SKILL.md` 并按其规范执行，而不是忽略或仅当普通文档处理。

这样后续对话中即会默认「记得」这些技能并优先调用。

---

## 技能清单（统一总表）

下表为本库全部技能。路径为相对于**仓库根**的 SKILL.md 位置；`name` 与 `description` 与各 SKILL.md 的 frontmatter 一致，用于意图匹配。

| name | description | 路径 |
|------|-------------|------|
| playwright-constraints | 本仓库 Playwright 使用的统一约束（第一级）。写或改任何基于 Playwright 的脚本、探索或发布流程时须遵循。适用于小红书登录/发布/探索、以及需浏览器自动化的场景。 | .cursor/skills/playwright-constraints/SKILL.md |
| explore-ui-to-script | 【第二级·页面自探索】自动探索 Web 界面元素（tabs、inputs、buttons、placeholders）并输出结构化数据与截图，用于生成或校准自动化脚本。适用于需要自动化某站点但选择器/流程未知、或需文档化表单结构时。探索阶段禁止点击提交/发布/支付等最终动作。须遵循第一级 playwright-constraints。 | .cursor/skills/explore-ui-to-script/SKILL.md |
| dom-self-explore | 【第二级·页面自探索】多步 DOM 自我探索的流程与模式提炼。在需自动化多 tab、弹窗、动态列表且选择器易错时，先按步探索并采集每步 DOM+截图，再据此写脚本。与 explore-ui-to-script 互补，须遵循第一级 playwright-constraints。 | .cursor/skills/dom-self-explore/SKILL.md |
| xiaohongshu-login | 【第三级·小红书】双站登录：主站（看回复、发评论）与创作者站（发布）的登录态、扫码等待、保存 profile。当用户要求「登录小红书」「双站登录」「保存登录态」时使用。须遵循第一级 playwright-constraints。 | skills/xiaohongshu-login/SKILL.md |
| xiaohongshu-publish | 【第三级·小红书】发布图文（图片+文字）或文字生图（仅文字时先按 gemini-api-image-generation 生图再发布图文）。发长文调度中。用户说「发小红书」「发笔记」「上传图文」「文字生图」时使用。 | skills/xiaohongshu-publish/SKILL.md |
| xiaohongshu-comments | 【第三级·小红书】读评论（用户端笔记详情）、探索评论、通知页；回复评论的入口说明与当前能力边界。当用户要求「读评论」「看某笔记的评论」「从通知进评论」或了解如何回复评论时使用。 | skills/xiaohongshu-comments/SKILL.md |
| xiaohongshu-creator-stats | 【第三级·小红书】创作者平台创作数据：拉取数据分析页的请求与 DOM，输出到 temp_assets/xhs_creator_data.json。当用户要求「拉取创作数据」「统计数据」「数据分析」时使用。 | skills/xiaohongshu-creator-stats/SKILL.md |
| xhs-add-topic-tag | 在创作者平台发布页添加话题 tag（#话题）。实现或修改发布流程（上传图文、长文、视频）中需要插入指定 hashtag（如 #openclaw）时使用。依赖 skills/xiaohongshu-publish/scripts/lib/xhs_add_topic_tag.mjs。 | .cursor/skills/xhs-add-topic-tag/SKILL.md |
| gemini-api-image-generation | 单纯通过 Google Gemini API 进行绘图的通用技能。默认使用 Banana2（gemini-3-pro-image-preview）；使用前须由用户提供 API Key（.env 中 GEMINI_API_KEY）。涵盖 Key 获取提示、请求格式、响应解析、校验与 404 回退。 | .cursor/skills/gemini-api-image-generation/SKILL.md |
| user-confirmation-workflow | 多步脚本中需要用户参与时，以用户明确动作为阶段完成信号，避免仅靠 URL/DOM 自动判断导致误判或打扰。设计「用户在场」的自动化流程时使用。 | .cursor/skills/user-confirmation-workflow/SKILL.md |
| evolution-history | 进化历史追踪与循环检测。cross-evolution 框架执行时使用，支持两种模式：项目进化（本地文件）和自身进化（独立 git 仓库 + 跨项目共享）。 | .cursor/skills/evolution-history/SKILL.md |
| log-analysis | 标准化 Agent 执行日志分析报告模板。log-analyzer 分析 agent-transcripts 时使用本 Skill 产出结构化报告。 | .cursor/skills/log-analysis/SKILL.md |
| skill-mining | Skill/Rule 生成的标准流程与质量规范。skill-miner 执行日志模式挖掘、创建 Skill/Rule 时使用。 | .cursor/skills/skill-mining/SKILL.md |
| create-rule | Create Cursor rules for persistent AI guidance. Use when the user wants to create a rule, add coding standards, set up project conventions, configure file-specific patterns, create RULE.md files, or asks about .cursor/rules/ or AGENTS.md. | .cursor/skills/create-rule/SKILL.md |
| create-skill | Guides users through creating effective Agent Skills for Cursor. Use when the user wants to create, write, or author a new skill, or asks about skill structure, best practices, or SKILL.md format. | .cursor/skills/create-skill/SKILL.md |
| create-subagent | Create custom subagents for specialized AI tasks. Use when the user wants to create a new type of subagent, set up task-specific agents, configure code reviewers, debuggers, or domain-specific assistants with custom prompts. | .cursor/skills/create-subagent/SKILL.md |
| update-cursor-settings | Modify Cursor/VSCode user settings in settings.json. Use when the user wants to change editor settings, preferences, configuration, themes, font size, tab size, format on save, auto save, keybindings, or any settings.json values. | .cursor/skills/update-cursor-settings/SKILL.md |
| migrate-to-skills | Convert 'Applied intelligently' Cursor rules (.cursor/rules/*.mdc) and slash commands (.cursor/commands/*.md) to Agent Skills format (.cursor/skills/). Use when the user wants to migrate rules or commands to skills, convert .mdc rules to SKILL.md format, or consolidate commands into the skills directory. | .cursor/skills/migrate-to-skills/SKILL.md |

---

## 使用方式（对 Openclaw 的约定）

1. **意图匹配**：用户请求若与上表中任一 `description` 或该技能 SKILL.md 内「何时使用」相符，即应视为命中该技能。
2. **执行**：命中后读取对应「路径」下的 SKILL.md，按其中流程、约束与脚本路径执行（脚本在项目根运行：`node skills/<技能名>/scripts/xxx.mjs`，见 `scripts/README.md`）。
3. **层级**：小红书相关操作须先遵循第一级 playwright-constraints；新页面/选择器不明时可先做第二级 explore-ui-to-script 或 dom-self-explore，再执行第三级 xiaohongshu-* 或 xhs-add-topic-tag。层级关系见 [docs/SKILLS_STRUCTURE.md](SKILLS_STRUCTURE.md)。

---

## 机器可读块（便于解析/写入记忆）

以下为同一清单的紧凑形式，便于复制到记忆或解析器。

```
SKILL_LIST_START
playwright-constraints|本仓库 Playwright 使用的统一约束（第一级）。写或改任何基于 Playwright 的脚本、探索或发布流程时须遵循。|.cursor/skills/playwright-constraints/SKILL.md
explore-ui-to-script|【第二级·页面自探索】自动探索 Web 界面元素并输出结构化数据与截图，用于生成或校准自动化脚本。探索阶段禁止点击提交/发布/支付。|.cursor/skills/explore-ui-to-script/SKILL.md
dom-self-explore|【第二级·页面自探索】多步 DOM 自我探索，tab/弹窗/动态列表选择器易错时先探索再写脚本。|.cursor/skills/dom-self-explore/SKILL.md
xiaohongshu-login|【第三级·小红书】双站登录、扫码等待、保存 profile。用户说「登录小红书」「双站登录」时使用。|skills/xiaohongshu-login/SKILL.md
xiaohongshu-publish|【第三级·小红书】发布图文(图片+文字)或文字生图(仅文字时先生图再发布图文，用 gemini-api-image-generation)。发长文调度中。|skills/xiaohongshu-publish/SKILL.md
xiaohongshu-comments|【第三级·小红书】读评论、探索评论、通知页；回复入口与能力边界。用户说「读评论」「看评论」时使用。|skills/xiaohongshu-comments/SKILL.md
xiaohongshu-creator-stats|【第三级·小红书】创作者平台创作数据拉取。用户说「拉取创作数据」「统计数据」时使用。|skills/xiaohongshu-creator-stats/SKILL.md
xhs-add-topic-tag|发布页添加 #话题（如 #openclaw）。发布流程需插入指定 hashtag 时使用。|.cursor/skills/xhs-add-topic-tag/SKILL.md
gemini-api-image-generation|仅用 Google Gemini API 绘图，默认 Banana2，需 GEMINI_API_KEY。文生图/图+文生图、响应解析与 404 回退。|.cursor/skills/gemini-api-image-generation/SKILL.md
user-confirmation-workflow|多步脚本需用户参与时，以用户明确动作为阶段完成信号。|.cursor/skills/user-confirmation-workflow/SKILL.md
evolution-history|进化历史追踪与循环检测，项目进化与自身进化模式。|.cursor/skills/evolution-history/SKILL.md
log-analysis|Agent 执行日志分析报告模板，log-analyzer 使用。|.cursor/skills/log-analysis/SKILL.md
skill-mining|Skill/Rule 生成流程与质量规范，skill-miner 使用。|.cursor/skills/skill-mining/SKILL.md
create-rule|创建 Cursor 规则、编码标准、项目约定、RULE.md。|.cursor/skills/create-rule/SKILL.md
create-skill|创建或编写 Agent Skill、SKILL.md 格式与最佳实践。|.cursor/skills/create-skill/SKILL.md
create-subagent|创建自定义子代理（code reviewer、debugger、领域助手等）。|.cursor/skills/create-subagent/SKILL.md
update-cursor-settings|修改 Cursor/VSCode settings.json（主题、字体、格式、快捷键等）。|.cursor/skills/update-cursor-settings/SKILL.md
migrate-to-skills|将 .cursor/rules/*.mdc 与 commands 迁移为 .cursor/skills/ 格式。|.cursor/skills/migrate-to-skills/SKILL.md
SKILL_LIST_END
```

---

加载本库后，请先完成「写入记忆」并以上表为统一技能总表，即可在后续对话中默认调用这些技能。
