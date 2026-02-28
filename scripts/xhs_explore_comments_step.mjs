#!/usr/bin/env node
/**
 * 分步探索：打开用户端 → 点左侧「我」→ 抓取当前页内容，根据内容定下一步
 * 用法: node scripts/xhs_explore_comments_step.mjs [--account=id]
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const args = Object.fromEntries(
  process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? 'true'];
  })
);
const ACCOUNT = (args.account || '').trim() || null;
const PROFILE_DIR = path.join(ROOT, '.playwright-xhs-profile' + (ACCOUNT ? `-${ACCOUNT}` : ''));
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state' + (ACCOUNT ? `_${ACCOUNT}` : '') + '.json');
const OUT_FILE = path.join(ROOT, 'temp_assets', 'xhs_my_page.json');

async function main() {
  console.log('════════════════════════════════════════════════════════════');
  console.log('  XHS 探索：打开页面 → 点「我」→ 抓取内容');
  console.log('════════════════════════════════════════════════════════════\n');

  let context;
  let browser = null;
  if (fs.existsSync(STORAGE_STATE_FILE)) {
    browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--disable-blink-features=AutomationControlled'] });
    context = await browser.newContext({
      storageState: STORAGE_STATE_FILE,
      viewport: { width: 1280, height: 900 },
    });
  } else {
    try {
      context = await chromium.launchPersistentContext(PROFILE_DIR, {
        channel: 'chrome',
        headless: false,
        viewport: { width: 1280, height: 900 },
        args: ['--disable-blink-features=AutomationControlled'],
      });
    } catch (e) {
      if (e.message && (e.message.includes('ProcessSingleton') || e.message.includes('profile'))) {
        console.log('❌ Profile 占用。请关闭 Chrome 或删除 .playwright-xhs-profile/SingletonLock 后重试。');
      } else throw e;
      process.exit(1);
    }
  }

  const page = context.pages()[0] || await context.newPage();

  console.log('1) 打开用户端首页…');
  await page.goto('https://www.xiaohongshu.com/', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForTimeout(3000);

  console.log('2) 点击左侧「我」…');
  const meSelectors = [
    page.getByRole('link', { name: '我' }),
    page.getByText('我', { exact: true }).first(),
    page.locator('a:has-text("我")').first(),
    page.locator('nav a:has-text("我")').first(),
    page.locator('[class*="nav"] a:has-text("我")').first(),
  ];
  let clicked = false;
  for (const sel of meSelectors) {
    try {
      await sel.click({ timeout: 5000 });
      clicked = true;
      console.log('   已点击「我」');
      break;
    } catch (_) {}
  }
  if (!clicked) {
    console.log('   未找到「我」链接，尝试通过 URL 进入个人页…');
    await page.goto('https://www.xiaohongshu.com/user/profile/me', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
  }
  await page.waitForTimeout(4000);

  const url = page.url();
  console.log('   当前 URL:', url);

  console.log('3) 抓取当前页内容…');
  const content = await page.evaluate(() => {
    const links = [];
    document.querySelectorAll('a[href]').forEach((a) => {
      const href = (a.getAttribute('href') || '').trim();
      const text = (a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      if (href) links.push({ href, text });
    });
    const noteLinks = links.filter((l) => l.href.includes('/explore/'));
    const mainText = (document.body?.innerText || '').replace(/\s+/g, '\n').trim().slice(0, 6000);
    return {
      url: window.location.href,
      title: document.title,
      noteLinks: noteLinks.slice(0, 30),
      allLinksSample: links.slice(0, 50),
      mainTextSample: mainText.slice(0, 3000),
    };
  });

  content.clickedMe = clicked;
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(content, null, 2), 'utf8');

  console.log('\n已写入:', OUT_FILE);
  console.log('当前页:', content.title || url);
  console.log('笔记链接数:', content.noteLinks?.length ?? 0);
  if (content.noteLinks?.length) {
    console.log('前几条笔记链接:');
    content.noteLinks.slice(0, 5).forEach((l, i) => console.log(' ', i + 1, l.href, '|', l.text.slice(0, 40)));
  }
  console.log('\n根据上述内容可下一步：若已进入「我」且看到笔记列表，可写脚本点进某条笔记再抓评论区。');
  console.log('浏览器 5 秒后关闭。');
  await page.waitForTimeout(5000);

  await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
