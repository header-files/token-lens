// The runner owns the temporary server. Never fall back to the user's dashboard.
export const root = process.env.TOKENLENS_TEST_URL
if (!root) throw new Error('Run npm run test:browser from the project root.')

export async function screenshot(page, name) {
  if (process.env.LENS_SHOTS) {
    await page.screenshot({ path: `test-results/${name}.png` })
  }
}
