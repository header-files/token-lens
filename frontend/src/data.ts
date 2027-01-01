import { t as tx, tr } from './i18n.ts'
export type Usage = {
  input: number | null
  cached: number | null
  write: number | null
  output: number | null
  reasoning: number | null
  total: number
}
export type Tool = { name: string; count: number; failed: number; ms: number; timed: number }
export type Session = { id: string; title: string; project: string }
export const sessionLabel = (s: Session) => (s.title === '会话 ' + s.id.slice(-8) ? tx(s.title) : s.title)
export const projectLabel = (s: Session) => (s.project === '未分组' ? tx(s.project) : s.project)
export type Thread = {
  id: string
  session: string
  parent: string | null
  fork: string | null
  spawn: string | null
  agent: string | null
  created: number | null
}
export type Turn = {
  id: string
  session: string
  thread: string
  projection: string
  root: string | null
  parent: string | null
  start: number
  end: number | null
  ms: number | null
  ttft: number | null
  status: string
  trigger: string | null
  model: string | null
  effort: string | null
  usage: Usage | null
  responses: number
  items: number
  tools: Tool[]
}
export type Activity = {
  ordinal: number
  type: string
  name: string | null
  start: number | null
  end: number | null
  ms: number | null
  status: string | null
  exit: number | null
  summary: string
}
export type Detail = {
  items: Activity[]
  responses: { id: string; time: number; model?: string | null; usage: Usage }[]
}
export type Snapshot = {
  sessions: Session[]
  threads: Thread[]
  turns: Turn[]
  warnings: string[]
  files: number
  compressed: number
  revision: number
}
export type Range = { preset: string; from: string; to: string }
export type Filter = {
  project: string
  model: string
  status: string
  source: string
  review: boolean
  children: boolean
  query: string
  tool: string
  failed: boolean
  thread: string
  session: string
}
export const emptyFilter: Filter = {
  project: '',
  model: '',
  status: '',
  source: '',
  review: true,
  children: true,
  query: '',
  tool: '',
  failed: false,
  thread: '',
  session: '',
}
export const sources: Record<string, string> = {
  composer: '手动发起',
  guardian_review: '自动审核',
  child: '子任务',
  edit_user_message: '编辑消息',
  automation_cron_scheduled: '定时任务',
  resume_interrupted_task: '恢复执行',
  unknown: '来源未知',
}
export const statuses: Record<string, string> = {
  completed: '已完成',
  failed: '失败',
  inProgress: '进行中',
  interrupted: '已中断',
  error: '错误',
  running: '执行中',
}
export const types: Record<string, string> = {
  commandExecution: '终端命令',
  fileChange: '文件变更',
  webSearch: '网页搜索',
  imageView: '查看图片',
  imageGeneration: '生成图片',
  userMessage: '用户消息',
  agentMessage: '助手消息',
  subAgentActivity: '子任务动态',
  reasoning: '推理记录',
  contextCompaction: '上下文压缩',
  mcpToolCall: 'MCP 工具',
  collabAgentToolCall: 'Agent 协作',
  functionCallOutput: '函数返回',
}
export const nameOf = (key: string) =>
  types[key] ? tx(types[key]) : key.replace(/^mcp:/, 'MCP · ').replace(/^agent:/, 'Agent · ')
export const source = (t: Turn) =>
  t.trigger === 'guardian_review'
    ? 'guardian_review'
    : t.parent || (t.root && t.root !== t.id)
      ? 'child'
      : t.trigger || 'unknown'
export const pad = (n: number) => String(n).padStart(2, '0')
export function day(n: number | Date) {
  const d = new Date(n)
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}
export function dateAt(s: string, offset = 0) {
  const d = new Date(s + 'T00:00:00')
  d.setDate(d.getDate() + offset)
  return d.getTime()
}
export function formatTime(t: number | null, full = false, ms = false) {
  if (t == null) return '—'
  const d = new Date(t)
  return (
    (full ? day(t) + ' ' : '') +
    [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join(':') +
    (ms ? '.' + String(d.getMilliseconds()).padStart(3, '0') : '')
  )
}
export const recentTime = (t: number) => day(t).slice(5).replace('-', '/') + ' ' + formatTime(t).slice(0, 5)
export function rangeFor(preset: string, first: number, now: number): Range {
  const to = day(now)
  return {
    preset,
    to,
    from: preset === 'all' ? day(Math.min(first, now)) : day(dateAt(to, 1 - Number(preset))),
  }
}
export const periods: Record<string, string> = {
  '1': '今天',
  '7': '近 7 天',
  '30': '近 30 天',
  all: '全部时间',
  custom: '自定义',
}
export const num = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('en-US'))
export function short(n: number | null | undefined, decimals = 2) {
  if (n == null) return '—'
  for (const [scale, unit] of [
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ] as const)
    if (n >= scale) return +(n / scale).toFixed(decimals) + unit
  return num(n)
}
export function duration(ms: number | null | undefined) {
  if (ms == null) return '—'
  if (ms < 1000) return Math.round(ms) + ' ms'
  if (ms < 60000) return +(ms / 1000).toFixed(1) + tr(' 秒', 's')
  const min = Math.floor(ms / 60000)
  return min >= 60
    ? Math.floor(min / 60) + tr(' 小时 ', 'h ') + (min % 60) + tr(' 分', 'm')
    : min + tr(' 分 ', 'm ') + Math.floor((ms / 1000) % 60) + tr(' 秒', 's')
}
export const runMs = (t: Turn, now: number) =>
  t.ms ?? (t.status === 'inProgress' ? Math.max(0, now - t.start) : null)
export function grouped<T>(rows: T[], key: (t: T) => string) {
  const groups = new Map<string, T[]>()
  for (const r of rows) {
    const k = key(r)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(r)
  }
  return groups
}
export function matches(t: Turn, s: Session, filter: Filter) {
  const f = filter,
    src = source(t)
  if (
    (f.project && s.project !== f.project) ||
    (f.model && (t.model || '未知模型') !== f.model) ||
    (f.status && f.status !== t.status) ||
    (f.source && f.source !== src)
  )
    return false
  if (
    (!f.review && src === 'guardian_review') ||
    (!f.children && src === 'child') ||
    (f.thread && t.thread !== f.thread) ||
    (f.session && t.session !== f.session)
  )
    return false
  if (
    (f.tool || f.failed) &&
    !t.tools.some((x) => (!f.tool || x.name === f.tool) && (!f.failed || x.failed > 0))
  )
    return false
  const q = f.query.trim().toLowerCase()
  return (
    !q ||
    [s.title, s.project, t.session, t.thread, t.id, t.projection, t.model].join(' ').toLowerCase().includes(q)
  )
}
export function sum(rows: Turn[], now: number) {
  const usage = { input: 0, cached: 0, write: 0, output: 0, reasoning: 0, total: 0 }
  const covered = { ...usage }
  let eligible = 0,
    hits = 0
  let known = 0,
    ms = 0,
    timed = 0,
    calls = 0,
    failed = 0,
    active = 0,
    last = 0,
    ttft = 0,
    latencies = 0
  const sessions = new Set<string>(),
    threads = new Set<string>(),
    roots = new Set<string>()
  for (const t of rows) {
    if (t.usage) {
      known++
      for (const k of Object.keys(usage) as (keyof Usage)[]) {
        const part = t.usage[k]
        if (part != null) {
          usage[k] += part
          covered[k]++
        }
      }
      if (t.usage.input != null && t.usage.cached != null) {
        eligible += t.usage.input
        hits += t.usage.cached
      }
    }
    const m = runMs(t, now)
    if (m != null) {
      ms += m
      timed++
    }
    if (t.ttft != null) {
      ttft += t.ttft
      latencies++
    }
    if (t.status === 'inProgress') active++
    last = Math.max(last, t.end ?? t.start)
    for (const x of t.tools) {
      calls += x.count
      failed += x.failed
    }
    sessions.add(t.session)
    threads.add(t.thread)
    roots.add(t.root || t.id)
  }
  return {
    ...usage,
    covered,
    known,
    ms,
    timed,
    calls,
    failed,
    active,
    last,
    turns: rows.length,
    sessions: sessions.size,
    threads: threads.size,
    roots: roots.size,
    avgTTFT: latencies ? ttft / latencies : null,
    cache: eligible ? (hits / eligible) * 100 : null,
  }
}
export function toolsOf(rows: Turn[]) {
  const map = new Map<string, Tool>()
  for (const r of rows)
    for (const x of r.tools) {
      const v = map.get(x.name) ?? { ...x, count: 0, ms: 0, failed: 0, timed: 0 }
      v.count += x.count
      v.ms += x.ms
      v.timed += x.timed
      v.failed += x.failed
      map.set(x.name, v)
    }
  return [...map.values()].sort((a, b) => b.count - a.count)
}
export function buckets(rows: Turn[], start: number, end: number, hourly: boolean, now: number) {
  const bins = [] as { label: string; date: string; start: number; rows: Turn[] }[]
  for (let t = start; t < end; t = hourly ? t + 3600000 : dateAt(day(t), 1)) {
    const label = day(t).slice(5).replace('-', '/') + (hourly ? ' ' + formatTime(t).slice(0, 5) : '')
    bins.push({ label, date: day(t), start: t, rows: [] })
  }
  const byDay = new Map(bins.map((b, i) => [b.date, i]))
  for (const t of rows) {
    const i = hourly ? Math.floor((t.start - start) / 3600000) : byDay.get(day(t.start))
    if (i != null) bins[i]?.rows.push(t)
  }
  return bins.map((b) => ({ label: b.label, date: b.date, start: b.start, ...sum(b.rows, now) }))
}
export function csv(rows: Turn[], now: number) {
  const data = [
    [
      '会话 ID',
      '线程 ID',
      '日志投影 ID',
      '轮次 ID',
      '根轮次 ID',
      '上级轮次 ID',
      '本地开始时间',
      '本地结束时间',
      '状态',
      '触发方式',
      '归类',
      '模型',
      '推理强度',
      '耗时 ms（进行中为估算）',
      '首 Token ms',
      '总 Token',
      '输入',
      '缓存读取',
      '缓存写入',
      '输出',
      '推理输出',
      '响应数',
      '工具调用数',
      '失败数',
      '工具明细',
      '活动数',
    ].map(tx),
  ]
  const cell = (v: unknown) => {
    const str = String(v ?? '')
    return '"' + (/^[\s]*[=+@-]/.test(str) ? "'" : '') + str.replaceAll('"', '""') + '"'
  }
  return (
    '\uFEFF' +
    [
      ...data,
      ...rows.map((t) => [
        t.session,
        t.thread,
        t.projection,
        t.id,
        t.root,
        t.parent,
        formatTime(t.start, true),
        t.end ? formatTime(t.end, true) : '',
        t.status,
        t.trigger,
        tx(sources[source(t)] || source(t)),
        t.model,
        t.effort,
        runMs(t, now),
        t.ttft,
        t.usage?.total,
        t.usage?.input,
        t.usage?.cached,
        t.usage?.write,
        t.usage?.output,
        t.usage?.reasoning,
        t.responses,
        t.tools.reduce((n, x) => n + x.count, 0),
        t.tools.reduce((n, x) => n + x.failed, 0),
        JSON.stringify(t.tools),
        t.items,
      ]),
    ]
      .map((row) => row.map(cell).join(','))
      .join('\r\n')
  )
}
