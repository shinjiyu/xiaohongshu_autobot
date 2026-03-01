#!/usr/bin/env node
/**
 * 探索「写长文」功能：写长文入口在上传图文边上，点击后采集该页的 DOM/表单/按钮/编辑器。
 * 不点击「文字配图」（那是上传图文下的子模式）。
 * 用法: node skills/xiaohongshu-publish/scripts/xhs_explore_write_longform.mjs [--no-wait]
 * 输出: temp_assets/xhs_write_longform_explore.json, temp_assets/xhs_write_longform_explore.png
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..');
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state.json');
const OUT_JSON = path.join(ROOT, 'temp_assets', 'xhs_write_longform_explore.json');
const OUT_SCREENSHOT = path.join(ROOT, 'temp_assets', 'xhs_write_longform_explore.png');
const PUBLISH_URL = 'https://creator.xiaohongshu.com/publish/publish';

async function main() {
  console.log('════════════════════════════════════════════════════════════');
  console.log('  探索「写长文」功能（入口在上传图文边上）');
  console.log('════════════════════════════════════════════════════════════\n');

  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });

  const useStorage = fs.existsSync(STORAGE_STATE_FILE);
  let context;
  let browser = null;

  if (useStorage) {
    console.log('使用已保存登录态…');
    browser = await chromium.launch({
      channel: 'chrome',
      headless: false,
      args: ['--disable-blink-features=AutomationControlled'],
    });
    context = await browser.newContext({
      storageState: STORAGE_STATE_FILE,
      viewport: { width: 1280, height: 900 },
    });
  } else {
    console.log('未找到 xhs_storage_state.json，使用持久化 profile…');
    context = await chromium.launchPersistentContext(path.join(ROOT, '.playwright-xhs-profile'), {
      channel: 'chrome',
      headless: false,
      viewport: { width: 1280, height: 900 },
      args: ['--disable-blink-features=AutomationControlled'],
    });
  }

  const page = context.pages()[0] || await context.newPage();

  console.log('打开发布页…');
  await page.goto(PUBLISH_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(4000);

  const url = page.url();
  if (url.includes('login') || url.includes('passport')) {
    console.log('未登录，请先运行 node skills/xiaohongshu-login/scripts/xhs_login.mjs 或保存登录态');
    await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    process.exit(1);
  }

  // 采集当前页顶栏 tab 文案（上传视频 / 上传图文 / 写长文 / 草稿箱 等）
  const topTabs = await page.evaluate(() => {
    const nodes = document.querySelectorAll('[class*="tab"], [role="tab"], nav a, [class*="menu"] a, [class*="publish"] [class*="item"]');
    const texts = [];
    nodes.forEach((n) => {
      const t = (n.textContent || '').trim();
      if (t.length > 0 && t.length < 40) texts.push(t);
    });
    return [...new Set(texts)];
  });

  console.log('点击「写长文」tab（在上传图文边上）…');
  let clickOk = false;
  try {
    const longFormTab = page.locator(
      'span:text-is("写长文"), div:text-is("写长文"), a:text-is("写长文"), [class*="tab"]:has-text("写长文")'
    ).first();
    await longFormTab.click({ timeout: 8000 });
    await page.waitForTimeout(4000);
    clickOk = true;
  } catch (e) {
    console.log('  ⚠️ 点击写长文失败:', e.message);
  }

  const out = {
    url,
    exploredAt: new Date().toISOString(),
    topTabs,
    writeLongFormClickOk: clickOk,
    inputs: [],
    placeholders: [],
    buttonsVisible: [],
    editorsOrContentEditable: [],
    imageRelatedButtonTexts: [],
    sectionOrStepLabels: [],
    error: null,
    screenshot: OUT_SCREENSHOT,
  };

  if (clickOk) {
    out.inputs = await page.evaluate(() => {
      const inps = document.querySelectorAll('input, textarea');
      return Array.from(inps).map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: (el.getAttribute('type') || el.type || 'text').slice(0, 20),
        placeholder: (el.getAttribute('placeholder') || '').slice(0, 80),
        name: (el.getAttribute('name') || '').slice(0, 60),
        accept: (el.getAttribute('accept') || '').slice(0, 100),
        multiple: el.hasAttribute('multiple'),
      }));
    });
    out.placeholders = [...new Set(out.inputs.map((i) => i.placeholder).filter(Boolean))];

    out.buttonsVisible = await page.evaluate(() => {
      const btns = document.querySelectorAll('button, [role="button"], a[class*="button"]');
      return [...new Set(Array.from(btns).map((el) => (el.textContent || '').trim()).filter((t) => t.length > 0 && t.length < 50))];
    });

    out.imageRelatedButtonTexts = await page.evaluate(() => {
      const nodes = document.querySelectorAll('button, [role="button"], a, span[class*="btn"], div[class*="button"]');
      const texts = [];
      nodes.forEach((el) => {
        const t = (el.textContent || '').trim();
        if (/生成图|配图|封面|上传图|插入图|添加图|AI|选图|下一步/.test(t) && t.length < 40) texts.push(t);
      });
      return [...new Set(texts)];
    });

    out.editorsOrContentEditable = await page.evaluate(() => {
      const nodes = document.querySelectorAll(
        '[contenteditable="true"], [class*="editor"], [class*="Editor"], [class*="richtext"], [class*="ProseMirror"], [class*="ql-editor"]'
      );
      return Array.from(nodes).map((el) => ({
        tag: el.tagName.toLowerCase(),
        className: (el.className || '').slice(0, 120),
        placeholder: (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').slice(0, 80),
        role: (el.getAttribute('role') || '').slice(0, 30),
      }));
    });

    out.sectionOrStepLabels = await page.evaluate(() => {
      const nodes = document.querySelectorAll('[class*="step"], [class*="section"], [class*="title"], h2, h3, [class*="label"]');
      const texts = [];
      nodes.forEach((el) => {
        const t = (el.textContent || '').trim();
        if (t.length > 0 && t.length < 80) texts.push(t);
      });
      return [...new Set(texts)].slice(0, 50);
    });
  } else {
    out.error = '写长文 tab 未点击成功';
  }

  await page.screenshot({ path: OUT_SCREENSHOT, fullPage: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2), 'utf8');

  console.log('\n已写入:', OUT_JSON);
  console.log('截图:', OUT_SCREENSHOT);
  if (out.error) console.log('  ⚠️', out.error);

  const noWait = process.argv.includes('--no-wait');
  if (noWait) {
    console.log('--no-wait: 立即关闭浏览器');
  } else {
    console.log('\n浏览器将保持打开 15 秒，或加 --no-wait 立即关闭。');
    await page.waitForTimeout(15000);
  }
  await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
