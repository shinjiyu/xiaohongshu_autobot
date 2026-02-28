#!/usr/bin/env node
/**
 * 从「通知」进入，抓取通知页内容及评论相关条目；可选点击第一条评论通知进笔记并读评论
 * 输出：temp_assets/xhs_notification_page.json
 * 用法: node scripts/xhs_explore_notification.mjs [--open-first-comment] [--account=id]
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
const OPEN_FIRST_COMMENT = args['open-first-comment'] === 'true' || args['open-first-comment'] === '';
const PROFILE_DIR = path.join(ROOT, '.playwright-xhs-profile' + (ACCOUNT ? `-${ACCOUNT}` : ''));
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state' + (ACCOUNT ? `_${ACCOUNT}` : '') + '.json');
const OUT_FILE = path.join(ROOT, 'temp_assets', 'xhs_notification_page.json');

async function main() {
  console.log('════════════════════════════════════════════════════════════');
  console.log('  XHS 探索：打开页面 → 点「通知」→ 抓取内容（评论/赞/@ 等）');
  console.log('════════════════════════════════════════════════════════════\n');

  const capture = { url: null, title: null, links: [], notificationLikeLinks: [], mainTextSample: null, rawItems: [] };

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

  console.log('2) 点击「通知」…');
  const notifSelectors = [
    page.getByRole('link', { name: '通知' }),
    page.getByRole('link', { name: /通知/ }),
    page.locator('a:has-text("通知")').first(),
    page.locator('nav a[href*="notification"]').first(),
    page.locator('a[href="/notification"]').first(),
  ];
  let clicked = false;
  for (const sel of notifSelectors) {
    try {
      await sel.click({ timeout: 5000 });
      clicked = true;
      console.log('   已点击「通知」');
      break;
    } catch (_) {}
  }
  if (!clicked) {
    console.log('   未找到「通知」链接，尝试直接打开 /notification …');
    await page.goto('https://www.xiaohongshu.com/notification', { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
  }
  await page.waitForTimeout(4000);

  capture.url = page.url();
  capture.title = await page.title().catch(() => '');

  console.log('3) 抓取通知页内容…');
  const scraped = await page.evaluate(() => {
    const links = [];
    document.querySelectorAll('a[href]').forEach((a) => {
      const href = (a.getAttribute('href') || '').trim();
      const text = (a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120);
      if (href) links.push({ href, text });
    });
    const mainText = (document.body?.innerText || '').replace(/\s+/g, '\n').trim().slice(0, 5000);
    const noteOrCommentLinks = links.filter((l) => l.href.includes('/explore/') || l.href.includes('/notification') || l.href.includes('note_id') || l.href.includes('comment'));
    const listItems = [];
    document.querySelectorAll('[class*="notification"] [class*="item"], [class*="Notification"] [class*="item"], [class*="list"] > *, section [class*="item"]').forEach((el, i) => {
      const t = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 300);
      const a = el.querySelector('a[href*="/explore/"]') || el.querySelector('a[href*="note"]');
      const noteHref = a ? (a.getAttribute('href') || '') : '';
      if (t.length > 5) listItems.push({ text: t.slice(0, 200), noteLink: noteHref.slice(0, 200) });
    });
    return { links, mainTextSample: mainText.slice(0, 3000), noteOrCommentLinks, listItems };
  });

  capture.links = scraped.links.slice(0, 80);
  capture.mainTextSample = scraped.mainTextSample;
  capture.notificationLikeLinks = scraped.noteOrCommentLinks;
  capture.rawItems = scraped.listItems.slice(0, 30);

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(capture, null, 2), 'utf8');

  console.log('\n已写入:', OUT_FILE);
  console.log('当前 URL:', capture.url);
  console.log('与笔记/评论相关链接数:', capture.notificationLikeLinks.length);
  if (capture.notificationLikeLinks.length) {
    capture.notificationLikeLinks.slice(0, 10).forEach((l, i) => console.log(' ', i + 1, l.href.slice(0, 70), '|', (l.text || '').slice(0, 40)));
  }
  if (capture.rawItems.length) {
    console.log('通知列表项样本数:', capture.rawItems.length);
    capture.rawItems.slice(0, 5).forEach((it, i) => console.log(' ', i + 1, (it.text || '').slice(0, 80), it.noteLink ? '→ ' + it.noteLink.slice(0, 50) : ''));
  }

  let noteIdFromNotif = null;
  const firstExplore = capture.notificationLikeLinks.find((l) => l.href && l.href.includes('/explore/'));
  if (firstExplore && firstExplore.href) {
    const m = firstExplore.href.match(/\/explore\/([a-f0-9]+)/i);
    noteIdFromNotif = m ? m[1] : null;
  }
  if (OPEN_FIRST_COMMENT && noteIdFromNotif) {
    console.log('\n4) 打开第一条与笔记相关的通知链接，进入笔记详情并尝试读评论…');
    let commentPayload = null;
    page.on('response', async (res) => {
      if (!/edith\.xiaohongshu\.com\/api\/sns\/web\/v2\/comment\/page/i.test(res.url())) return;
      try {
        const body = await res.text().catch(() => '');
        const json = JSON.parse(body);
        if (json && json.data && Array.isArray(json.data.comments)) commentPayload = json.data;
      } catch (_) {}
    });
    const noteUrl = firstExplore.href.startsWith('http') ? firstExplore.href : 'https://www.xiaohongshu.com' + firstExplore.href.split('?')[0];
    await page.goto(noteUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(4000);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(3000);
    const comments = commentPayload?.comments || [];
    if (comments.length > 0) {
      console.log('\n--- 该笔记评论（来自通知进入，前 30 条）---\n');
      comments.slice(0, 30).forEach((c, i) => {
        const content = c.content ?? c.desc ?? c.text ?? '';
        const user = (c.user && (c.user.nickname || c.user.nick_name)) || '';
        console.log(`[${i + 1}] ${user ? `[${user}] ` : ''}${String(content).slice(0, 200)}`);
      });
      console.log('\n--- 结束 ---\n');
    } else {
      const fromDom = await page.evaluate(() => {
        const out = [];
        const seen = new Set();
        document.querySelectorAll('[class*="comment"] [class*="content"], [class*="comment"] [class*="desc"], .comments-el [class*="content"]').forEach((el) => {
          const t = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 300);
          if (t.length > 2 && !seen.has(t)) {
            seen.add(t);
            out.push(t);
          }
        });
        return out.slice(0, 30);
      });
      if (fromDom.length) {
        console.log('\n--- 评论区（DOM 抽取，前 30 条）---\n');
        fromDom.forEach((c, i) => console.log(`[${i + 1}] ${c}`));
        console.log('\n--- 结束 ---\n');
      } else {
        console.log('   该笔记暂无评论或未解析到评论。');
      }
    }
  } else if (OPEN_FIRST_COMMENT && !noteIdFromNotif) {
    console.log('\n4) 未在通知页找到可跳转的笔记链接，跳过「打开第一条评论」。');
  }

  console.log('\n浏览器 8 秒后关闭。');
  await page.waitForTimeout(8000);
  await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
