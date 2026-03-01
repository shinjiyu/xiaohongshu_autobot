# DOM 自我探索 — 参考实现片段

以下为小红书发布页探索过程中使用的具体选择器与 `evaluate` 片段，供写探索脚本或业务脚本时复制/改写。

---

## 顶栏 tab：精确点击「写长文」（不点到上传图文）

```javascript
const clicked = await page.evaluate(() => {
  const all = document.querySelectorAll('*');
  for (const el of all) {
    const text = (el.textContent || '').trim();
    if (text !== '写长文') continue;
    const prev = el.previousElementSibling;
    const next = el.nextElementSibling;
    const prevText = (prev && prev.textContent || '').trim();
    const nextText = (next && next.textContent || '').trim();
    if (prevText.includes('上传图文') || nextText.includes('草稿箱') || prevText.includes('上传视频')) {
      el.click();
      return true;
    }
  }
  return false;
});
```

---

## 话题弹窗：只点容器内 #openclaw，不点推荐区

- **容器**：`#creator-editor-topic-container`（在 tippy 弹层内），列表项为 `.item`，项内话题名为 `span.name`，浏览数为 `span.num`。
- **Playwright 选择器**：  
  `page.locator('#creator-editor-topic-container .item').filter({ has: page.locator('span.name:has-text("#openclaw")') }).first()`
- **排除推荐区**：在 `evaluate` 中若存在 `document.querySelector('.recommend-topic-wrapper')`，则 `if (el.closest('.recommend-topic-wrapper')) continue;`，只对弹窗内项做 `getBoundingClientRect()` 并返回坐标，再用 `page.mouse.click(x, y)`。

---

## 每步 DOM 采集（inputs / buttons / editors）

```javascript
const dom = await page.evaluate(() => {
  const inputs = Array.from(document.querySelectorAll('input, textarea')).map((el) => ({
    tag: el.tagName.toLowerCase(),
    type: (el.type || '').slice(0, 20),
    placeholder: (el.getAttribute('placeholder') || '').slice(0, 60),
  }));
  const buttons = Array.from(document.querySelectorAll('button, [role="button"]'))
    .map((el) => (el.textContent || '').trim())
    .filter((t) => t.length > 0 && t.length < 50);
  const editors = Array.from(document.querySelectorAll('[contenteditable="true"], [class*="ProseMirror"]')).map((el) => ({
    tag: el.tagName.toLowerCase(),
    className: (el.className || '').slice(0, 100),
  }));
  return { inputs, buttons: [...new Set(buttons)], editors };
});
```

---

## 探索输出目录建议

- 步骤截图与 JSON：`temp_assets/explore_steps/step_N_名称.png`、`step_N_名称.json`
- 流程报告：`temp_assets/explore_steps/FLOW_REPORT.md`（步骤列表 + 输出路径）
- 汇总 JSON：`temp_assets/xxx_full_flow.json`（含各步摘要与截图路径）
