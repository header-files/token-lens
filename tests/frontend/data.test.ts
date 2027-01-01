import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buckets,
  csv,
  dateAt,
  day,
  emptyFilter,
  matches,
  rangeFor,
  source,
  sum,
  toolsOf,
  type Turn,
} from '../../frontend/src/data.ts'
const start = dateAt('2000-12-31')
const base: Turn = {
  id: 'turn1',
  session: 's',
  thread: 'threadA',
  projection: 'p',
  root: 'turn1',
  parent: null,
  start,
  end: start + 5000,
  ms: 4802,
  ttft: 127,
  status: 'completed',
  trigger: 'composer',
  model: 'm',
  effort: 'high',
  usage: { total: 150, input: 120, output: 30, reasoning: 20, cached: 90, write: 0 },
  tools: [{ name: 'commandExecution', count: 3, failed: 1, ms: 320, timed: 2 }],
  responses: 1,
  items: 9,
}
const child: Turn = { ...base, id: 'turn2', thread: 'threadB', parent: 'turn1', usage: null, ttft: null }
const session = { id: 's', project: 'sample', title: '测试项目' }
test('input includes cached and output includes reasoning', () => {
  const a = sum([base, child], start)
  assert.deepEqual(
    [a.total, a.input, a.output, a.known, a.turns, a.threads, a.roots, a.cache, a.avgTTFT],
    [150, 120, 30, 1, 2, 2, 1, 75, 127],
  )
  assert.equal(a.ms, 9604)
})
test('missing breakdown does not skew cache rate', () => {
  const partial = { ...child, usage: { ...base.usage!, cached: null } }
  const r = sum([base, partial], start)
  assert.equal(r.cache, 75)
  assert.equal(r.covered.cached, 1)
  assert.equal(sum([partial], start).cache, null)
})
test('auto-review precedes child classification and filters intersect', () => {
  const review = { ...child, trigger: 'guardian_review' }
  assert.equal(source(review), 'guardian_review')
  assert.equal(source(child), 'child')
  assert(!matches(review, session, { ...emptyFilter, review: false }))
  assert(!matches(child, session, { ...emptyFilter, children: false }))
  assert(
    matches(base, session, {
      ...emptyFilter,
      query: '测试',
      tool: 'commandExecution',
      failed: true,
      project: 'sample',
    }),
  )
  assert(!matches(base, session, { ...emptyFilter, tool: 'fileChange' }))
})
test('elapsed time only advances for a running turn', () => {
  assert.equal(sum([{ ...child, end: null, ms: null, status: 'inProgress' }], start + 6300).ms, 6300)
  assert.equal(sum([{ ...child, ms: null }], start + 6300).timed, 0)
})
test('local calendar includes endpoints and groups across midnight', () => {
  const r = rangeFor('7', start, start + 1200)
  assert.equal(r.from, '2000-12-25')
  const data = buckets([base, { ...child, start: start - 1 }], dateAt(r.from), dateAt(r.to, 1), false, start)
  assert.deepEqual(
    data.map((b) => b.turns),
    [0, 0, 0, 0, 0, 1, 1],
  )
  assert.equal(day(dateAt(r.to, 1)), '2001-01-01')
  assert.equal(
    data.reduce((n, b) => n + b.total, 0),
    150,
  )
})
test('tool counts and timed coverage remain independent', () => {
  assert.deepEqual(toolsOf([base, child]), [
    { name: 'commandExecution', count: 6, failed: 2, ms: 640, timed: 4 },
  ])
})
test('CSV escapes formula prefixes and leaves unknown values blank', () => {
  const body = csv([{ ...child, model: '=foo"bar' }], start)
  assert.ok(body.startsWith('\uFEFF'))
  assert.ok(body.includes('\'=foo""bar'))
  assert.ok(!body.includes('undefined'))
  assert.ok(!body.includes('null'))
})
