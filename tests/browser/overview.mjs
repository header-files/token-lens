import { root, screenshot } from './fixtures.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') console.log(msg.text().slice(0, 160))
  })
  const click = (s) => page.getByRole('button', { name: s, exact: true }).first().click()
  const api = root + 'api/snapshot'
  assert.equal((await page.request.get(api)).status(), 403)
  assert.equal(
    (
      await page.request.get(api, { headers: { 'X-TokenLens': '1', Origin: 'https://example.org' } })
    ).status(),
    403,
  )
  assert.equal((await page.request.get(root + 'backend/reader.py')).status(), 404)
  await page.goto(root)
  await page.locator('.kpis').waitFor({ timeout: 30000 })
  const shot = (name) => screenshot(page, 'overview-' + name)
  await page.waitForTimeout(350)
  await shot('overview')
  const help = async (topic) => {
    await page.getByRole('button', { name: '页面与指标说明', exact: true }).last().click()
    const guide = page.locator('dialog[open] .guide').last()
    await guide.waitFor()
    assert.equal(await guide.getByLabel('手册章节').inputValue(), topic)
    await guide.getByLabel('搜索指标或页面').fill('TTFT')
    assert(await guide.getByText('时间与延迟', { exact: true }).filter({ visible: true }).count())
    await guide.getByLabel('清除手册搜索').click()
    assert.equal(await guide.getByLabel('手册章节').inputValue(), topic)
    await page.keyboard.press('Escape')
    await guide.waitFor({ state: 'hidden' })
  }
  await help('使用概览')
  assert.equal(await page.locator('.kpi strong').count(), 4)
  await page.locator('.recent tbody tr').first().click()
  await page.locator('dialog tbody tr').first().waitFor()
  await shot('session')
  await help('会话详情')
  await page.getByText('根轮次汇总', { exact: false }).first().click()
  await page.getByText('下属 Token', { exact: true }).waitFor()
  await page.getByText('逐轮查看', { exact: false }).first().click()
  await page.locator('dialog tbody tr').first().click()
  await page.locator('.td-panel').waitFor()
  await page.waitForTimeout(250)
  await shot('turn')
  await page.getByText('只看工具', { exact: true }).click()
  const toolCheck = page.getByLabel('只看工具')
  assert(await toolCheck.isChecked())
  const refreshed = page.waitForResponse((r) => r.url().endsWith('/api/snapshot'))
  await refreshed
  assert(await toolCheck.isChecked())
  await page.locator('.td-tabs button').nth(1).click()
  await page.locator('.td-tabs button').nth(2).click()
  await page.keyboard.press('Escape')
  await page
    .locator('.chartbox svg.recharts-surface')
    .first()
    .click({ position: { x: 172, y: 85 } })
  await page.getByRole('heading', { name: '轮次明细', exact: true }).waitFor()
  await page.locator('.date>button').click()
  await click('近 30 天')
  await click('会话列表')
  await page.locator('input[type=search]').fill('never-match-no-such-id')
  await page.getByText('查看全部时间与会话').click()
  await page.locator('tbody tr').first().waitFor()
  await click('下一页')
  await click('上一页')
  await click('分支关系')
  await page.locator('.branch-main').first().click()
  await shot('branch')
  await page.getByText('查看此线程的轮次').first().click()
  await page.locator('tbody tr').first().waitFor()
  await click('全部清除')
  await click('工具分析')
  await page.locator('tbody tr').first().click()
  await page.locator('tbody tr').first().waitFor()
  await click('全部清除')
  await click('模型分析')
  await page.locator('tbody tr').first().click()
  await click('全部清除')
  await click('筛选')
  await page.locator('dialog select').nth(2).selectOption('failed')
  await click('应用筛选')
  await page.locator('tbody tr').first().waitFor()
  await click('导出数据')
  const dl = page.waitForEvent('download')
  await click('下载 CSV')
  const file = await dl
  assert.equal(await file.failure(), null)
  await file.delete()
  await click('全部清除')
  await click('使用概览')
  await click('全部时间')
  await click('近 7 天')
  await click('暂停同步')
  await click('恢复同步')
  for (const width of [1280, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForTimeout(400)
    await shot(width)
    console.log(
      width,
      'layout',
      await page.evaluate(() => [
        document.body.scrollWidth,
        document.querySelector('.scroll').scrollWidth,
        document.querySelector('.scroll').clientWidth,
      ]),
    )
  }
  await page.locator('.recent tbody tr').first().click()
  await page.locator('dialog tbody tr').first().click()
  await page.locator('.td-panel').waitFor()
  await page.waitForTimeout(250)
  await shot('mobileturn')
  await help('轮次详情')
  await page.keyboard.press('Escape')
  await click('展开菜单')
  await click('数据与口径')
  await page.getByRole('heading', { name: '快速上手' }).waitFor()
  await page.getByLabel('手册章节').selectOption('Token 与缓存')
  await page.getByText(/合并命中率/).waitFor()
  assert(await page.locator('.guide').evaluate((el) => el.scrollWidth === el.clientWidth))
  assert.deepEqual(errors, [])
  console.log('PASS')
} finally {
  await browser.close()
}
