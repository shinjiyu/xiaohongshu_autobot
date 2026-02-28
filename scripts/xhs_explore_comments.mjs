#!/usr/bin/env node
/**
 * Playwright 探索：小红书用户端笔记详情页的评论如何加载、DOM 结构是什么
 * 输出：temp_assets/xhs_comment_explore.json（网络请求 URL、评论相关 DOM 选择器与样本）
 * 用法: node scripts/xhs_explore_comments.mjs [--note=笔记id] [--account=id]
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
const NOTE_ID = (args.note || '').trim() || null;
const PROFILE_DIR = path.join(ROOT, '.playwright-xhs-profile' + (ACCOUNT ? `-${ACCOUNT}` : ''));
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state' + (ACCOUNT ? `_${ACCOUNT}` : '') + '.json');
const OUT_FILE = path.join(ROOT, 'temp_assets', 'xhs_comment_explore.json');

async function main() {
  const capture = { requests: [], responses: [], dom: null, url: null, noteId: null };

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

  // 捕获可能和评论/笔记相关的请求与响应（含 edith / api 域名）
  page.on('request', (req) => {
    const u = req.url();
    if (/comment|note|interact|reply|message|feed|explore|edith\.xiaohongshu|api\.xiaohongshu/i.test(u)) capture.requests.push({ url: u, method: req.method() });
  });
  page.on('response', async (res) => {
    const u = res.url();
    const isApi = /edith\.xiaohongshu|api\.xiaohongshu|comment|note|interact|reply|feed/i.test(u);
    if (!isApi) return;
    try {
      const ct = res.headers()['content-type'] || '';
      if (ct.includes('json')) {
        const body = await res.text().catch(() => '');
        if (body.length < 120000) capture.responses.push({ url: u, status: res.status(), body: body.slice(0, 12000) });
      }
    } catch (_) {}
  });

  if (NOTE_ID) {
    console.log('打开笔记详情页…', NOTE_ID);
    await page.goto(`https://www.xiaohongshu.com/explore/${NOTE_ID}`, { waitUntil: 'networkidle', timeout: 25000 });
  } else {
    console.log('打开探索页，尝试进入第一篇笔记…');
    await page.goto('https://www.xiaohongshu.com/explore', { waitUntil: 'networkidle', timeout: 25000 });
    await page.waitForTimeout(3000);
    const href = await page.locator('a[href*="/explore/"]').first().getAttribute('href').catch(() => '');
    const noteId = href ? href.split('/explore/').pop().split('?')[0].trim() : null;
    if (noteId) {
      capture.noteId = noteId;
      console.log('进入笔记:', noteId);
      await page.goto(`https://www.xiaohongshu.com/explore/${noteId}`, { waitUntil: 'networkidle', timeout: 25000 });
      await page.waitForTimeout(4000);
    }
  }
  capture.url = page.url();
  if (page.url().includes('login') || page.url().includes('passport')) {
    console.log('未登录，无法继续探索。');
    await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    process.exit(1);
  }

  // 滚动到底部触发评论区加载
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(2000);

  // 探索 DOM：收集所有可能和评论相关的节点（class、tag、文本片段）
  capture.dom = await page.evaluate(() => {
    const out = { selectors: {}, samples: [], classNames: new Set(), roles: [] };
    const walk = (root, depth = 0) => {
      if (depth > 15) return;
      const nodes = root.querySelectorAll('*');
      nodes.forEach((el) => {
        const c = (el.className && typeof el.className === 'string') ? el.className : '';
        if (/comment|reply|message|note-content|desc|content|item|list|interact/i.test(c)) {
          out.classNames.add(c.split(/\s+/).filter(Boolean).join('.'));
          const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 200);
          if (text.length > 3) out.samples.push({ class: c.slice(0, 120), text: text.slice(0, 150) });
        }
      });
    };
    walk(document.body);
    out.classNames = Array.from(out.classNames).slice(0, 80);
    out.samples = out.samples.slice(0, 50);

    const sel = [
      '[class*="comment"]',
      '[class*="Comment"]',
      '[class*="reply"]',
      '[class*="Reply"]',
      'section[class*="comment"]',
      '[class*="note-comment"]',
      '[class*="interact"]',
    ];
    sel.forEach((s) => {
      try {
        const nodes = document.querySelectorAll(s);
        const texts = [];
        nodes.forEach((n) => {
          const t = (n.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 200);
          if (t) texts.push(t);
        });
        out.selectors[s] = { count: nodes.length, sampleTexts: texts.slice(0, 10) };
      } catch (_) {}
    });
    return out;
  });

  await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});

  capture.conclusion = {
    notePageOk: !capture.url.includes('404') && !capture.url.includes('error'),
    commentSelectorsFound: Object.values(capture.dom?.selectors || {}).some((v) => v.count > 0),
    commentRelatedApis: (capture.responses || [])
      .filter((r) => /comment|reply|interact/i.test(r.url) || (r.body && /comment|reply_list|note_comment/i.test(r.body)))
      .map((r) => r.url),
    hint: capture.url.includes('404') ? '笔记页返回 404，可能需登录或该笔记不可用。请关闭其他 Chrome 后用已登录 profile 再跑: node scripts/xhs_explore_comments.mjs --note=你的笔记id' : '',
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(capture, null, 2), 'utf8');
  console.log('已写入:', OUT_FILE);
  console.log('请求数:', capture.requests.length);
  console.log('响应数:', capture.responses.length);
  console.log('结论:', JSON.stringify(capture.conclusion, null, 2));
  if (capture.dom.selectors) {
    Object.entries(capture.dom.selectors).forEach(([k, v]) => {
      console.log(' ', k, '->', v.count, '个节点');
    });
  }
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
