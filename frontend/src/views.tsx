import { t as tx, tr, count, turnNo } from './i18n.ts'
import { MetricTable } from './metrics'
import { useState, type ReactNode } from 'react'
import {
  ChevronRight,
  FolderGit2,
  GitBranch,
  GitFork,
  Layers,
  Terminal,
  Cpu,
  Bot,
  Command,
  ChevronDown,
  CornerDownRight,
  FileCode2,
  Globe,
  Image,
  Link2,
  ArrowUpRight,
} from 'lucide-react'
import { CopyId, Select, Stats, Status, Table, type Col } from './ui'
import {
  day,
  duration,
  formatTime,
  grouped,
  nameOf,
  num,
  recentTime,
  runMs,
  short,
  source,
  sources,
  sum,
  toolsOf,
  type Turn,
  type Thread,
  sessionLabel,
  projectLabel,
  type Session,
  type Snapshot,
} from './data'

export type View = {
  data: Snapshot
  rows: Turn[]
  now: number
  sessions: Map<string, Session>
  threads: Map<string, Thread>
  ord: Map<string, number>
  session: (id: string) => void
  turn: (turn: Turn) => void
  branch: (id: string) => void
  drill: (filter: Record<string, string | boolean>) => void
}
export function InfoTotal({ rows, now }: { rows: Turn[]; now: number }) {
  const s = sum(rows, now)
  return (
    <Stats
      pairs={[
        ['总 Token', s.known ? num(s.total) : '—'],
        ['累计执行时长', s.timed ? duration(s.ms) : '—'],
        ['缓存命中率', s.cache == null ? '—' : s.cache.toFixed(2) + '%'],
        ['平均首 Token 延迟', duration(s.avgTTFT)],
      ]}
    />
  )
}
function Token({ n, max }: { n: number | null | undefined; max?: number }) {
  return (
    <span className="token" title={num(n)}>
      {short(n)}
      {max != null && max > 0 && n != null && (
        <i>
          <i style={{ width: Math.min(100, (n / max) * 100) + '%' }} />
        </i>
      )}
    </span>
  )
}
const hash = (s: string) => [...s].reduce((n, c) => n + c.charCodeAt(0), 0) % 5
function SessionName({ s }: { s: Session }) {
  const i = hash(s.id),
    Icon = [FolderGit2, Layers, Terminal, Command, FileCode2][i]
  return (
    <div className="session-name">
      <span className={'square color' + i}>
        <Icon size={18} />
      </span>
      <div>
        <strong title={sessionLabel(s)}>{sessionLabel(s)}</strong>
        <small title={projectLabel(s)}>{projectLabel(s)}</small>
      </div>
    </div>
  )
}
function latest(rows: Turn[]) {
  return rows.reduce((p, r) =>
    r.status === 'inProgress' || (p.status !== 'inProgress' && r.start >= p.start) ? r : p,
  )
}
export function Sessions({ v, compact = false }: { v: View; compact?: boolean }) {
  const rows = Array.from(
    grouped(v.rows, (t) => t.session),
    ([id, turns]) => {
      const agg = sum(turns, v.now)
      const current = latest(turns)
      const primary = [...turns].reverse().find((t) => t.model && source(t) !== 'guardian_review') || current
      return {
        ...agg,
        id,
        ...{ s: v.sessions.get(id)! },
        last: agg.active ? v.now : agg.last,
        status: current.status,
        model: primary.model,
        models: new Set(turns.map((t) => t.model).filter(Boolean)),
      }
    },
  )
  const max = Math.max(...rows.map((r) => r.total))
  const cols: Col<(typeof rows)[number]>[] = [
    { title: '会话名称', render: (r) => <SessionName s={r.s} />, sort: (r) => r.s.title, cls: 'grow' },
    {
      title: '模型',
      render: (r) => (
        <span className="model-text" title={Array.from(r.models).join(', ')}>
          {r.model || '—'}
          {r.models.size > 1 && <small> +{r.models.size - 1}</small>}
        </span>
      ),
      sort: (r) => r.model,
    },
    { title: '轮次', render: (r) => num(r.turns), sort: (r) => r.turns },
    {
      title: 'Token 消耗',
      render: (r) => <Token n={r.known ? r.total : null} max={max} />,
      sort: (r) => (r.known ? r.total : null),
    },
    {
      title: '累计耗时',
      render: (r) => duration(r.timed ? r.ms : null),
      sort: (r) => (r.timed ? r.ms : null),
    },
    { title: '工具调用', render: (r) => num(r.calls), sort: (r) => r.calls },
    { title: '状态', render: (r) => <Status value={r.status} /> },
    {
      title: '最近活动',
      render: (r) => (
        <span className="sub" title={formatTime(r.last, true)}>
          {r.active ? tx('刚刚') : recentTime(r.last)}
        </span>
      ),
      sort: (r) => r.last,
    },
    { title: '', render: () => <ChevronRight size={16} color="#97a3b5" /> },
  ]
  if (!compact)
    cols.splice(
      -1,
      0,
      ...([
        { title: '线程', render: (r) => num(r.threads), sort: (r) => r.threads },
        {
          title: '输入',
          render: (r) => <Token n={r.covered.input ? r.input : null} />,
          sort: (r) => r.input,
        },
        {
          title: '输出',
          render: (r) => <Token n={r.covered.output ? r.output : null} />,
          sort: (r) => r.output,
        },
        {
          title: '缓存命中率',
          render: (r) => (r.cache == null ? '—' : r.cache.toFixed(1) + '%'),
          sort: (r) => r.cache,
        },
      ] as Col<(typeof rows)[number]>[]),
    )
  return (
    <Table
      rows={rows}
      cols={cols}
      id={(r) => r.id}
      initial={7}
      limit={compact ? 6 : 12}
      compact={compact}
      open={(r) => v.session(r.id)}
    />
  )
}
export function Turns({ v, inside = false }: { v: View; inside?: boolean }) {
  const cols: Col<Turn>[] = [
    {
      title: '开始时间',
      render: (r) => (
        <div className="twolines">
          <strong>
            {day(r.start).slice(5)} {formatTime(r.start)}
          </strong>
          <small>{turnNo(v.ord.get(r.id))}</small>
        </div>
      ),
      sort: (r) => r.start,
    },
    {
      title: '来源',
      render: (r) => <span title={r.trigger || ''}>{tx(sources[source(r)] || source(r))}</span>,
      sort: source,
    },
    { title: '状态', render: (r) => <Status value={r.status} /> },
    { title: '总 Token', render: (r) => <Token n={r.usage?.total} />, sort: (r) => r.usage?.total },
    { title: '耗时', render: (r) => duration(runMs(r, v.now)), sort: (r) => runMs(r, v.now) },
    { title: '工具', render: (r) => sum([r], v.now).calls, sort: (r) => sum([r], v.now).calls },
    {
      title: '模型 / 强度',
      render: (r) => (
        <div className="twolines">
          {r.model || '—'}
          <small>{r.effort || '—'}</small>
        </div>
      ),
      sort: (r) => r.model,
    },
    { title: '首 Token', render: (r) => duration(r.ttft), sort: (r) => r.ttft },
    { title: '输入', render: (r) => <Token n={r.usage?.input} />, sort: (r) => r.usage?.input },
    { title: '输出', render: (r) => <Token n={r.usage?.output} />, sort: (r) => r.usage?.output },
    { title: '响应', render: (r) => r.responses, sort: (r) => r.responses },
  ]
  const part = (t: Turn, k: 'input' | 'output' | 'cached' | 'write' | 'reasoning') => t.usage?.[k]
  const miss = (t: Turn) =>
    t.usage?.input != null && t.usage.cached != null ? t.usage.input - t.usage.cached : null
  const rate = (t: Turn) =>
    t.usage?.input && t.usage.cached != null ? (t.usage.cached / t.usage.input) * 100 : null
  const toolTime = (t: Turn) => (t.tools.some((x) => x.timed) ? t.tools.reduce((n, x) => n + x.ms, 0) : null)
  const extra: Col<Turn>[] = [
    ...(
      [
        ['缓存读取', 'cached'],
        ['缓存写入', 'write'],
        ['推理输出', 'reasoning'],
      ] as const
    ).map(([title, k]) => ({
      title,
      render: (t: Turn) => <Token n={part(t, k)} />,
      sort: (t: Turn) => part(t, k),
    })),
    { title: '非缓存输入', sort: miss, render: (t) => <Token n={miss(t)} /> },
    { title: '缓存命中率', sort: rate, render: (t) => (rate(t) == null ? '—' : rate(t)!.toFixed(2) + '%') },
    { title: '工具失败', sort: (t) => sum([t], v.now).failed, render: (t) => sum([t], v.now).failed },
    { title: '工具耗时', sort: toolTime, render: (t) => duration(toolTime(t)) },
    { title: '活动数', sort: (t) => t.items, render: (t) => t.items },
    { title: '结束时间', sort: (t) => t.end, render: (t) => formatTime(t.end, true) },
    {
      title: '线程 ID',
      sort: (t) => t.thread,
      render: (t) => <span title={t.thread}>{t.thread.slice(-10)}</span>,
    },
    { title: '轮次 ID', sort: (t) => t.id, render: (t) => <span title={t.id}>{t.id.slice(-10)}</span> },
  ]
  cols.splice(4, 0, ...extra.slice(0, 2))
  cols.push(...extra.slice(2))
  if (!inside)
    cols.splice(1, 0, { title: '会话名称', render: (r) => <SessionName s={v.sessions.get(r.session)!} /> })
  return (
    <MetricTable
      storage={inside ? 'session' : 'turns'}
      defaults={cols.slice(0, inside ? 9 : 14).map((c) => c.title)}
      rows={v.rows}
      cols={cols}
      id={(r) => r.id}
      open={v.turn}
      limit={inside ? 8 : 14}
    />
  )
}
function RootTable({ v }: { v: View }) {
  const rows = Array.from(
    grouped(v.rows, (t) => t.root || t.id),
    ([id, items]) => {
      const root = items.find((t) => t.id === id)
      const entry = root || items[0]
      const childSum = sum(
        items.filter((t) => t.id !== id),
        v.now,
      )
      return { id, entry, root, childSum, ...sum(items, v.now) }
    },
  )
  return (
    <>
      <p className="scope-note">
        {tx('按根轮次合并同一任务的执行记录。仅计入筛选命中的轮次，点击可查看单轮和关联活动。')}
      </p>
      <MetricTable
        storage="roots"
        defaults={['任务开始', '根轮次 Token', '下属 Token', '合计 Token', '覆盖轮次', '累计耗时', '工具']}
        rows={rows}
        limit={8}
        id={(r) => r.id}
        open={(r) => v.turn(r.entry)}
        cols={[
          {
            title: '任务开始',
            sort: (r) => r.entry.start,
            render: (r) => (
              <div className="twolines">
                <strong>{recentTime(r.entry.start)}</strong>
                <small>{r.root ? turnNo(v.ord.get(r.id)) : tx('仅下属轮次')}</small>
              </div>
            ),
          },
          {
            title: '根轮次 Token',
            sort: (r) => r.root?.usage?.total,
            render: (r) => <Token n={r.root?.usage?.total} />,
          },
          {
            title: '下属 Token',
            sort: (r) => r.childSum.total,
            render: (r) => <Token n={r.childSum.known || !r.childSum.turns ? r.childSum.total : null} />,
          },
          {
            title: '合计 Token',
            sort: (r) => r.total,
            render: (r) => <Token n={r.known ? r.total : null} />,
          },
          { title: '覆盖轮次', sort: (r) => r.known, render: (r) => r.known + ' / ' + r.turns },
          { title: '累计耗时', sort: (r) => r.ms, render: (r) => duration(r.timed ? r.ms : null) },
          { title: '工具', sort: (r) => r.calls, render: (r) => r.calls },
          ...(
            [
              ['输入', 'input'],
              ['缓存读取', 'cached'],
              ['缓存写入', 'write'],
              ['输出', 'output'],
              ['推理输出', 'reasoning'],
            ] as const
          ).map(([title, k]) => ({
            title,
            render: (r: (typeof rows)[number]) => <Token n={r.covered[k] ? r[k] : null} />,
            sort: (r: (typeof rows)[number]) => (r.covered[k] ? r[k] : null),
          })),
          {
            title: '缓存命中率',
            sort: (r) => r.cache,
            render: (r) => (r.cache == null ? '—' : r.cache.toFixed(2) + '%'),
          },
          { title: '平均首 Token', sort: (r) => r.avgTTFT, render: (r) => duration(r.avgTTFT) },
          { title: '工具失败', sort: (r) => r.failed, render: (r) => r.failed },
        ]}
      />
    </>
  )
}
export function SessionPanel({ v, id }: { v: View; id: string }) {
  const [rollup, toggleRollup] = useState(false),
    [full, setFull] = useState(false),
    [scope, setScope] = useState(''),
    [thread, choose] = useState('')
  const s = v.sessions.get(id)!
  const rows = (full ? v.data.turns : v.rows).filter(
    (t) => t.session === id && (!scope || source(t) === scope) && (!thread || thread === t.thread),
  )
  const a = sum(rows, v.now)
  return (
    <>
      <div className="paneltitle">
        <SessionName s={s} />
        <button className="btn" onClick={() => v.branch(id)}>
          <GitBranch />
          {tx('查看分支')}
        </button>
      </div>
      <CopyId value={id} />
      <div className="paneltools">
        <div className="segments">
          <button className={full ? '' : 'active'} onClick={() => setFull(false)}>
            {tx('当前筛选')}
          </button>
          <button className={full ? 'active' : ''} onClick={() => setFull(true)}>
            {tx('完整会话')}
          </button>
        </div>
        <Select translateOptions label="全部来源" value={scope} change={setScope} options={sources} />
        <Select
          label="全部线程"
          value={thread}
          change={choose}
          options={Object.fromEntries(
            v.data.threads
              .filter((t) => t.session === id)
              .map((t) => [
                t.id,
                (t.agent || tx(s.id === t.id ? '主线程' : '线程')) + ' · ' + t.id.slice(-7),
              ]),
          )}
        />
      </div>
      <InfoTotal rows={rows} now={v.now} />
      <Stats
        pairs={[
          ['输入 Token', a.covered.input ? num(a.input) : '—'],
          [
            '缓存读取 / 写入',
            (a.covered.cached ? num(a.cached) : '—') + ' / ' + (a.covered.write ? num(a.write) : '—'),
          ],
          ['输出 Token', a.covered.output ? num(a.output) : '—'],
          ['推理输出', a.covered.reasoning ? num(a.reasoning) : '—'],
        ]}
      />
      <div className="paneltools">
        <div className="segments">
          <button className={rollup ? '' : 'active'} onClick={() => toggleRollup(false)}>
            {tx('逐轮查看')} · {rows.length}
          </button>
          <button className={rollup ? 'active' : ''} onClick={() => toggleRollup(true)}>
            {tx('根轮次汇总')} · {a.roots}
          </button>
        </div>
        <span className="sub">
          {count(a.known, '轮有用量', 'turn with usage', 'turns with usage')} ·{' '}
          {count(a.calls, '次工具调用', 'tool call')} · {count(a.threads, '个线程', 'thread')}
        </span>
      </div>
      {rollup ? (
        <RootTable key={[full, scope, thread].join()} v={{ ...v, rows }} />
      ) : (
        <Turns key={[full, scope, thread].join()} v={{ ...v, rows }} inside />
      )}
    </>
  )
}
export function Branches({
  v,
  selected,
  change,
}: {
  v: View
  selected: string
  change: (id: string) => void
}) {
  const [fold, setFold] = useState(new Set<string>())
  const [pick, setPick] = useState('')
  const byThread = grouped(v.rows, (t) => t.thread)
  const bySession = grouped(v.rows, (t) => t.session)
  const options = [...v.sessions.values()].sort(
    (a, b) => sum(bySession.get(b.id) || [], v.now).last - sum(bySession.get(a.id) || [], v.now).last,
  )
  const id = selected || options[0]?.id
  const threads = v.data.threads.filter((t) => t.session === id)
  const children = grouped(threads, (t) =>
    t.parent && v.threads.get(t.parent)?.session === id ? t.parent : 'root',
  )
  const seen = new Set<string>()
  const render = (t: Thread, depth: number): ReactNode => {
    if (seen.has(t.id)) return null
    seen.add(t.id)
    const rows = byThread.get(t.id) || [],
      s = sum(rows, v.now),
      kids = children.get(t.id) || [],
      closed = fold.has(t.id)
    const role = t.spawn ? '子 Agent' : t.parent ? '关联线程' : t.id === id ? '主线程' : '分叉线程'
    const active = t.id === pick
    return (
      <div key={t.id} className={'branch-node' + (depth ? ' descendant' : '')}>
        <div className={'branch-row' + (active ? ' selected' : '')}>
          {kids.length ? (
            <button
              className="icon"
              aria-label={tx(closed ? '展开子线程' : '折叠子线程')}
              onClick={() => {
                const f = new Set(fold)
                if (closed) f.delete(t.id)
                else f.add(t.id)
                setFold(f)
              }}
            >
              {closed ? <ChevronRight /> : <ChevronDown />}
            </button>
          ) : (
            <CornerDownRight className="sub" size={16} />
          )}
          <button className="branch-main" onClick={() => setPick(active ? '' : t.id)}>
            <span className={'square color' + (t.spawn ? 1 : t.parent ? 2 : 0)}>
              {t.spawn ? <Bot /> : t.parent ? <Link2 /> : <GitBranch />}
            </span>
            <span>
              <strong>
                {t.agent || tx(role)} {kids.length > 0 && '(' + kids.length + ')'}
              </strong>
              <small>
                {t.id.slice(-10)} {t.spawn ? '· ' + tx('子 Agent') : ''}
              </small>
            </span>
            <span>{count(rows.length, '轮', 'turn')}</span>
            <span>{s.known ? short(s.total) : '—'} Token</span>
            <span>{s.timed ? duration(s.ms) : '—'}</span>
            {rows.length ? (
              <Status value={latest(rows).status} />
            ) : (
              <span className="sub">{tx('无匹配轮次')}</span>
            )}
          </button>
        </div>
        {(active || t.fork) && (
          <div className="branch-note">
            {t.fork && (
              <button
                className="link"
                onClick={() => {
                  const target = v.threads.get(t.fork!)
                  if (target) {
                    change(target.session)
                    setPick(target.id)
                    setFold(new Set())
                    requestAnimationFrame(() =>
                      document.querySelector('.branch-row.selected')?.scrollIntoView({ block: 'center' }),
                    )
                  }
                }}
              >
                <GitFork />
                {tx('分叉自')} {t.fork.slice(-10)} <ArrowUpRight />
              </button>
            )}
            {active && (
              <>
                <CopyId value={t.id} />
                {rows.length > 0 && (
                  <button className="link" onClick={() => v.drill({ thread: t.id })}>
                    {tx('查看此线程的轮次')} <ChevronRight />
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {!closed && kids.map((c) => render(c, depth + 1))}
      </div>
    )
  }
  return (
    <section className="card branches">
      <div className="cardhead">
        <h2>{tx('会话分支')}</h2>
        <Select
          all={false}
          label="选择会话"
          value={id}
          change={(s) => {
            change(s)
            setPick('')
          }}
          options={Object.fromEntries(
            options.map((s) => [
              s.id,
              sessionLabel(s) + ' · ' + count(bySession.get(s.id)?.length ?? 0, '轮', 'turn'),
            ]),
          )}
        />
      </div>
      <div className="branch-caption">
        {count(threads.length, '个线程', 'thread')} ·{' '}
        {count(threads.filter((t) => t.fork).length, '个分叉', 'fork')} ·{' '}
        {count(threads.filter((t) => t.spawn).length, '个子 Agent', 'subagent')} ·{' '}
        {tr(
          '显示完整关系，指标只计算所选范围内的自身轮次。',
          'All threads are shown. Metrics count only matching turns in each thread.',
        )}
      </div>
      <div className="scroll">
        <div className="tree">{(children.get('root') || []).map((t) => render(t, 0))}</div>
      </div>
    </section>
  )
}
export function Tools({ v }: { v: View }) {
  const tools = toolsOf(v.rows)
  const peak = tools[0]?.count || 1
  return (
    <section className="card">
      <div className="cardhead">
        <h2>{tx('工具调用明细')}</h2>
        <span className="sub">{tx('点击行查看相关轮次，点击失败次数单独筛选')}</span>
      </div>
      <Table
        rows={tools}
        id={(r) => r.name}
        open={(r) => v.drill({ tool: r.name })}
        cols={[
          {
            title: '工具名称',
            render: (r) => {
              const Icon =
                r.name === 'commandExecution'
                  ? Terminal
                  : r.name === 'webSearch'
                    ? Globe
                    : r.name.includes('image')
                      ? Image
                      : r.name === 'fileChange'
                        ? FileCode2
                        : Command
              return (
                <span className="row">
                  <span className={'square color' + hash(r.name)}>
                    <Icon size={17} />
                  </span>
                  <b>{nameOf(r.name)}</b>
                </span>
              )
            },
            sort: (r) => r.name,
          },
          { title: '调用次数', sort: (r) => r.count, render: (r) => <Token n={r.count} max={peak} /> },
          {
            title: '失败次数',
            sort: (r) => r.failed,
            render: (r) =>
              r.failed ? (
                <button
                  className="link danger"
                  onClick={(e) => {
                    e.stopPropagation()
                    v.drill({ tool: r.name, failed: true })
                  }}
                >
                  {r.failed} <ArrowUpRight />
                </button>
              ) : (
                '0'
              ),
          },
          {
            title: '失败率',
            sort: (r) => r.failed / r.count,
            render: (r) => ((r.failed / r.count) * 100).toFixed(1) + '%',
          },
          { title: '有耗时记录', sort: (r) => r.timed, render: (r) => num(r.timed) },
          {
            title: '累计耗时',
            sort: (r) => (r.timed ? r.ms : null),
            render: (r) => duration(r.timed ? r.ms : null),
          },
          {
            title: '平均耗时',
            sort: (r) => (r.timed ? r.ms / r.timed : null),
            render: (r) => duration(r.timed ? r.ms / r.timed : null),
          },
        ]}
      />
    </section>
  )
}
export function Models({ v }: { v: View }) {
  const models = Array.from(
    grouped(v.rows, (t) => t.model || '未知模型'),
    ([name, rows]) => ({ name, ...sum(rows, v.now) }),
  )
  return (
    <section id="model-list" className="card">
      <div className="cardhead">
        <h2>{tx('模型用量对比')}</h2>
        <span className="sub">{tx('点击模型查看轮次')}</span>
      </div>
      <Table
        rows={models}
        id={(r) => r.name}
        initial={2}
        open={(r) => v.drill({ model: r.name })}
        cols={[
          {
            title: '模型',
            sort: (r) => r.name,
            render: (r) => (
              <span className="row">
                <Cpu size={17} />
                <b>{r.name === '未知模型' ? tx(r.name) : r.name}</b>
              </span>
            ),
          },
          { title: '轮次', sort: (r) => r.turns, render: (r) => num(r.turns) },
          ...(['total', 'input', 'cached', 'output', 'reasoning'] as const).map((k, i) => ({
            title: ['总 Token', '输入', '缓存读取', '输出', '推理输出'][i],
            sort: (r: (typeof models)[number]) => (r.covered[k] ? r[k] : null),
            render: (r: (typeof models)[number]) => (r.covered[k] ? num(r[k]) : '—'),
          })),
          {
            title: '缓存命中率',
            sort: (r) => r.cache,
            render: (r) => (r.cache == null ? '—' : r.cache.toFixed(2) + '%'),
          },
          { title: '平均首 Token', sort: (r) => r.avgTTFT, render: (r) => duration(r.avgTTFT) },
          { title: '累计耗时', sort: (r) => r.ms, render: (r) => duration(r.timed ? r.ms : null) },
        ]}
      />
    </section>
  )
}
