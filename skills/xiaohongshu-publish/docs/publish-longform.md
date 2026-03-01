# 上传图文-文字配图 技能

在创作者平台使用 **上传图文 → 文字配图** 流程发布笔记：填写标题与正文，点击「生成图片」后可选封面/AI 生成。测试阶段脚本**停在点击发布之前**，浏览器保持打开，由人工核对或手动点击发布。

（注：与「写长文」tab 不同，本流程为 上传图文 tab 下的 文字配图 子模式。）

---

## 1. 触发场景

- 用户说「发长文」「写长文」「发布长文」「发文章」
- 用户提供标题与正文（可选封面图路径）

---

## 2. 执行方式

### 2.1 测试脚本（推荐先跑）

**脚本**：`skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs`

- 用已保存登录态打开发布页，点击「写长文」tab，自动填**测试标题 + 测试正文**。
- **默认不点击发布**，填完后浏览器保持打开；在终端**按回车**后脚本才关闭浏览器。
- 若存在 `temp_assets/xhs_publish_forms_explore.json` 且含 `longFormDetail`，会优先用探索结果中的 placeholder/编辑器选择器，提高填写成功率。

```bash
# 只填表，不发布；核对后关浏览器，回到终端按回车退出
node skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs

# 填表后立即关浏览器（不等待回车）
node skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs --no-wait

# 填表并点击发布（慎用）
node skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs --publish
```

### 2.2 自主探索流程（推荐）

用「每步截图 + DOM 采集」自动摸清整条发布路径，无需人工逐步教。

```bash
node skills/xiaohongshu-publish/scripts/xhs_explore_text_peitu_publish.mjs
```

- 输出目录：`temp_assets/explore_steps/`
- 每步：`step_*.png`（截图）、`step_*.json`（inputs/buttons/keyText 等）
- 流程结论：`temp_assets/explore_steps/FLOW_REPORT.md`（要填什么、点什么、用哪些选择器）

也可用旧探索脚本仅采集合集：`node skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs --no-wait` → `xhs_publish_forms_explore.json`。

### 2.3 流程顺序（由探索脚本自动得出，见 FLOW_REPORT.md）

1. 打开发布页 → 点击「**上传图文**」tab → 点击「**文字配图**」
2. 填写正文（必填，否则「生成图片」不可点）：`.tiptap.ProseMirror`
3. **生成图片**： 点击 `span.edit-text-button-text:has-text("生成图片")`，等待界面切换
4. **下一步**： 点击「下一步」按钮，进入发布前最后一屏
5. 发布页： 填标题（`input[placeholder*="填写标题会有更多赞哦"]`）、可选封面；点「发布」即发布（测试脚本不点发布）

### 2.4 入参（后续可扩展）

当前测试脚本使用内置测试文案。要做成「可用的发长文技能」，可扩展为：

- **title**： string，标题（建议 ≤30 字）
- **content**： string，正文（支持多段、换行）
- **coverImage**？（可选）： 封面图路径；脚本在「生成图」步骤会尝试使用 `temp_assets/xhs_longform_cover_placeholder.png` 或入参路径
- **dryRun**：  true = 只填表不点发布，浏览器保持打开直到回车；false = 填表后点击发布

---

## 3. 流程要点

1. **登录**：与图文发布相同，需创作者站已登录（`xhs_storage_state.json` 或 `.playwright-xhs-profile`）。
2. **切到写长文**： 打开发布页后先点击「写长文」tab，再填标题/正文。
3. **标题**： 多为 `input[placeholder*="标题"]` 或探索结果中的对应 placeholder。
4. **正文**： 写长文多为富文本（contenteditable 或 ProseMirror/ql-editor）；需 focus 后输入或粘贴。
5. **测试阶段**： 脚本停在发布前，不关窗口；人工核对后可选手动发布，再在终端按回车退出。

---

## 4. 故障排除

- **未找到写长文 tab**： 确认当前为创作者发布页 `creator.xiaohongshu.com/publish/publish`，且页面已加载完成；可先跑 `xhs_explore_publish_forms.mjs` 看截图。
- **标题/正文未填上**： 先跑探索脚本生成 `longFormDetail`，再跑测试脚本（会优先用探索结果中的选择器）。若仍失败，根据 `xhs_publish_explore_longform_screenshot.png` 与 `longFormDetail.editorsOrContentEditable` 调整选择器。
- **登录**： 见 `skills/xiaohongshu-login/SKILL.md`；推荐 `node skills/xiaohongshu-login/scripts/xhs_login.mjs` 完成双站登录。

---

## 5. 相关文件

- 测试脚本：`skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs`
- **测试日志**：`temp_assets/xhs_longform_test_log.txt`（每次运行追加：步骤、标题/正文是否填成、滚动结果、结果汇总，便于排查）
- 探索脚本：`skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs`
- 探索输出：`temp_assets/xhs_publish_forms_explore.json`（`longFormDetail`）、`temp_assets/xhs_publish_explore_longform_screenshot.png`
- 通用发布流程：`skills/xiaohongshu-publish/docs/generic-publish-workflow.md`（含写长文 2.5 节）
