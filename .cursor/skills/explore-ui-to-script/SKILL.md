---
name: explore-ui-to-script
description: 【第二级·页面自探索】自动探索 Web 界面元素（tabs、inputs、buttons、placeholders）并输出结构化数据与截图，用于生成或校准自动化脚本。适用于需要自动化某站点但选择器/流程未知、或需文档化表单结构时。探索阶段禁止点击提交/发布/支付等最终动作。须遵循第一级 playwright-constraints。
---

# 探索界面并生成脚本

当需要对某个 Web 页面的表单、多 tab、按钮等做自动化，但**选择器或操作顺序不确定**时，先做一次「仅探索、不提交」的自动化：打开页面 → 采集 DOM/文案结构 → 输出 JSON + 截图 → 用输出生成或校准脚本（如 Playwright）。

---

## 1. 何时使用

- 用户要求「探索某网站有哪些表单/发布形式」「先别发，把界面结构摸清楚再写脚本」
- 要为新站点或新页面写自动化，但不知道 tab 文案、input 的 accept/placeholder、按钮顺序
- 页面改版后需重新确认选择器与流程，希望有可重复的探索步骤

---

## 2. 探索流程（Workflow）

按顺序执行，并遵守「不点击最终提交」约定。

| 步骤 | 动作 | 产出 |
|------|------|------|
| 1. 准备会话 | 若页面需登录，使用已有 storage state 或持久化 profile 启动浏览器 | 可访问目标 URL 的 context |
| 2. 打开目标页 | `page.goto(targetUrl)`，等待 domcontentloaded + 短延时 | 当前 URL、必要时校验未跳转登录 |
| 3. 采集结构 | 用 `page.evaluate()` 收集：tab/导航文案、所有 input/textarea（type、placeholder、accept、multiple）、按钮可见文案 | 结构化对象（见下方输出 schema） |
| 4. 分模式采集（可选） | 若有多 tab/多形态（如图文/视频），依次点击各 tab，每次点击后再采集该形态下的 inputs/placeholders | 各形态的 `inputsByMode`、`placeholdersByMode` |
| 5. 截图 | `page.screenshot({ path, fullPage: true })` | 便于人工核对与文档化 |
| 6. 写出结果 | 将采集结果写入 JSON 文件（如 `temp_assets/xxx_explore.json`），截图路径一并记录 | 可被后续「生成脚本」步骤读取 |
| 7. 生成/校准脚本 | 根据 JSON 中的 tabs、inputs、placeholders、buttons 编写或更新 Playwright（或同类）脚本：选择器、操作顺序、明确不点击的按钮（发布/提交等） | 可执行的探索脚本或业务脚本 |

---

## 3. 输出 Schema（建议）

探索脚本产出的 JSON 建议包含：

```json
{
  "url": "当前页 URL",
  "exploredAt": "ISO 时间",
  "tabsOrNav": ["tab 或导航的可见文案"],
  "inputsByType": [
    { "tag": "input", "type": "file", "placeholder": "", "accept": ".jpg,.png", "multiple": true }
  ],
  "placeholders": ["所有 input/textarea 的 placeholder 去重"],
  "buttonsVisible": ["按钮或 role=button 的可见文案"],
  "byMode": { "上传图文": { "inputsAfterClick": [...], "placeholdersAfterClick": [] } },
  "screenshot": "截图文件路径"
}
```

- `byMode`：若做了「点击某 tab 后再采集」，键为模式名（如「上传图文」），值为该形态下的 inputs/placeholders，便于生成「先切 tab 再填表」的脚本。

---

## 4. 硬性约定（Explore-Only）

- **禁止**在探索脚本中点击会触发「最终提交」的控件：如「发布」「发布笔记」「提交」「支付」「确认下单」。可采集其文案用于文档或脚本内注释「不要点」。
- **允许**：点击仅用于切换形态的 tab、展开折叠、上传文件（若仅用于观察 accept 与 multiple，可传空或占位文件）、填写输入框（仅用于观察 placeholder/校验规则）。
- 若项目有「仅探索」开关（如 `--no-wait`、`--dry-run`），探索脚本应默认或通过参数避免长时间占用浏览器，便于 CI 或无头跑。

---

## 5. 从探索结果到脚本

- **选择器**：用 `tabsOrNav`、`buttonsVisible` 确定「先点哪个 tab」「按钮文案」；用 `placeholders`/`inputsByType` 确定标题、正文、文件 input 的 locator（如 `[placeholder*="标题"]`、`input[accept*=".jpg"]`）。
- **顺序**：按 `byMode` 或业务需求确定：先切 tab → 再传图（若有）→ 再填标题/正文/标签 → 不点发布（或仅点草稿）。
- **可复用**：探索脚本本身应参数化（目标 URL、登录态路径、输出路径），以便复用到同站其他页或其它项目；生成脚本时保留「探索输出路径」的注释或配置，便于页面改版后重跑探索再 diff。

---

## 6. 参考实现与资源

- **本仓库示例**：`skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs` — 用已保存登录态打开创作者发布页，采集 tabs/inputs/buttons，点击「上传图文」后再次采集，输出 JSON + 截图，不点击发布；支持 `--no-wait` 立即关闭。
- **输出与文档**：探索结果写入 `temp_assets/`；通用发布工作流说明见 `skills/xiaohongshu-publish/docs/generic-publish-workflow.md`（基于该探索产出）。

若需更细的采集项（如 aria-label、data-*、表单校验规则），在 `page.evaluate()` 中扩展采集对象即可，并同步更新上述 schema 与生成脚本的指引。
