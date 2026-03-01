# 探索脚本模板参考

以下为「探索界面 → 输出 JSON + 截图」的脚本骨架，可复制后替换 URL、登录态路径、输出路径与站点特定选择器。

## 最小流程

```javascript
// 1. 启动（登录态或 profile）
const context = await loadSession(storageStatePathOrProfile);
const page = context.pages()[0] || await context.newPage();

// 2. 打开目标页
await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(2000);

// 3. 采集
const tabsOrNav = await page.evaluate(() => {
  const nodes = document.querySelectorAll('[class*="tab"], [role="tab"], nav a');
  return [...new Set(Array.from(nodes).map((n) => (n.textContent || '').trim()).filter(Boolean))];
});
const inputsByType = await page.evaluate(() => {
  const inps = document.querySelectorAll('input, textarea');
  return Array.from(inps).map((el) => ({
    tag: el.tagName.toLowerCase(),
    type: el.type || 'text',
    placeholder: (el.getAttribute('placeholder') || '').slice(0, 80),
    accept: (el.getAttribute('accept') || '').slice(0, 120),
    multiple: el.hasAttribute('multiple'),
  }));
});
const buttonsVisible = await page.evaluate(() => {
  const btns = document.querySelectorAll('button, [role="button"]');
  return [...new Set(Array.from(btns).map((b) => (b.textContent || '').trim()).filter(Boolean))];
});

// 4. 分模式（可选）：点击某 tab 后再采集
await page.locator('text=上传图文').first().click();
await page.waitForTimeout(2000);
const inputsAfter = await page.evaluate(() => { /* 同上 inputsByType */ });

// 5. 截图 + 写 JSON
await page.screenshot({ path: screenshotPath, fullPage: true });
fs.writeFileSync(outJsonPath, JSON.stringify({ url: page.url(), tabsOrNav, inputsByType, buttonsVisible, byMode: { 上传图文: { inputsAfterClick: inputsAfter } }, screenshot: screenshotPath }, null, 2));
```

## 禁止在探索脚本中执行

- 点击「发布」「提交」「支付」「确认订单」等最终提交类按钮
- 真实支付、真实发帖（除非明确要求并单独开关）

## 本仓库中的实现

| 脚本 | 目标页 | 输出 |
|------|--------|------|
| skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs | 创作者发布页 | temp_assets/xhs_publish_forms_explore.json、xhs_publish_explore_screenshot.png |
