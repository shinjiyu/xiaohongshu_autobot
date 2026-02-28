#!/usr/bin/env node
/**
 * 分步探索 Step2：从 xhs_my_page.json 取笔记 id → 打开笔记详情 → 抓评论相关请求 + DOM
 * 输出：temp_assets/xhs_explore_note_detail.json
 * 用法: node scripts/xhs_explore_comments_step2.mjs [--note=id] [--account=id]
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
const NOTE_ID_ARG = (args.note || '').trim() || null;
const PROFILE_DIR = path.join(ROOT, '.playwright-xhs-profile' + (ACCOUNT ? `-${ACCOUNT}` : ''));
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state' + (ACCOUNT ? `_${ACCOUNT}` : '') + '.json');
const MY_PAGE_FILE = path.join(ROOT, 'temp_assets', 'xhs_my_page.json');
const OUT_FILE = path.join(ROOT, 'temp_assets', 'xhs_explore_note_detail.json');

function getNoteId() {
  if (NOTE_ID_ARG) return NOTE_ID_ARG;
  if (!fs.existsSync(MY_PAGE_FILE)) return null;
  const data = JSON.parse(fs.readFileSync(MY_PAGE_FILE, 'utf8'));
  const first = data.noteLinks?.[0]?.href;
  if (!first) return null;
  const m = first.match(/\/explore\/([a-f0-9]+)/i);
  return m ? m[1] : null;
}

async function main() {
  const noteId = getNoteId();
  if (!noteId) {
    console.log('未指定 --note=id 且 temp_assets/xhs_my_page.json 无笔记链接。请先运行 xhs_explore_comments_step.mjs 或传入 --note=笔记id');
    process.exit(1);
  }

  console.log('════════════════════════════════════════════════════════════');
  console.log('  XHS 探索 Step2：打开笔记详情 → 抓评论请求 + DOM');
  console.log('  笔记 id:', noteId);
  console.log('════════════════════════════════════════════════════════════\n');

  const capture = {
    noteId,
    url: null,
    requests: [],
    responses: [],
    dom: null,
    commentTexts: [],
    conclusion: null,
  };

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

  // 抓所有 edith / api 请求；对含 comment/note/feed/interact 的响应存 body
  page.on('request', (req) => {
    const u = req.url();
    if (/edith\.xiaohongshu|api\.xiaohongshu/i.test(u)) capture.requests.push({ url: u, method: req.method() });
  });
  page.on('response', async (res) => {
    const u = res.url();
    if (!/edith\.xiaohongshu|api\.xiaohongshu/i.test(u)) return;
    try {
      const ct = res.headers()['content-type'] || '';
      if (ct.includes('json')) {
        const body = await res.text().catch(() => '');
        const isCommentRelated = /comment|reply|interact|note_info|note_detail|feed/i.test(u) || (body.length < 50000 && /comment|reply_list|note_comment|comments/i.test(body));
        capture.responses.push({
          url: u,
          status: res.status(),
          body: body.length > 80000 ? body.slice(0, 80000) + '...[truncated]' : body,
          commentRelated: isCommentRelated,
        });
      }
    } catch (_) {}
  });

  // 先进入「我」页再点笔记，避免直接 /explore/xxx 被 404（自己的笔记从个人页点入更稳）
  console.log('1) 打开用户端首页并进入「我」…');
  await page.goto('https://www.xiaohongshu.com/', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForTimeout(2500);
  const meSelectors = [
    page.getByRole('link', { name: '我' }),
    page.locator('a:has-text("我")').first(),
  ];
  for (const sel of meSelectors) {
    try {
      await sel.click({ timeout: 5000 });
      break;
    } catch (_) {}
  }
  await page.waitForTimeout(3000);

  console.log('2) 在「我」页取第一条笔记链接并进入详情…');
  await page.evaluate(() => window.scrollTo(0, 400));
  await page.waitForTimeout(1500);
  const { noteUrl, isProfileNote } = await page.evaluate((nid) => {
    const profileNote = document.querySelector(`a[href*="/user/profile/"][href*="/${nid}"]`);
    if (profileNote) return { noteUrl: profileNote.getAttribute('href'), isProfileNote: true };
    const explore = document.querySelector('a[href*="/explore/"]');
    if (explore) return { noteUrl: explore.getAttribute('href'), isProfileNote: false };
    return { noteUrl: null, isProfileNote: false };
  }, noteId);
  if (noteUrl) {
    const fullUrl = noteUrl.startsWith('http') ? noteUrl : 'https://www.xiaohongshu.com' + noteUrl;
    console.log('   使用链接:', isProfileNote ? '(个人页笔记链接)' : '(explore)', fullUrl.slice(0, 80) + (fullUrl.length > 80 ? '...' : ''));
    await page.goto(fullUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
  } else {
    const noteLink = page.locator('a[href*="/explore/"]').first();
    await noteLink.click({ timeout: 8000 }).catch(() => {});
  }
  await page.waitForTimeout(5000);
  capture.url = page.url();
  capture.noteId = page.url().match(/\/explore\/([a-f0-9]+)/i)?.[1] || noteId;

  if (page.url().includes('404') || page.url().includes('login') || page.url().includes('passport')) {
    console.log('   当前页非笔记详情（404/登录页）。将尝试直接打开 /explore/' + noteId + ' 再抓一次。');
    await page.goto(`https://www.xiaohongshu.com/explore/${noteId}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(4000);
    capture.url = page.url();
  }
  if (page.url().includes('404') || page.url().includes('login') || page.url().includes('passport')) {
    console.log('   仍非笔记详情。已写入部分结果到', OUT_FILE);
    capture.conclusion = { notePageOk: false, reason: 'redirect to 404 or login' };
    fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
    fs.writeFileSync(OUT_FILE, JSON.stringify(capture, null, 2), 'utf8');
    await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    process.exit(1);
  }
  console.log('   当前 URL:', capture.url);

  console.log('3) 滚动以触发评论区加载…');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(3500);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(2000);

  console.log('4) 抓取 DOM（评论相关选择器 + 候选节点）…');
  capture.dom = await page.evaluate(() => {
    const out = { selectors: {}, classNames: [], samples: [], commentLikeNodes: [] };
    const keywords = /comment|reply|message|desc|content|text|item|list|interact|note/;
    document.querySelectorAll('*').forEach((el) => {
      const c = (el.className && typeof el.className === 'string') ? el.className : '';
      if (keywords.test(c)) {
        const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 300);
        if (text.length > 2) out.samples.push({ class: c.slice(0, 100), text: text.slice(0, 200) });
      }
    });
    const sel = [
      '[class*="comment"]',
      '[class*="Comment"]',
      '[class*="reply"]',
      '[class*="Reply"]',
      '[class*="note-comment"]',
      '[class*="comment-item"]',
      '[class*="desc"]',
      '[class*="content"]',
      '[class*="interact"]',
      'section[class*="comment"]',
      '[class*="comment-list"]',
      '[class*="CommentList"]',
    ];
    sel.forEach((s) => {
      try {
        const nodes = document.querySelectorAll(s);
        const texts = [];
        nodes.forEach((n) => {
          const t = (n.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 250);
          if (t.length > 3) texts.push(t);
        });
        out.selectors[s] = { count: nodes.length, sampleTexts: [...new Set(texts)].slice(0, 15) };
      } catch (_) {}
    });
    // 收集看起来像单条评论的文本块（短、非导航）
    out.samples = out.samples.slice(0, 80);
    return out;
  });

  console.log('5) 用当前 DOM 尝试抽取评论文本…');
  capture.commentTexts = await page.evaluate(() => {
    const out = [];
    const seen = new Set();
    const sel = [
      '[class*="comment"] [class*="content"]',
      '[class*="comment"] [class*="desc"]',
      '[class*="comment"] [class*="text"]',
      '[class*="note-comment"]',
      '[class*="comment-item"]',
      '[class*="CommentItem"]',
      '[class*="reply"] [class*="content"]',
      'section[class*="comment"] p',
      '[class*="comment-list"] > *',
    ];
    for (const s of sel) {
      try {
        document.querySelectorAll(s).forEach((el) => {
          const t = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 400);
          if (t.length > 2 && t.length < 350 && !seen.has(t)) {
            seen.add(t);
            out.push(t);
          }
        });
      } catch (_) {}
    }
    return out.slice(0, 100);
  });

  const commentResponses = (capture.responses || []).filter((r) => r.commentRelated || /comment|reply|note_info/i.test(r.url));
  capture.conclusion = {
    notePageOk: true,
    commentRelatedApis: commentResponses.map((r) => r.url),
    commentRelatedResponseBodies: commentResponses.map((r) => ({ url: r.url, bodyLength: (r.body || '').length, bodyPreview: (r.body || '').slice(0, 500) })),
    domSelectorsWithContent: Object.entries(capture.dom?.selectors || {}).filter(([, v]) => v.count > 0 && (v.sampleTexts || []).length > 0).map(([k, v]) => ({ selector: k, count: v.count, sampleCount: (v.sampleTexts || []).length })),
    extractedCommentCount: capture.commentTexts.length,
    readMethodHint: capture.commentTexts.length > 0
      ? 'DOM 抽取已得到评论文本，可优先用当前选择器更新 xhs_read_comments.mjs'
      : commentResponses.length > 0
        ? '已抓到评论相关 API 响应，可解析 JSON 取 comment/reply 列表，或再细化 DOM 选择器'
        : '未抓到评论 API 且 DOM 未解析到评论，可尝试再滚动、点击「评论」tab 或等待更久',
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(capture, null, 2), 'utf8');

  console.log('\n已写入:', OUT_FILE);
  console.log('请求数:', capture.requests.length);
  console.log('响应数:', capture.responses.length);
  console.log('评论相关 API 数:', capture.conclusion.commentRelatedApis.length);
  if (capture.conclusion.commentRelatedApis.length) {
    capture.conclusion.commentRelatedApis.forEach((u) => console.log('  -', u));
  }
  console.log('DOM 选择器（有内容）:', capture.conclusion.domSelectorsWithContent.length);
  capture.conclusion.domSelectorsWithContent.forEach((s) => console.log('  -', s.selector, 'count=', s.count));
  console.log('本次抽取评论文本条数:', capture.commentTexts.length);
  console.log('\n结论:', capture.conclusion.readMethodHint);
  if (capture.commentTexts.length > 0) {
    console.log('\n--- 抽取到的评论（前 20 条）---');
    capture.commentTexts.slice(0, 20).forEach((c, i) => console.log(`[${i + 1}] ${c.slice(0, 120)}${c.length > 120 ? '...' : ''}`));
  }
  console.log('\n浏览器 5 秒后关闭。');
  await page.waitForTimeout(5000);

  await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
