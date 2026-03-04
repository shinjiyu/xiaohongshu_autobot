# 通用笔记发布工作流（探索结论）

本文档基于对创作者平台发布页的探索，描述**有哪几种发布形式**、**第一种（上传图文）如何操作**，不绑定粤若计划，不强制必须有图或固定文案。**不涉及真实发布**（探索时仅采集页面结构，不点击「发布」）。

---

## 1. 发布形式（创作者平台入口）

入口：`https://creator.xiaohongshu.com/publish/publish`。

页面上可见的发布类型（tab/导航）为：

| 类型 | 说明 | 采集到的控件要点 |
|------|------|------------------|
| **上传图文** | 图片 + 标题 + 正文 + 标签的笔记 | 一个 `input[type=file]`，accept 为 `.jpg,.jpeg,.png,.webp`，**multiple=true**，可多图 |
| **上传视频** | 视频笔记 | 一个 `input[type=file]`，accept 为 `.mp4,.mov,.flv,...`，单文件；页面提示：时长 4 小时内、最大 20GB、推荐 mp4/mov、超 1080P 建议网页端上传 |
| **写长文** | 长文/文章形态 | 见下文 2.5；探索输出含 `longFormDetail`（inputs、placeholders、按钮、富文本/编辑器节点） |

即：至少三种形式——**上传图文**、**上传视频**、**写长文**。

---

## 2. 第一种：上传图文 — 操作顺序与要点

### 2.1 进入该形式

- 打开发布页后，默认可能落在「上传视频」tab。
- **需先点击「上传图文」tab**，再操作图片/标题/正文/标签；否则会误用视频上传 input（单文件、视频格式）。

### 2.2 控件与顺序（通用，不绑业务）

1. **图片（可选多张）**  
   - 在「上传图文」下有一个 `input[type="file"]`，accept 含 `.jpg,.jpeg,.png,.webp`，**multiple=true**。  
   - 可一次选多张或多次选择；顺序即笔记内展示顺序。  
   - **不要求「必须有图」**：若产品允许，可仅发文字（需以实际页面/接口为准）；当前脚本通常「先图后文」。

2. **标题（可选）**  
   - 占位符常含「标题」或「填写标题」；locator 示例：`[placeholder*="标题"]`、`[placeholder*="填写标题"]`。  
   - 无固定前缀/后缀要求（粤若的「【粤若计划】」为业务约束，通用工作流不强制）。

3. **正文（可选）**  
   - 正文框多为 textarea 或可编辑区域；占位符常含「正文」「填写正文」「分享你的故事」等。  
   - 无固定文风或长度限制（粤若的「动物世界风」为业务约束）。

4. **标签**  
   - 可输入多个标签，具体交互以页面为准（输入后回车或选择推荐）。  
   - 无固定必选标签（粤若的 #异世界、#生物图鉴 等为业务约束）。

5. **发布按钮**  
   - 按钮文案多为「发布」「发布笔记」等。  
   - **探索/测试时不要点击**；自动化若需「仅走流程不发布」，可只做到「填完标题/正文/标签」或使用草稿（若有「存草稿」）。

### 2.3 与粤若旧流程的差异（通用化要点）

| 项目 | 粤若绑定 | 通用工作流 |
|------|----------|------------|
| 图片 | 必须有图；顺序固定为 ID 卡 + 生活图 | 图片可选；顺序由调用方传入列表即可 |
| 标题 | 必须【粤若计划】+ 生物名等 | 任意标题，无前缀要求 |
| 正文 | 动物世界风、来自生物卡 | 任意正文，无风格要求 |
| 标签 | 固定若干必选 | 任意标签，无必选 |

---

## 2.5 第三种：写长文 — 操作顺序与要点

### 2.5.1 进入该形式

- 打开发布页后，点击 **「写长文」tab** 进入长文发布模式（与「上传图文」「上传视频」并列）。

### 2.5.2 控件与顺序（由探索脚本采集）

探索脚本 `xhs_explore_publish_forms.mjs` 在点击「写长文」后会采集并写入 `xhs_publish_forms_explore.json` 的 `longFormDetail`：

- **inputsAfterClick**：该模式下的 `input` / `textarea`（含 type、placeholder、name、accept、multiple）。
- **placeholdersAfterClick**：所有占位符文案，便于定位标题/正文等输入框。
- **buttonsVisible**：可见按钮文案（如「发布」「存草稿」等），**探索时不点击发布**。
- **editorsOrContentEditable**：富文本/编辑器相关节点（`[contenteditable="true"]`、class 含 editor/Editor/richtext/ProseMirror 等），用于区分标题 vs 正文 vs 富文本正文。

长文形态通常包含：**标题**、**正文（可能为富文本）**、可选**封面图**；具体选择器与填写顺序以探索输出为准。截图见 `temp_assets/xhs_publish_explore_longform_screenshot.png`。

### 2.5.3 与上传图文的差异

| 项目 | 上传图文 | 写长文 |
|------|----------|--------|
| 主内容 | 多图 + 标题 + 正文（多为纯文本/简单格式） | 标题 + 长文正文（常为富文本/分段） |
| 图片 | 多图，input file multiple | 若有则为封面或文内插图，以页面为准 |
| 发布/草稿 | 发布笔记、存草稿 | 同平台，文案可能为「发布」/「存草稿」 |

---

## 3. 探索方式与「不真实发布」的约定

- **流程技能化**：自动探索界面元素并生成脚本的流程已整理为 Cursor Skill **explore-ui-to-script**（`.cursor/skills/explore-ui-to-script/SKILL.md`），包含：探索步骤、输出 schema、Explore-Only 约定、从探索结果到脚本的指引。
- **探索脚本**：`skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs`。  
  - 用已保存登录态打开发布页，采集 tab 文案、input/textarea、占位符、按钮文案；依次点击「上传图文」「写长文」采集各模式下的表单与编辑器节点，并截图。  
  - **不点击「发布」「发布笔记」**，不提交表单。  
- **输出**：`temp_assets/xhs_publish_forms_explore.json`（含 `firstTabDetail` 上传图文、`longFormDetail` 写长文）、`temp_assets/xhs_publish_explore_screenshot.png`（上传图文截图）、`temp_assets/xhs_publish_explore_longform_screenshot.png`（写长文截图）。  
- 若需「走一遍流程但仍不发布」，可：只填标题/正文/标签、不点发布；或使用「存草稿」入口（若有）。

---

## 4. 后续可做的通用化

- 在 `xhs_publish_image_text.mjs` 或子代理中提供**通用发布入口**：入参为 `images?: string[]`、`title?: string`、`content?: string`、`tags?: string[]`，内部只做「切到上传图文 → 传图（若有）→ 填标题/正文/标签」，不写死粤若规则。  
- 写长文已纳入探索（`longFormDetail`）；若需自动化发布长文，可基于探索结果实现「切到写长文 → 填标题/正文/封面」的流程。  
- 本文档仅基于一次探索；页面改版后需重新跑 `xhs_explore_publish_forms.mjs` 并更新本说明。
