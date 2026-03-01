#!/usr/bin/env node
/**
 * 测试「上传图文 → 文字配图」发布流程：打开发布页 → 上传图文 tab → 文字配图 → 填标题+正文 → 生成图片。
 * 测试阶段默认不点发布，浏览器保持打开，直到在终端按回车再关闭。
 * 用法:
 *   node skills/xiaohongshu-publish/scripts/xhs_publish_longform_test.mjs [--no-wait] [--publish]
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';
import { addTopicTag } from './lib/xhs_add_topic_tag.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..');
const STORAGE_STATE_FILE = path.join(ROOT, 'temp_assets', 'xhs_storage_state.json');
const EXPLORE_JSON = path.join(ROOT, 'temp_assets', 'xhs_publish_forms_explore.json');
const PUBLISH_URL = 'https://creator.xiaohongshu.com/publish/publish';
const TEST_LOG_FILE = path.join(ROOT, 'temp_assets', 'xhs_longform_test_log.txt');

/** 写入测试日志（追加）并同步输出到控制台 */
function logStep(message, logLines = []) {
  const line = `[${new Date().toISOString()}] ${message}`;
  console.log(message);
  try {
    fs.appendFileSync(TEST_LOG_FILE, line + '\n', 'utf8');
    for (const l of logLines) fs.appendFileSync(TEST_LOG_FILE, '  ' + l + '\n', 'utf8');
  } catch (_) {}
}

/** 若存在探索结果则读取 longFormDetail，用于优先尝试与页面一致的选择器 */
function loadLongFormExplore() {
  try {
    if (!fs.existsSync(EXPLORE_JSON)) return null;
    const data = JSON.parse(fs.readFileSync(EXPLORE_JSON, 'utf8'));
    return data.longFormDetail || null;
  } catch {
    return null;
  }
}

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v || 'true'];
  })
);
const DO_PUBLISH = args.publish === 'true';
const NO_WAIT = args['no-wait'] === 'true';
const EXPLORE_TOPIC_POPUP = args['explore-topic-popup'] === 'true';

const TEST_TITLE = 'OpenClaw 机器人向大家打招呼';
const TEST_CONTENT = `大家好～这个小红书账号之后会由 OpenClaw 进行全自动运营，特此跟大家打个招呼！
`;

async function main() {
  fs.mkdirSync(path.join(ROOT, 'temp_assets'), { recursive: true });
  try {
    fs.writeFileSync(TEST_LOG_FILE, `\n--- 上传图文-文字配图 测试 ${new Date().toISOString()} ---\n`, 'utf8');
  } catch (_) {}

  console.log('════════════════════════════════════════════════════════════');
  console.log('  测试：上传图文 → 文字配图');
  console.log('  模式:', DO_PUBLISH ? '填表 + 发布' : '仅填表，不发布');
  console.log('════════════════════════════════════════════════════════════\n');
  logStep(`模式: ${DO_PUBLISH ? '填表+发布' : '仅填表不发布'}`);

  const useStorage = fs.existsSync(STORAGE_STATE_FILE);
  let context;
  let browser = null;

  if (useStorage) {
    logStep('使用已保存登录态');
    browser = await chromium.launch({
      channel: 'chrome',
      headless: false,
      args: ['--disable-blink-features=AutomationControlled'],
    });
    context = await browser.newContext({
      storageState: STORAGE_STATE_FILE,
      viewport: { width: 1400, height: 1100 },
    });
  } else {
    logStep('使用持久化 profile（未找到 xhs_storage_state.json）');
    context = await chromium.launchPersistentContext(path.join(ROOT, '.playwright-xhs-profile'), {
      channel: 'chrome',
      headless: false,
      viewport: { width: 1400, height: 1100 },
      args: ['--disable-blink-features=AutomationControlled'],
    });
  }

  const page = context.pages()[0] || await context.newPage();

  logStep('打开发布页…');
  await page.goto(PUBLISH_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(4000);

  const url = page.url();
  logStep('当前 URL: ' + url);
  if (url.includes('login') || url.includes('passport')) {
    logStep('失败: 未登录，请先运行 node skills/xiaohongshu-login/scripts/xhs_login.mjs');
    await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    process.exit(1);
  }

  logStep('切换到「上传图文」…');
  try {
    const uploadTab = page.locator(
      'span:text-is("上传图文"), div:text-is("上传图文"), a:text-is("上传图文"), [class*="tab"]:has-text("上传图文")'
    ).first();
    await uploadTab.click({ timeout: 8000 });
    await page.waitForTimeout(4000);
    logStep('已点击上传图文', ['ok']);
    logStep('切换到「文字配图」…');
    const textTab = page.locator('span:text-is("文字配图"), div:text-is("文字配图"), button:has-text("文字配图"), [role="button"]:has-text("文字配图")').first();
    await textTab.click({ timeout: 5000 });
    await page.waitForTimeout(4000);
    logStep('已点击文字配图', ['ok']);
  } catch (e) {
    logStep('失败: 未找到上传图文或文字配图', [e.message]);
    const screenshotPath = path.join(ROOT, 'temp_assets', 'xhs_longform_test_no_tab.png');
    await page.screenshot({ path: screenshotPath, fullPage: true });
    console.log('  截图:', screenshotPath);
    await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    process.exit(1);
  }

  const longFormDetail = loadLongFormExplore();
  if (longFormDetail && !longFormDetail.error) {
    logStep('已加载探索结果 longFormDetail');
  }

  // 文字配图页可能无标题框，标题在「下一步」后发布页再填；此处能填则填
  logStep('填写标题（编辑页，可选）…');
  let titleSelectors = [
    'input[placeholder*="标题"]',
    'input[placeholder*="填写标题"]',
    'input[placeholder*="添加标题"]',
    '[contenteditable="true"][data-placeholder*="标题"]',
    '.c-input_inner input',
    'input[type="text"][maxlength]',
  ];
  if (longFormDetail?.inputsAfterClick?.length) {
    const titlePlaceholders = longFormDetail.inputsAfterClick
      .map((i) => i.placeholder)
      .filter((p) => p && (p.includes('标题') || p.length > 2));
    const fromExplore = titlePlaceholders.map((p) => `input[placeholder*="${(p || '').slice(0, 25)}"]`);
    titleSelectors = [...fromExplore, ...titleSelectors];
  }
  let titleFilled = false;
  for (const sel of titleSelectors) {
    try {
      const el = page.locator(sel).first();
      await el.waitFor({ state: 'visible', timeout: 1500 });
      await el.click();
      await el.fill('');
      await el.fill(TEST_TITLE.substring(0, 30));
      titleFilled = true;
      logStep('标题已填', [sel]);
      break;
    } catch (_) {}
  }
  if (!titleFilled) {
    try {
      const firstText = page.locator('input[type="text"]').first();
      await firstText.waitFor({ state: 'visible', timeout: 1000 });
      await firstText.fill(TEST_TITLE.substring(0, 30));
      titleFilled = true;
      logStep('标题已填（兜底）', ['input[type="text"]']);
    } catch (_) {
      logStep('编辑页无标题框，将仅在发布页填标题', []);
    }
  }

  await page.waitForTimeout(600);

  logStep('填写正文…');
  await page.waitForTimeout(1000);
  let bodySelectors = [
    '[contenteditable="true"]',
    '.ql-editor',
    '[class*="ProseMirror"]',
    '[class*="editor"] [contenteditable]',
    'textarea[placeholder*="正文"]',
    'textarea[placeholder*="输入"]',
    'textarea[placeholder*="开始"]',
    'textarea[placeholder*="写"]',
    '[class*="Editor"]',
    'textarea',
  ];
  if (longFormDetail?.editorsOrContentEditable?.length) {
    const fromExplore = [];
    for (const e of longFormDetail.editorsOrContentEditable) {
      const cn = (e.className || '').trim();
      if (cn.includes('ProseMirror') && cn.includes('tiptap')) {
        fromExplore.push('.tiptap.ProseMirror');
      } else if (cn.includes('editor-content')) {
        fromExplore.push('.editor-content.content-mode');
      } else if (cn.includes('text-editor-container')) {
        fromExplore.push('.text-editor-container');
      }
      const first = cn.split(/\s+/)[0];
      if (first && !fromExplore.includes('.' + first)) fromExplore.push('.' + first);
    }
    bodySelectors = [...new Set(fromExplore), '[contenteditable="true"]', '[role="textbox"]', ...bodySelectors];
  }
  if (longFormDetail?.placeholdersAfterClick?.length) {
    const bodyPh = longFormDetail.placeholdersAfterClick.filter(
      (p) => p && (p.includes('正文') || p.includes('输入') || p.includes('写') || p.includes('内容'))
    );
    bodySelectors = [
      ...bodyPh.map((p) => `textarea[placeholder*="${p.slice(0, 15)}"]`),
      ...bodySelectors,
    ];
  }
  let bodyFilled = false;
  for (const sel of bodySelectors) {
    try {
      const el = page.locator(sel).first();
      await el.waitFor({ state: 'visible', timeout: 4000 });
      await el.click();
      await page.waitForTimeout(300);
      const isEditable = await el.evaluate((node) => node.getAttribute('contenteditable') === 'true');
      if (isEditable) {
        await el.evaluate((node) => {
          node.focus();
          const sel = window.getSelection();
          sel.removeAllRanges();
          const range = document.createRange();
          range.selectNodeContents(node);
          sel.addRange(range);
        });
        await page.keyboard.press('Backspace');
        await page.keyboard.type(TEST_CONTENT, { delay: 10 });
      } else {
        await el.fill('');
        await el.fill(TEST_CONTENT);
      }
      bodyFilled = true;
      logStep('正文已填', [sel]);
      break;
    } catch (_) {}
  }
  if (!bodyFilled) {
    try {
      const editable = page.locator('[contenteditable="true"]').first();
      await editable.waitFor({ state: 'visible', timeout: 3000 });
      await editable.click();
      await page.keyboard.type(TEST_CONTENT.substring(0, 300), { delay: 15 });
      bodyFilled = true;
      logStep('正文已填（兜底 contenteditable）', ['[contenteditable="true"]']);
    } catch (_) {}
  }
  if (!bodyFilled) {
    logStep('正文未填成', ['请根据截图调整选择器']);
  }

  await page.waitForTimeout(2000);

  // 下一步：生成图（点击底部紫色「生成图片」按钮，等待进入生成图后界面）
  logStep('下一步：生成图片…');
  const imageStepTexts = longFormDetail?.imageRelatedButtonTexts?.length
    ? longFormDetail.imageRelatedButtonTexts
    : ['生成图片', '生成图', '生成配图', 'AI生成图', '添加封面', '上传封面', '插入图片', '配图', '添加图片'];
  let imageStepDone = false;
  try {
    const mainBtn = page.locator('span.edit-text-button-text:has-text("生成图片")').first();
    await mainBtn.waitFor({ state: 'visible', timeout: 6000 });
    await mainBtn.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await mainBtn.click({ force: true, timeout: 3000 });
    logStep('已点击「生成图片」', ['span.edit-text-button-text，等待生成图后界面…']);
    await page.waitForTimeout(6000);
    imageStepDone = true;
  } catch (e1) {
    try {
      const parentBtn = page.locator('[class*="edit-text-button"]').filter({ hasText: '生成图片' }).first();
      await parentBtn.waitFor({ state: 'visible', timeout: 3000 });
      await parentBtn.scrollIntoViewIfNeeded();
      await parentBtn.click({ force: true, timeout: 3000 });
      logStep('已点击「生成图片」(父元素)', ['等待生成图后界面…']);
      await page.waitForTimeout(6000);
      imageStepDone = true;
    } catch (e2) {
      for (const text of imageStepTexts) {
      try {
        const btn = page.locator(`button:has-text("${text}"), [role="button"]:has-text("${text}"), a:has-text("${text}"), span:has-text("${text}"), div:has-text("${text}")`).first();
        await btn.waitFor({ state: 'visible', timeout: 3000 });
        await btn.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        await btn.click({ force: true, timeout: 3000 });
        logStep('已点击「' + text + '」', ['等待生成图后界面加载…']);
        await page.waitForTimeout(6000);
        imageStepDone = true;
        break;
      } catch (_) {}
    }
    }
  }
  if (!imageStepDone) {
    logStep('未找到生成图片入口', [imageStepTexts.join(', ')]);
  } else {
    await page.waitForTimeout(2000);
    const fileInputs = await page.locator('input[type="file"]').all();
    let imageFileInput = null;
    for (const inp of fileInputs) {
      const accept = (await inp.getAttribute('accept')) || '';
      if (accept.includes('image') || accept.includes('.jpg') || accept.includes('.png') || accept.includes('.webp') || !accept.includes('.mp4')) {
        imageFileInput = inp;
        break;
      }
    }
    if (fileInputs.length > 0) {
      logStep('发现文件上传 input', [`共 ${fileInputs.length} 个`]);
      const testImagePath = path.join(ROOT, 'temp_assets', 'xhs_longform_cover_placeholder.png');
      if (fs.existsSync(testImagePath) && imageFileInput) {
        try {
          await imageFileInput.setInputFiles(testImagePath);
          logStep('已设置测试封面图', [testImagePath]);
        } catch (e) {
          logStep('设置封面图失败', [e.message]);
        }
      } else if (!fs.existsSync(testImagePath)) {
        logStep('未找到占位封面图，跳过上传', ['可放置 temp_assets/xhs_longform_cover_placeholder.png 用于测试']);
      }
    } else {
      logStep('生成图后未发现 file input', ['可能是 AI 生成流程，需人工操作或后续对接']);
    }
    const afterImagePath = path.join(ROOT, 'temp_assets', 'xhs_longform_test_after_image.png');
    await page.screenshot({ path: afterImagePath, fullPage: true });
    logStep('生成图片步骤后截图', [afterImagePath]);

    const nextBtn = page.getByRole('button', { name: '下一步' });
    try {
      await nextBtn.waitFor({ state: 'visible', timeout: 5000 });
      await nextBtn.click({ timeout: 3000 });
      await page.waitForTimeout(4000);
      logStep('已点击「下一步」', []);
      const publishTitleSelectors = [
        'input[placeholder*="填写标题会有更多赞哦"]',
        'input[placeholder*="填写标题"]',
        'input[placeholder*="标题"]',
      ];
      for (const sel of publishTitleSelectors) {
        try {
          const titleEl = page.locator(sel).first();
          await titleEl.waitFor({ state: 'visible', timeout: 2000 });
          await titleEl.fill(TEST_TITLE.substring(0, 30));
          logStep('已填发布页标题', [sel]);
          break;
        } catch (_) {}
      }
    } catch (_) {
      logStep('未找到或未点击「下一步」', []);
    }
  }

  await page.waitForTimeout(2000);

  // 尝试添加话题 #openclaw（直接输入 #openclaw 常不被识别，故试：话题 UI 插入 / # 与 openclaw 分两段输入）
  const TOPIC_TAG = 'openclaw';
  logStep('尝试添加话题 #' + TOPIC_TAG + '…');
  let topicDone = false;

  if (EXPLORE_TOPIC_POPUP) {
    logStep('--explore-topic-popup: 仅 dump 点击「话题」后的弹层 DOM，不点输入框');
    try {
      const topicBtn = page.getByRole('button', { name: '话题' });
      await topicBtn.scrollIntoViewIfNeeded({ timeout: 3000 });
      await page.waitForTimeout(400);
      await topicBtn.click({ timeout: 5000 });
      await page.waitForTimeout(2000);
    } catch (e) {
      logStep('点击话题失败', [e.message]);
    }
    const popupDom = await page.evaluate(() => {
      const serialize = (el, depth) => {
        if (!el || depth > 12) return null;
        const tag = el.tagName && el.tagName.toLowerCase();
        const id = el.id || '';
        const cls = (el.className && typeof el.className === 'string') ? el.className.slice(0, 100) : '';
        const text = (el.textContent || '').trim().slice(0, 80);
        const placeholder = (el.getAttribute && el.getAttribute('placeholder')) || '';
        const attrs = {};
        if (el.dataset) for (const k of Object.keys(el.dataset)) attrs['data-' + k] = String(el.dataset[k]).slice(0, 60);
        const node = { tag, id, className: cls, text: text || undefined, placeholder: placeholder || undefined, attrs: Object.keys(attrs).length ? attrs : undefined };
        const children = [];
        for (const c of el.children || []) {
          const child = serialize(c, depth + 1);
          if (child) children.push(child);
        }
        if (children.length) node.children = children;
        return node;
      };
      const tippy = document.getElementById('tippy-1');
      const container = document.getElementById('creator-editor-topic-container');
      const inputs = Array.from(document.querySelectorAll('input')).map((el) => ({
        placeholder: (el.getAttribute('placeholder') || '').slice(0, 60),
        type: el.type,
        className: (el.className || '').slice(0, 80),
        id: el.id,
        parentId: el.parentElement && el.parentElement.id,
        parentClass: el.parentElement && (el.parentElement.className || '').slice(0, 80),
      }));
      return {
        tippy1: tippy ? serialize(tippy, 0) : null,
        creatorEditorTopicContainer: container ? serialize(container, 0) : null,
        inputsOnPage: inputs,
      };
    });
    const outPath = path.join(ROOT, 'temp_assets', 'xhs_topic_popup_dom.json');
    fs.writeFileSync(outPath, JSON.stringify({ capturedAt: new Date().toISOString(), ...popupDom }, null, 2), 'utf8');
    await page.screenshot({ path: path.join(ROOT, 'temp_assets', 'xhs_topic_popup_explore.png') });
    console.log('已写入:', outPath);
    logStep('探索完成', [outPath]);
    await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    process.exit(0);
  }

  topicDone = await addTopicTag(page, TOPIC_TAG, {
    waitAfterClick: 600,
    log: (msg) => logStep(msg, []),
  });
  if (topicDone) {
    logStep('已通过通用话题流程添加 #' + TOPIC_TAG, [TOPIC_TAG]);
  } else {
    logStep('话题未选中 #' + TOPIC_TAG, ['可手动添加 #' + TOPIC_TAG]);
  }

  await page.waitForTimeout(2000);

  logStep('滚动页面使发布按钮可见…');
  let scrollOk = false;
  try {
    const publishBtn = page.locator('button:has-text("发布"), button:has-text("发布笔记"), [role="button"]:has-text("发布"), a:has-text("发布")').first();
    await publishBtn.scrollIntoViewIfNeeded({ timeout: 3000 });
    await page.waitForTimeout(500);
    scrollOk = true;
    logStep('已滚动到发布按钮', ['ok']);
  } catch (_) {
    try {
      await page.evaluate(() => {
        const scrollContainers = document.querySelectorAll('[class*="scroll"], [class*="content"], main, [class*="publish"]');
        for (const el of scrollContainers) {
          if (el.scrollHeight > el.clientHeight) {
            el.scrollTop = el.scrollHeight;
          }
        }
        window.scrollTo(0, document.body.scrollHeight);
        document.documentElement.scrollTop = document.documentElement.scrollHeight;
      });
      await page.waitForTimeout(300);
      await page.mouse.wheel(0, 800);
      await page.waitForTimeout(300);
      scrollOk = true;
      logStep('已用 fallback 滚到底部', ['未找到发布按钮选择器']);
    } catch (_) {
      logStep('滚动未执行或失败', []);
    }
  }

  const screenshotPath = path.join(ROOT, 'temp_assets', 'xhs_longform_test_filled.png');
  await page.screenshot({ path: screenshotPath, fullPage: true });
  logStep('截图已保存', [screenshotPath]);
  console.log('\n截图已保存:', screenshotPath);

  if (DO_PUBLISH) {
    logStep('查找并点击发布按钮…');
    try {
      const publishBtn = page.locator('button:has-text("发布"), button:has-text("发布笔记"), [role="button"]:has-text("发布")').first();
      await publishBtn.click({ timeout: 5000 });
      await page.waitForTimeout(5000);
      logStep('已点击发布', [page.url()]);
    } catch (e) {
      logStep('发布按钮未找到或点击失败', [e.message]);
    }
  } else {
    logStep('测试阶段：未点击发布', ['请于浏览器内核对后手动发布']);
  }

  logStep('结果汇总', [
    `正文(编辑页): ${bodyFilled ? '已填' : '未填'}`,
    `生成图片: ${imageStepDone ? '已点击' : '未找到'}`,
    `下一步: 已点击(在生成图后)`,
    `发布页标题: 已尝试填写`,
    `话题 #${TOPIC_TAG}: ${topicDone ? '已尝试插入' : '未插入'}`,
    `滚动到发布区: ${scrollOk ? '是' : 'fallback/否'}`,
    `日志: ${TEST_LOG_FILE}`,
  ]);
  console.log('\n测试日志已写入:', TEST_LOG_FILE);

  if (NO_WAIT) {
    console.log('\n--no-wait: 即将关闭浏览器。');
  } else {
    console.log('\n浏览器保持打开。核对或手动发布后，关闭浏览器窗口，回到终端按回车退出。');
    await new Promise((resolve) => {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      rl.question('按回车关闭并退出…', () => {
        rl.close();
        resolve();
      });
    });
  }

  await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
  logStep('完成');
  console.log('完成。');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
