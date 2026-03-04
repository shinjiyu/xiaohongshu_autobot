# 小红书发布相关 — 当前工作成果

**技能体系**：三级结构见 [docs/SKILLS_STRUCTURE.md](SKILLS_STRUCTURE.md)。第一级 Playwright 约束 → 第二级 页面自探索 → 第三级 小红书技能。发布直接调用脚本，已删除 xiaohongshu-publisher、playwright-image-generator agent。

## 1. 已打通的流程

### 上传图文 → 文字配图（发长文形态）

- **脚本**：`skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs`
- **路径**：发布页 → 上传图文 tab → 文字配图 → 填正文（`.tiptap.ProseMirror`）→ 生成图片 → 下一步 → 发布页填标题、加话题、可选发布
- **用法**：
  - `node skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs` — 只填表不发布，按回车关浏览器
  - `node skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs --no-wait` — 填表后立即关
  - `node skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs --publish` — 填表并点击发布

### 上传图文 → 上传图片（多图+标题+正文）

- **脚本**：`skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs`（粤若计划队列发布）
- **测试用法**：`node skills/xiaohongshu-publish/scripts/xhs_publish_image_text.mjs --test-upload` — 用新内容（OpenClaw 打招呼 + #openclaw）跑一遍上传图片流程，默认不点发布；加 `--publish` 则点发布
- **路径**：发布页 → 上传图文 tab → 选图上传 → 填标题、正文 → 加话题 #openclaw（可选）→ 发布

---

## 2. 通用能力

### 话题 Tag 输入（#openclaw 等）

- **模块**：`skills/xiaohongshu-publish/scripts/lib/xhs_add_topic_tag.mjs`，导出 `addTopicTag(page, tagName, options)`
- **逻辑**：点「话题」→ 键盘输入 `#` → 等弹窗 → 输入 tag 名 → 只点弹窗内 `#creator-editor-topic-container` 里对应项（不点推荐区的小红书公约等）
- **技能**：`.cursor/skills/xhs-add-topic-tag/SKILL.md` — 任意发布方式需要加话题时复用该模块

---

## 3. 探索与临时产出

- **发布页形式探索**：`skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs` → 输出 `temp_assets/xhs_publish_forms_explore.json`（含上传图文、写长文等 tab 下 inputs/buttons/editors），供测试脚本优先选用选择器
- **写长文**：顶栏「写长文」tab 与「上传图文」并列，点进去为「新的创作」「导入链接」；编辑流程与到发布页的完整路径暂未继续实现，相关探索脚本保留但不作为当前主流程
- **DOM 自我探索提炼**：`.cursor/skills/dom-self-explore/SKILL.md` — 多步 DOM 探索的流程与模式（何时用、分步采集、顶栏 tab 精确定位、弹窗只点容器内项、不点最终提交）；具体选择器与 evaluate 片段见同目录 `reference.md`

---

## 4. 保留的临时文件（temp_assets）

| 文件 | 用途 |
|------|------|
| `xhs_storage_state.json` | 登录态，供发布/探索脚本使用 |
| `xhs_publish_image_text_status.json` | 发布图文队列状态（由 `xhs_publish_image_text.mjs` 读写） |
| `xhs_publish_forms_explore.json` | 发布页表单探索结果，供 `xhs_publish_longform_test.mjs` 选择器参考 |
| `xhs_upload_test.png` | 上传图片测试用占位图（1×1），`--test-upload` 时若无其他图则使用 |

其余截图、探索步骤 JSON、话题弹窗 DOM 等已按「临时文件」清理。

---

## 5. 脚本索引（发布相关）

| 脚本 | 说明 |
|------|------|
| `xhs_login.mjs` | 双站登录，保存登录态 |
| `xhs_explore_publish_forms.mjs` | 探索发布页形式，生成 xhs_publish_forms_explore.json |
| `xhs_publish_image_text.mjs` | 粤若队列发布；`--test-upload` 上传图文·上传图片测试 |
| `xhs_publish_longform_test.mjs` | 上传图文→文字配图 全流程测试（到发布页/可选发布） |
| `lib/xhs_add_topic_tag.mjs` | 通用：在发布页添加话题 tag |
