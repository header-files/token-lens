import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { guideTopics, findTopics } from '../../frontend/src/guide.ts'

const guide = readFileSync('docs/GUIDE.md', 'utf8')
const enGuide = readFileSync('docs/GUIDE.en.md', 'utf8')
const topics = guideTopics(guide)
test('each dashboard and detail page has a readable guide section', () => {
  const names = topics.map((t) => t.title)
  for (const title of [
    '快速上手',
    '使用概览',
    '会话列表',
    '会话详情',
    '轮次明细',
    '轮次详情',
    '分支关系',
    '工具分析',
    '模型分析',
    '数据与口径',
    '请求与响应',
  ]) {
    assert(names.includes(title), title)
  }
  assert.equal(new Set(names).size, names.length)
  for (const topic of topics) {
    assert(topic.intro && topic.entries.length, topic.title)
    assert(
      topic.entries.every((e) => e.name && e.description),
      topic.title,
    )
    assert.equal(new Set(topic.entries.map((e) => e.name)).size, topic.entries.length)
  }
  for (const row of guide.split('\n').filter((line) => line.startsWith('|')))
    assert.equal(row.split('|').length, 4, row)
})
test('search covers Chinese indicators, formulas and English abbreviations', () => {
  assert(
    findTopics(topics, '缓存命中率').some(
      (t) => t.title === 'Token 与缓存' && t.entries.some((e) => e.description.includes('÷')),
    ),
  )
  assert(findTopics(topics, ' ttft ').some((t) => t.title === '时间与延迟'))
  assert.equal(findTopics(topics, 'not-a-real-field').length, 0)
  assert.deepEqual(guideTopics(guide.replaceAll('\n', '\r\n')), topics)
})
test('links, local assets and section anchors resolve relative to each document', () => {
  const files = ['.', 'docs'].flatMap((dir) =>
    readdirSync(dir)
      .filter((name) => name.endsWith('.md'))
      .map((name) => join(dir, name)),
  )
  for (const file of files) {
    const doc = readFileSync(file, 'utf8')
    const links = [...doc.matchAll(/\]\(([^)]+)\)/g), ...doc.matchAll(/<img [^>]*src="([^"]+)"/g)]
    for (const [, target] of links) {
      if (/^https?:/.test(target)) continue
      const [ref, fragment] = decodeURIComponent(target).split('#')
      const path = ref ? join(dirname(file), ref) : file
      assert(existsSync(path), file + ' → ' + target)
      if (fragment) {
        const names = [...readFileSync(path, 'utf8').matchAll(/^## (.+)$/gm)].map((m) =>
          m[1].toLowerCase().replaceAll(' ', '-'),
        )
        assert(names.includes(fragment), file + ' → ' + target)
      }
    }
  }
})

test('both guides preserve topic order, metric coverage and searchable help', () => {
  const translated = guideTopics(enGuide)
  assert.deepEqual(
    translated.map((t) => t.title),
    [
      'Quick start',
      'Overview',
      'Tokens and caching',
      'Time and latency',
      'Sessions',
      'Session details',
      'Turns',
      'Turn details',
      'Requests and responses',
      'Branches',
      'Tools',
      'Models',
      'Data filters and exports',
      'Data guide',
      'Appearance and language',
    ],
  )
  assert.deepEqual(
    translated.map((t) => t.entries.length),
    topics.map((t) => t.entries.length),
  )
  assert.equal(topics.at(-1)?.title, '外观与语言')
  for (const topic of translated) {
    assert(topic.intro && topic.entries.every((e) => e.name && e.description), topic.title)
    assert.equal(new Set(topic.entries.map((e) => e.name)).size, topic.entries.length)
  }
  assert(findTopics(translated, 'cache hit rate').some((t) => t.title === 'Tokens and caching'))
  assert(findTopics(translated, 'dark mode').some((t) => t.title === 'Appearance and language'))
  for (const row of enGuide.split('\n').filter((line) => line.startsWith('|')))
    assert.equal(row.split('|').length, 4, row)
})
