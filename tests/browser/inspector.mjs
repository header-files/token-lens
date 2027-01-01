import { root, screenshot } from './fixtures.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  const errors = [],
    bodyRequests = []
  p.setDefaultTimeout(10000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (/\/(item|response)\//.test(r.url())) bodyRequests.push(r.url())
  })
  const click = async (name) => p.getByRole('button', { name, exact: true }).last().click()
  const data = await (await p.request.get(root + 'api/snapshot', { headers: { 'X-TokenLens': '1' } })).json()
  const t = [...data.turns]
    .reverse()
    .find(
      (x) =>
        x.tools.some((tool) => tool.name === 'commandExecution') &&
        x.responses > 3 &&
        x.status === 'completed',
    )
  assert(t)
  const start = async () => {
    await p.goto(root)
    await p.locator('.recent .search input').fill(t.id)
    await p.locator('.recent tbody tr').first().click()
    await p.locator('dialog .metrics').waitFor()
  }
  await start()
  assert.equal(bodyRequests.length, 0)
  await click('自定义指标')
  await p.getByRole('checkbox', { name: '缓存写入' }).uncheck()
  await p.getByRole('checkbox', { name: '非缓存输入' }).check()
  await click('应用指标')
  await start()
  assert.equal(await p.locator('dialog .metrics th').filter({ hasText: '缓存写入' }).count(), 0)
  assert.equal(await p.locator('dialog .metrics th').filter({ hasText: '非缓存输入' }).count(), 1)
  await click('自定义指标')
  await click('全部显示')
  await click('应用指标')
  assert((await p.locator('dialog .metrics th').count()) >= 20)
  await p.locator('dialog tbody tr').first().click()
  await p.locator('.td-event').first().waitFor()
  assert.equal(bodyRequests.length, 0)
  await p.getByLabel('全部类型').selectOption('commandExecution')
  await p.locator('.td-event summary').first().click()
  await p.locator('.td-event .log-block pre').first().waitFor()
  assert((await p.locator('.td-event .log-block').count()) >= 2)
  await p.locator('.td-tabs button').nth(1).click()
  await p.locator('.td-panel tbody tr').first().click()
  await p.locator('.request-panel .request-params').waitFor()
  assert.equal(await p.locator('.request-tokens div').count(), 6)
  assert((await p.locator('.request-call,.request-body .log-block').count()) > 0)
  await screenshot(p, 'inspector')
  await p.getByRole('button', { name: '收起请求详情' }).click()
  await p.locator('.td-panel tbody tr').nth(1).click()
  await p.locator('.request-panel .request-params').waitFor()
  assert((await p.locator('.request-panel .log-block').count()) > 0)
  await p.setViewportSize({ width: 390, height: 820 })
  await p.waitForTimeout(250)
  const sizes = await p
    .locator('dialog')
    .last()
    .locator('.sheet-body')
    .evaluate((b) => [b.clientWidth, b.scrollWidth])
  assert.equal(sizes[0], sizes[1])
  assert.deepEqual(errors, [])
  console.log('PASS persistence, 20+ metrics, on-demand command, response drilldown, mobile width', sizes)
} finally {
  await browser.close()
}
