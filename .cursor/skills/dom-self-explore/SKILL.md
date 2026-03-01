---
name: dom-self-explore
description: 【第二级·页面自探索】多步 DOM 自我探索的流程与模式提炼。在需自动化多 tab、弹窗、动态列表且选择器易错时，先按步探索并采集每步 DOM+截图，再据此写脚本。与 explore-ui-to-script 互补，侧重「精确定位 tab」「弹窗只点容器内项」「分步产出」。须遵循第一级 playwright-constraints。
---

# DOM 自我探索提炼

在自动化**多 tab、弹窗、推荐区与联想列表并存**的页面时，先做「仅探索、不提交」的多步 DOM 采集，用产出校准选择器与流程。本技能提炼自小红书发布页探索（话题弹窗、写长文 vs 上传图文 tab、上传图文→文字配图全流程）。

---

## 何时用

- 顶栏/侧栏有多个 tab，文案相似（如「上传图文」「写长文」），直接 `has-text` 易点到错误 tab
- 页上有「推荐区」与「输入后出现的弹窗」两类可点击项，需只点弹窗内项、不点推荐
- 流程多步（切 tab → 填表 → 弹窗选一项 → 下一步），需每步的 DOM 与截图以便写/改脚本

---

## 探索流程（与 explore-ui-to-script 一致）

1. 打开目标页（含登录态）→ 校验未跳转登录
2. **分步操作**：每步「点击/输入 → 等待稳定 → 采集 DOM → 截图 → 写 JSON」
3. 每步产出：`step_N_名称.json`（inputs、buttons、关键容器 id/class）、`step_N_名称.png`
4. **禁止**点击最终提交（发布/支付/下单等）
5. 用步骤 JSON 确定选择器与顺序，再写或校准 Playwright 脚本

---

## 提炼模式

### 1. 顶栏 tab 精确定位

多个 tab 文案并列时，避免用 `locator('...:has-text("写长文")').first()` 点到页面其他区域。

- **用 `page.evaluate()`**：遍历节点，取 `textContent.trim() === '写长文'`，且其 `previousElementSibling` / `nextElementSibling` 为相邻 tab（如含「上传图文」「上传视频」），再 `el.click()`。
- **或**先定位 tab 容器（含「上传视频」「上传图文」「写长文」的父节点），再在该容器内取文本为「写长文」的节点点击。

### 2. 弹窗内只点指定容器

页上同时存在「推荐区」（如 .recommend-topic-wrapper）和「输入后出现的弹窗」（如 #tippy-1、#creator-editor-topic-container）时，只点弹窗内项。

- **选择器**：在弹窗容器内取项，例如 `#creator-editor-topic-container .item` 且其下 `span.name` 为目标文案；**排除**在 `.recommend-topic-wrapper` 内的节点。
- **或**在 `evaluate` 中：`if (el.closest('.recommend-topic-wrapper')) return;`，只对弹窗内元素取 `getBoundingClientRect()` 再 `page.mouse.click(x, y)`。

### 3. 分步产出便于校准

- 每步单独 JSON：`inputs`、`buttons`、`editors`（contenteditable/ProseMirror 等）、关键容器 id/class。
- 截图与 JSON 同目录、同步骤命名，便于人工核对和选择器回溯。
- 流程报告（如 FLOW_REPORT.md）列出步骤与产出文件，并注明「不点击发布」。

### 4. 探索脚本可参数化

- 输出目录、目标 URL、登录态路径作为参数或常量，便于同站其他页复用。
- 支持 `--no-wait` 等开关，探索结束即关浏览器，便于重复跑。

---

## 本仓库参考

- **流程与约定**：见 [explore-ui-to-script](explore-ui-to-script/SKILL.md)。
- **发布页多 tab + 分模式采集**：`skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs` → `temp_assets/xhs_publish_forms_explore.json`。
- **话题弹窗容器**：`#creator-editor-topic-container .item` + `span.name`（只点此项，不点推荐区）；实现见 `skills/xiaohongshu-publish/scripts/lib/xhs_add_topic_tag.mjs`。
- **写长文 tab 与上传图文 tab 区分**：用 evaluate 找 `textContent === '写长文'` 且相邻为上传图文/上传视频的节点再点击；探索脚本见 `skills/xiaohongshu-publish/scripts/xhs_explore_write_longform_full.mjs`（写长文流程暂未完全打通，仅作 tab 定位参考）。

## 更多片段

具体选择器与 `evaluate` 代码见 [reference.md](reference.md)。
