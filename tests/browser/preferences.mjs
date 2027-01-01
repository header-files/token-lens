import { root, screenshot } from './fixtures.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

// Synthetic records allow testing both locales without copying personal logs into screenshots.
const start = Date.now() - 90000
const usage = { input: 11470, cached: 9300, write: null, output: 780, reasoning: 210, total: 12250 }
const turn = {
  id: 'turn1',
  session: 'work',
  thread: 'work',
  projection: 'projection',
  start,
  end: start + 73500,
  ms: 73500,
  ttft: 2600,
  status: 'completed',
  trigger: 'composer',
  model: 'codex-demo',
  effort: 'medium',
  usage,
  responses: 1,
  items: 1,
  tools: [{ name: 'commandExecution', count: 1, failed: 0, timed: 1, ms: 1000 }],
}
const snapshot = {
  revision: 1,
  files: 1,
  compressed: 0,
  warnings: [],
  sessions: [{ id: 'work', title: '演示会话', project: 'Demo' }],
  threads: [{ id: 'work', session: 'work', created: start }],
  turns: [turn],
}
const detail = {
  items: [
    {
      ordinal: 1,
      name: 'commandExecution',
      type: 'commandExecution',
      start,
      end: start + 1000,
      status: 'completed',
      exit: 0,
      ms: 1000,
      summary: 'cat · 读取文件',
    },
  ],
  responses: [{ id: 'response1', time: start + 72000, usage }],
}
const exchange = {
  params: { model: 'codex-demo', service_tier: 'default' },
  inputs: [{ label: '用户输入', text: '使用概览' }],
  outputs: [{ label: '模型响应', text: '保留原文' }],
  calls: [],
}
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  await context.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({
      json: path.endsWith('snapshot') ? snapshot : path.includes('/response/') ? exchange : detail,
    })
  })
  const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
  const language = () =>
    page
      .getByRole('button', { name: /Switch to (Chinese|English)/ })
      .last()
      .click()
  const shot = (name) => screenshot(page, 'preferences-' + name)
  const fit = async (selector = 'body') => {
    const sizes = await page
      .locator(selector)
      .last()
      .evaluate((el) => [el.scrollWidth, el.clientWidth])
    assert.equal(sizes[0], sizes[1], selector + ' ' + sizes)
  }
  const checkEnglish = async (selector = 'body') => {
    const visible = await page.locator(selector).last().innerText()
    const untranslated = visible
      .replaceAll(/中文|演示会话|保留原文|使用概览|启动 TokenLens\.command/g, '')
      .match(/[\u4e00-\u9fff]+/g)
    assert.equal(untranslated, null, selector + ' ' + untranslated)
  }
  await page.goto(root)
  await page.locator('html[data-theme="dark"][lang="zh-CN"] .kpi').first().waitFor()
  assert.equal(await page.title(), 'TokenLens（透镜） · 使用概览')
  assert.equal(await page.locator('.logo small').innerText(), '透镜')
  const logo = page.locator('.logo img')
  await logo.evaluate((img) => img.decode())
  const favicon = await page.locator('link[rel="icon"]').evaluate((link) => link.href)
  assert.equal(await logo.evaluate((img) => img.src), favicon)
  assert.match(favicon, /tokenlens\.svg$/)
  await shot('brand-zh')
  await page.emulateMedia({ colorScheme: 'light' })
  await click('切换至深色模式')
  await language()
  await page.reload()
  await page.locator('html[data-theme="dark"][lang="en"] .kpi').first().waitFor()
  assert.equal(await page.title(), 'TokenLens · Overview')
  assert.equal(await page.locator('.logo').innerText(), 'TokenLens')
  await checkEnglish()
  for (const width of [1280, 1024, 820, 700, 390, 350]) {
    await page.setViewportSize({ width, height: 860 })
    await page.waitForTimeout(180)
    await shot(width)
    await fit()
  }
  await page.setViewportSize({ width: 390, height: 850 })
  await click('Filters')
  await page.getByLabel('All sources', { exact: true }).selectOption('composer')
  await click('Apply filters')
  await page.locator('.recent tbody tr').first().click()
  await checkEnglish('dialog')
  await fit('.sheet-body')
  await shot('session')
  await click('Customize metrics')
  await click('Show all')
  await click('Apply metrics')
  await language()
  await page.locator('dialog th').filter({ hasText: '缓存写入' }).waitFor()
  await language()
  await page.locator('dialog th').filter({ hasText: 'Cache writes' }).waitFor()
  await page.locator('dialog tbody tr').first().click()
  await page.locator('.td-event').waitFor()
  await checkEnglish('dialog')
  await fit('.sheet-body')
  await shot('turn')
  await page.locator('.td-tabs button').nth(1).click()
  await page.locator('.td-panel tbody tr').first().click()
  await page.locator('.request-params').waitFor()
  await language()
  await page.locator('.request-head').getByText('第 1 次请求').waitFor()
  await language()
  await page.locator('.request-head').getByText('Request 1').waitFor()
  await checkEnglish('dialog')
  assert.deepEqual(await page.locator('.log-block pre').allTextContents(), ['使用概览', '保留原文'])
  await fit('.sheet-body')
  await shot('request')
  await click('Page and metric guide')
  assert.equal(await page.getByLabel('Guide topic').inputValue(), 'Turn details')
  await page.getByLabel('Guide topic').selectOption('Appearance and language')
  await page.locator('dialog:has(> .dialog-in > .sheet-body > .guide) .language').click()
  assert.equal(await page.getByLabel('手册章节').inputValue(), '外观与语言')
  await page.locator('dialog:has(> .dialog-in > .sheet-body > .guide) .language').click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.locator('.chips').getByText('Manual').waitFor()
  await click('Export data')
  const dl = page.waitForEvent('download')
  await click('Download CSV')
  const file = await dl
  assert.match(file.suggestedFilename(), /^TokenLens-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv$/)
  const csv = await readFile(await file.path(), 'utf8')
  assert.match(csv, /"Session ID","Thread ID"/)
  assert.match(csv, /"Manual","codex-demo"/)
  assert(!/[\u4e00-\u9fff]/.test(csv))
  await file.delete()
  for (const name of ['Sessions', 'Turns', 'Branches', 'Tools', 'Models', 'Data guide']) {
    await click('Open menu')
    await page.locator('nav').getByRole('button', { name, exact: true }).click()
    await checkEnglish('.main')
    await fit()
  }
  await page.getByLabel('Search metrics or pages').fill('cache hit rate')
  await page.getByRole('heading', { name: 'Tokens and caching' }).waitFor()
  const other = await context.newPage()
  other.setDefaultTimeout(5000)
  await other.goto(page.url())
  await other.locator('html[data-theme="dark"][lang="en"] .kpi').first().waitFor()
  await click('Switch to light mode')
  await language()
  await other.locator('html[data-theme="light"][lang="zh-CN"] .kpi').first().waitFor()
  await other.close()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.reload()
  await page.locator('html[data-theme="light"][lang="zh-CN"] .kpi').first().waitFor()
  // Simulate an upgrade within the same browser and origin.
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('codex-lens.language', 'en')
    localStorage.setItem('codex-lens.theme', 'light')
    localStorage.setItem('codex-lens.columns.v1.session', JSON.stringify(['开始时间', '缓存写入']))
  })
  await page.reload()
  await page.locator('html[data-theme="light"][lang="en"] .kpi').first().waitFor()
  await page.locator('.recent tbody tr').first().click()
  assert.deepEqual(await page.locator('dialog th').allTextContents(), ['Start time', 'Cache writes'])
  await page.keyboard.press('Escape')
  await click('Switch to dark mode')
  await language()
  await page.reload()
  await page.locator('html[data-theme="dark"][lang="zh-CN"] .kpi').first().waitFor()
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage blocked')
      },
    })
  })
  await page.reload()
  await page.locator('html[data-theme="dark"][lang="zh-CN"] .kpi').first().waitFor()
  await language()
  await click('Switch to light mode')
  await page.locator('html[data-theme="light"][lang="en"] .kpi').first().waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS themes, languages, layout, metrics, filters, requests, guide, CSV and persistence')
} finally {
  await browser.close()
}
