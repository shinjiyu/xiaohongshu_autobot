---
name: xhs-add-topic-tag
description: Adds a topic tag (#话题) on Xiaohongshu creator publish pages. Use when implementing or modifying publish flows (upload image+text, longform, video) that need to insert a specific hashtag like #openclaw. Relies on the shared script skills/xiaohongshu-publish/scripts/lib/xhs_add_topic_tag.mjs.
---

# 小红书发布页添加话题 Tag

## 何时用

- 在**任意发布方式**（上传图文、写长文、视频发布等）中需要自动加上指定话题（如 `#openclaw`）时。
- 页面上有「# 话题」入口、且输入 `#` 后会弹出联想列表的创作服务平台发布页。

## 通用流程（已固化）

1. 点击按钮「话题」→ 等待约 600ms。
2. **不点输入框**（会被 tippy 挡住），直接键盘输入 `#` → 等待约 1.2s。
3. 输入话题名（如 `openclaw`）→ 等待约 2s。
4. 在弹窗 `#creator-editor-topic-container` 内，点击 `.item` 下 `span.name` 为 `#<tagName>` 的那一行。

页上默认推荐（如 #小红书社区公约）是提示词，可不处理。

## 代码用法

统一使用项目内封装，不要重写一套：

```js
import { addTopicTag } from './lib/xhs_add_topic_tag.mjs';  // 或按脚本相对路径

// 在已有 Playwright page 上（已进入发布页）
const ok = await addTopicTag(page, 'openclaw');
if (ok) {
  // 已成功选中弹窗内的 #openclaw
}
```

可选参数：

```js
await addTopicTag(page, 'openclaw', {
  waitAfterClick: 600,   // 点击「话题」后等待 ms，默认 600
  log: (msg) => console.log(msg),
});
```

## 实现位置

- **可复用实现**：`skills/xiaohongshu-publish/scripts/lib/xhs_add_topic_tag.mjs`，导出 `addTopicTag(page, tagName, options)`。
- 各发布脚本（如 `xhs_publish_longform_test.mjs`）应 import 并调用该函数，而不是内联一套话题输入逻辑。

## DOM 依赖

- 话题按钮：`getByRole('button', { name: '话题' })`。
- 弹窗列表：`#creator-editor-topic-container .item`，每项含 `span.name`（话题名）和 `span.num`（浏览数）。
- 只点击 `span.name` 文本为 `#<tagName>` 的 `.item`，避免点到默认推荐。
