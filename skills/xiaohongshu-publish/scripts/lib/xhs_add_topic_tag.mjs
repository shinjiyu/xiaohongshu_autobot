/**
 * 小红书发布页「话题」输入通用能力：在话题弹窗里输入 # + 标签名并点击联想结果。
 * 适用于：上传图文、写长文、视频发布等任意带「# 话题」入口的发布流程。
 *
 * 用法:
 *   import { addTopicTag } from './lib/xhs_add_topic_tag.mjs';
 *   const ok = await addTopicTag(page, 'openclaw');
 *
 * @param {import('playwright').Page} page - Playwright 页面
 * @param {string} tagName - 话题名（不含 #），如 'openclaw'
 * @param {{ waitAfterClick?: number, log?: (msg: string) => void }} [options]
 * @returns {Promise<boolean>} 是否成功选中并点击了弹窗内该话题
 */
export async function addTopicTag(page, tagName, options = {}) {
  const { waitAfterClick = 600, log = () => {} } = options;
  const tagDisplay = '#' + tagName;

  const clickTagInTippy = async () => {
    for (let i = 0; i < 5; i++) {
      if (i > 0) await page.waitForTimeout(500);
      try {
        const item = page
          .locator('#creator-editor-topic-container .item')
          .filter({ has: page.locator(`span.name:has-text("${tagDisplay}")`) })
          .first();
        await item.click({ timeout: 2000 });
        return true;
      } catch (_) {}
      const rect = await page.evaluate((name) => {
        const container = document.getElementById('creator-editor-topic-container');
        if (!container) return null;
        const items = container.querySelectorAll('.item');
        for (const el of items) {
          const nameEl = el.querySelector('span.name');
          if (!nameEl || !(nameEl.textContent || '').trim().includes('#' + name)) continue;
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }
        return null;
      }, tagName);
      if (rect) {
        await page.mouse.click(rect.x, rect.y);
        return true;
      }
    }
    return false;
  };

  try {
    const topicBtn = page.getByRole('button', { name: '话题' });
    await topicBtn.scrollIntoViewIfNeeded({ timeout: 3000 });
    await page.waitForTimeout(300);
    await topicBtn.click({ timeout: 5000 });
    await page.waitForTimeout(waitAfterClick);
    await page.keyboard.type('#', { delay: 60 });
    await page.waitForTimeout(1200);
    await page.keyboard.type(tagName, { delay: 80 });
    await page.waitForTimeout(2000);
    const tagItem = page
      .locator('#creator-editor-topic-container .item')
      .filter({ has: page.locator(`span.name:has-text("${tagDisplay}")`) })
      .first();
    try {
      await tagItem.waitFor({ state: 'visible', timeout: 5000 });
      await tagItem.click({ timeout: 2000 });
      return true;
    } catch (_) {}
    return await clickTagInTippy();
  } catch (e) {
    if (log) log('话题流程异常: ' + (e && e.message));
    return false;
  }
}
