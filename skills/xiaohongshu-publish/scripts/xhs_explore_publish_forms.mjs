#!/usr/bin/env node
/**
 * 探索创作者平台发布页：有哪几种发布形式、每种如何操作。
 * 仅收集 DOM/文案与结构，不点击「发布」等最终提交按钮。
 * 用法: node skills/xiaohongshu-publish/scripts/xhs_explore_publish_forms.mjs [--no-wait]
 * 输出: temp_assets/xhs_publish_forms_explore.json + 截图
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..');
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state.json');
const OUT_JSON = path.join(ROOT, 'temp_assets', 'xhs_publish_forms_explore.json');
const PUBLISH_URL = 'https://creator.xiaohongshu.com/publish/publish';

async function main() {
  console.log('════════════════════════════════════════════════════════════');
  console.log('  探索创作者平台发布形式（不真实发布）');
  console.log('════════════════════════════════════════════════════════════\n');

  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });

  const useStorage = fs.existsSync(STORAGE_STATE_FILE);
  let context;
  let browser = null;

  if (useStorage) {
    console.log('使用已保存登录态…');
    browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--disable-blink-features=AutomationControlled'] });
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
    console.log('未登录，请先运行 node skills/xiaohongshu-login/scripts/xhs_login.mjs');
    await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    process.exit(1);
  }

  const out = {
    url,
    exploredAt: new Date().toISOString(),
    publishTypes: [],
    tabsOrNav: [],
    inputsByType: [],
    buttonsVisible: [],
    placeholders: [],
    firstTabDetail: null,
    longFormDetail: null,
    screenshot: null,
    screenshotLongForm: null,
  };

  // 1) 查找类似「上传图文」「上传视频」的 tab/导航
  const tabTexts = await page.evaluate(() => {
    const nodes = document.querySelectorAll('[class*="tab"], [class*="Tab"], [class*="menu"] a, [role="tab"], nav a, [class*="publish"] [class*="item"]');
    const texts = [];
    nodes.forEach((n) => {
      const t = (n.textContent || '').trim();
      if (t.length > 0 && t.length < 30) texts.push(t);
    });
    return [...new Set(texts)];
  });
  out.tabsOrNav = tabTexts;

  // 2) 查找所有可能表示「发布类型」的文案（上传图文、上传视频、图文笔记、视频笔记等）
  const allText = await page.evaluate(() => {
    const walk = (el, acc) => {
      if (!el || acc.length > 200) return acc;
      if (el.nodeType === Node.ELEMENT_NODE) {
        const t = (el.textContent || '').trim();
        if (/上传|图文|视频|笔记|发布|图文笔记|视频笔记|直播/.test(t) && t.length < 50) acc.push(t);
        for (const c of el.children) walk(c, acc);
      }
      return acc;
    };
    return [...new Set(walk(document.body, []))];
  });
  out.publishTypes = allText.filter((t) => /^(上传|发|发布|图文|视频|直播|笔记)/.test(t) || t === '上传图文' || t === '上传视频');

  // 3) 当前页所有 input
  const inputs = await page.evaluate(() => {
    const inps = document.querySelectorAll('input, textarea');
    return Array.from(inps).map((el) => ({
      tag: el.tagName.toLowerCase(),
      type: el.type || 'text',
      placeholder: (el.getAttribute('placeholder') || '').slice(0, 80),
      name: el.getAttribute('name') || '',
      accept: (el.getAttribute('accept') || '').slice(0, 120),
      multiple: el.hasAttribute('multiple'),
    }));
  });
  out.inputsByType = inputs;

  // 4) 所有 placeholder 汇总
  out.placeholders = [...new Set(inputs.map((i) => i.placeholder).filter(Boolean))];

  // 5) 可见按钮文案（排除发布/提交类，仅收集「切换」「上传」等）
  const buttons = await page.evaluate(() => {
    const btns = document.querySelectorAll('button, [role="button"], a[class*="button"]');
    return Array.from(btns).map((el) => (el.textContent || '').trim()).filter((t) => t.length > 0 && t.length < 30);
  });
  out.buttonsVisible = [...new Set(buttons)];

  // 6) 第一个发布类型（上传图文）的详细：点击「上传图文」后再采集一次
  try {
    const imgTab = page.locator('span:text-is("上传图文"), div:text-is("上传图文"), a:text-is("上传图文"), [class*="tab"]:has-text("上传图文")').first();
    await imgTab.click({ timeout: 5000 });
    await page.waitForTimeout(3000);
    const inputsAfter = await page.evaluate(() => {
      const inps = document.querySelectorAll('input, textarea');
      return Array.from(inps).map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: el.type || 'text',
        placeholder: (el.getAttribute('placeholder') || '').slice(0, 80),
        accept: (el.getAttribute('accept') || '').slice(0, 100),
        multiple: el.hasAttribute('multiple'),
      }));
    });
    const placeholdersAfter = await page.evaluate(() => {
      const inps = document.querySelectorAll('input[placeholder], textarea[placeholder]');
      return Array.from(inps).map((el) => (el.getAttribute('placeholder') || '').slice(0, 80));
    });
    out.firstTabDetail = { name: '上传图文', inputsAfterClick: inputsAfter, placeholdersAfterClick: placeholdersAfter };
  } catch (e) {
    out.firstTabDetail = { name: '上传图文', error: e.message };
  }

  // 6b) 写长文：点击「写长文」tab，再尝试「文字配图」后采集（标题/正文多在此模式）
  try {
    const longFormTab = page.locator('span:text-is("写长文"), div:text-is("写长文"), a:text-is("写长文"), [class*="tab"]:has-text("写长文")').first();
    await longFormTab.click({ timeout: 5000 });
    await page.waitForTimeout(3000);
    try {
      const textTab = page.locator('span:text-is("文字配图"), div:text-is("文字配图"), button:has-text("文字配图"), [role="button"]:has-text("文字配图")').first();
      await textTab.click({ timeout: 3000 });
      await page.waitForTimeout(4000);
    } catch (_) {}
    const inputsLongForm = await page.evaluate(() => {
      const inps = document.querySelectorAll('input, textarea');
      return Array.from(inps).map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: el.type || 'text',
        placeholder: (el.getAttribute('placeholder') || '').slice(0, 80),
        name: (el.getAttribute('name') || '').slice(0, 60),
        accept: (el.getAttribute('accept') || '').slice(0, 100),
        multiple: el.hasAttribute('multiple'),
      }));
    });
    const placeholdersLongForm = await page.evaluate(() => {
      const inps = document.querySelectorAll('input[placeholder], textarea[placeholder]');
      return Array.from(inps).map((el) => (el.getAttribute('placeholder') || '').slice(0, 80));
    });
    const buttonsLongForm = await page.evaluate(() => {
      const btns = document.querySelectorAll('button, [role="button"], a[class*="button"]');
      return [...new Set(Array.from(btns).map((el) => (el.textContent || '').trim()).filter((t) => t.length > 0 && t.length < 40))];
    });
    const imageRelatedButtons = await page.evaluate(() => {
      const nodes = document.querySelectorAll('button, [role="button"], a, span[class*="btn"], div[class*="button"]');
      const texts = [];
      nodes.forEach((el) => {
        const t = (el.textContent || '').trim();
        if (/生成图|配图|封面|上传图|插入图|添加图|AI.*图/.test(t) && t.length < 30) texts.push(t);
      });
      return [...new Set(texts)];
    });
    const editorsLongForm = await page.evaluate(() => {
      const nodes = document.querySelectorAll('[contenteditable="true"], [class*="editor"], [class*="Editor"], [class*="richtext"], [class*="ProseMirror"]');
      return Array.from(nodes).map((el) => ({
        tag: el.tagName.toLowerCase(),
        className: (el.className || '').slice(0, 100),
        placeholder: (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').slice(0, 80),
        role: el.getAttribute('role') || '',
      }));
    });
    out.longFormDetail = {
      name: '写长文',
      inputsAfterClick: inputsLongForm,
      placeholdersAfterClick: placeholdersLongForm,
      buttonsVisible: buttonsLongForm,
      imageRelatedButtonTexts: imageRelatedButtons,
      editorsOrContentEditable: editorsLongForm,
    };
  } catch (e) {
    out.longFormDetail = { name: '写长文', error: e.message };
  }

  // 7) 截图（便于人工核对）：先切回上传图文截一张，再切到写长文截一张
  const screenshotPath = path.join(ROOT, 'temp_assets', 'xhs_publish_explore_screenshot.png');
  const screenshotLongFormPath = path.join(ROOT, 'temp_assets', 'xhs_publish_explore_longform_screenshot.png');
  try {
    const imgTab = page.locator('span:text-is("上传图文"), div:text-is("上传图文"), a:text-is("上传图文"), [class*="tab"]:has-text("上传图文")').first();
    await imgTab.click({ timeout: 3000 });
    await page.waitForTimeout(2000);
  } catch (_) {}
  await page.screenshot({ path: screenshotPath, fullPage: true });
  out.screenshot = screenshotPath;
  try {
    const longFormTab = page.locator('span:text-is("写长文"), div:text-is("写长文"), a:text-is("写长文"), [class*="tab"]:has-text("写长文")').first();
    await longFormTab.click({ timeout: 3000 });
    await page.waitForTimeout(2000);
  } catch (_) {}
  await page.screenshot({ path: screenshotLongFormPath, fullPage: true });
  out.screenshotLongForm = screenshotLongFormPath;

  fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2), 'utf8');
  console.log('\n已写入:', OUT_JSON);
  console.log('截图(上传图文):', screenshotPath);
  console.log('截图(写长文):', screenshotLongFormPath);
  const noWait = process.argv.includes('--no-wait');
  if (noWait) {
    console.log('--no-wait: 立即关闭浏览器');
  } else {
    console.log('\n浏览器将保持打开 30 秒供你查看发布形式，或加 --no-wait 立即关闭。');
    await page.waitForTimeout(30000);
  }
  await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
