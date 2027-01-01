import { t as tx, tr, isEnglish, count, turnNo, subscribe, snapshot } from './i18n.ts'
import { Preferences } from './Preferences'
import { createRoot } from 'react-dom/client'
import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react'
import {
  LayoutDashboard,
  MessagesSquare,
  GitBranch,
  ChartNoAxesCombined,
  Database,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Download,
  ListTree,
  Menu,
  SlidersHorizontal,
  RefreshCw,
  Pause,
  Play,
  Wrench,
  CircleHelp,
  X,
  FileSpreadsheet,
  LoaderCircle,
  ArrowRight,
  Check,
} from 'lucide-react'
import {
  emptyFilter,
  buckets,
  day,
  rangeFor,
  periods,
  dateAt,
  matches,
  grouped,
  sum,
  toolsOf,
  num,
  csv,
  formatTime,
  sources,
  statuses,
  nameOf,
  sessionLabel,
  type Filter,
  type Snapshot,
  type Turn,
  type Range,
} from './data'
import { SearchBar, Select, Sheet, Stats } from './ui'
import { Kpis, Trend, ModelChart } from './charts'
import { Branches, InfoTotal, Models, SessionPanel, Sessions, Tools, Turns, type View } from './views'
import './style.css'
import { TurnDetail } from './detail'
import { GuideButton, GuidePanel } from './GuidePanel'
import './preferences.css'

const pages = {
  home: ['使用概览', LayoutDashboard],
  sessions: ['会话列表', MessagesSquare],
  turns: ['轮次明细', ListTree],
  branches: ['分支关系', GitBranch],
  tools: ['工具分析', Wrench],
  models: ['模型分析', ChartNoAxesCombined],
  about: ['数据与口径', Database],
} as const
type Page = keyof typeof pages
type Panel = { type: 'session' | 'turn'; id: string }
const options = (arr: string[]) =>
  Object.fromEntries([...new Set(arr)].sort().map((x) => [x, x === '未知模型' || x === '未分组' ? tx(x) : x]))
function Logo() {
  return (
    <div className="logo">
      <img src="/assets/tokenlens.svg" alt="" width="38" height="38" />
      <div>
        <span lang="en">
          Token<b>Lens</b>
        </span>
        {!isEnglish() && <small>透镜</small>}
      </div>
    </div>
  )
}
function useSnapshot() {
  const [data, set] = useState<Snapshot>(),
    [live, toggle] = useState(true),
    [error, fail] = useState(false),
    [busy, loading] = useState(false),
    [last, stamp] = useState(0)
  const tag = useRef(''),
    working = useRef(false)
  const refresh = useCallback(async () => {
    if (working.current) return
    working.current = true
    loading(true)
    try {
      const res = await fetch('/api/snapshot', {
        headers: { 'X-TokenLens': '1', ...(tag.current ? { 'If-None-Match': tag.current } : {}) },
        signal: AbortSignal.timeout(60000),
      })
      if (res.status !== 304) {
        if (!res.ok) throw Error()
        const snap: Snapshot = await res.json()
        set(snap)
        tag.current = res.headers.get('etag') || ''
      }
      stamp(Date.now())
      fail(false)
    } catch {
      fail(true)
    } finally {
      working.current = false
      loading(false)
    }
  }, [])
  useEffect(() => {
    if (!live) return
    refresh()
    const id = setInterval(refresh, 5000)
    return () => clearInterval(id)
  }, [live, refresh])
  return { data, live, toggle, error, busy, last, refresh }
}
function DatePicker({
  value,
  set,
  first,
  now,
}: {
  value: Range
  set: (r: Range) => void
  first: number
  now: number
}) {
  const [open, show] = useState(false),
    [draft, edit] = useState(value)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) show(false)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [])
  return (
    <div
      ref={ref}
      className="date"
      onKeyDown={(e) => {
        if (e.key === 'Escape') show(false)
      }}
    >
      <button
        className="btn"
        onClick={() => {
          edit(value)
          show(!open)
        }}
        aria-expanded={open}
        title={value.from + tr(' 至 ', ' to ') + value.to}
      >
        <CalendarDays />
        {value.preset === 'custom'
          ? value.from === value.to
            ? value.to
            : value.from.slice(5) + tr(' 至 ', ' to ') + value.to.slice(5)
          : tx(periods[value.preset])}
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="popover">
          {['1', '7', '30', 'all'].map((k) => (
            <button
              className="option"
              key={k}
              onClick={() => {
                set(rangeFor(k, first, now))
                show(false)
              }}
            >
              {tx(periods[k])}
              {value.preset === k && <Check size={16} />}
            </button>
          ))}
          <div className="dates">
            <span>{tx('自定义日期')}</span>
            {(['from', 'to'] as const).map((k) => (
              <input
                key={k}
                type="date"
                aria-label={tx(k === 'from' ? '开始日期' : '结束日期')}
                min={day(first)}
                max={day(now)}
                value={draft[k]}
                onChange={(e) => edit({ ...draft, [k]: e.target.value })}
              />
            ))}
            <button
              className="btn blue"
              disabled={
                !draft.from ||
                !draft.to ||
                draft.from > draft.to ||
                draft.to > day(now) ||
                draft.from < day(first)
              }
              onClick={() => {
                set({ ...draft, preset: 'custom' })
                show(false)
              }}
            >
              {tx('应用日期范围')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
function Filters({
  data,
  value,
  set,
  close,
}: {
  data: Snapshot
  value: Filter
  set: (f: Filter) => void
  close: () => void
}) {
  const [f, edit] = useState(value)
  const change = (field: keyof Filter) => (key: string) => edit({ ...f, [field]: key })
  return (
    <Sheet title={tx('筛选数据')} small close={close}>
      <div className="form">
        <label>
          {tx('项目')}
          <Select
            label="全部项目"
            options={options(data.sessions.map((s) => s.project))}
            value={f.project}
            change={change('project')}
          />
        </label>
        <label>
          {tx('模型')}
          <Select
            label="全部模型"
            options={options(data.turns.map((t) => t.model || '未知模型'))}
            value={f.model}
            change={change('model')}
          />
        </label>
        <label>
          {tx('轮次状态')}
          <Select
            translateOptions
            label="全部状态"
            options={Object.fromEntries(
              [...new Set(data.turns.map((t) => t.status))].map((s) => [s, statuses[s] || s]),
            )}
            value={f.status}
            change={change('status')}
          />
        </label>
        <label>
          {tx('触发来源')}
          <Select
            translateOptions
            label="全部来源"
            value={f.source}
            change={(s) =>
              edit({
                ...f,
                source: s,
                review: s === 'guardian_review' || f.review,
                children: s === 'child' || f.children,
              })
            }
            options={sources}
          />
        </label>
        <label>
          {tx('涉及工具')}
          <Select
            label="全部工具"
            value={f.tool}
            change={change('tool')}
            options={Object.fromEntries(toolsOf(data.turns).map((t) => [t.name, nameOf(t.name)]))}
          />
        </label>
        <div className="checks">
          {(
            [
              ['review', '包含自动审核'],
              ['children', '包含子任务'],
              ['failed', '仅工具有失败的轮次'],
            ] as const
          ).map(([k, name]) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={f[k]}
                onChange={(e) =>
                  edit({
                    ...f,
                    [k]: e.target.checked,
                    source:
                      (k === 'review' && f.source === 'guardian_review') ||
                      (k === 'children' && f.source === 'child')
                        ? ''
                        : f.source,
                  })
                }
              />
              {tx(name)}
            </label>
          ))}
        </div>
        <div className="actions">
          <button
            className="btn"
            onClick={() => {
              set(emptyFilter)
              close()
            }}
          >
            {tx('重置全部')}
          </button>
          <button
            className="btn blue"
            onClick={() => {
              set(f)
              close()
            }}
          >
            {tx('应用筛选')}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
function About({ v }: { v: View }) {
  const { data, rows } = v,
    a = sum(rows, v.now)
  return (
    <>
      <Stats
        pairs={[
          ['本地日志', num(data.files)],
          ['压缩日志', num(data.compressed)],
          ['全部会话', num(data.sessions.length)],
          ['全部线程', num(data.threads.length)],
        ]}
      />
      <p className="coverage">
        <b>{tx('当前范围')}</b>
        {count(a.turns, '个执行轮次', 'turn')} · {count(a.roots, '个根轮次', 'root turn')} ·{' '}
        {count(a.known, '轮有用量', 'turn with usage', 'turns with usage')} ·{' '}
        {count(
          rows.filter((t) => t.ttft != null).length,
          '轮有首 Token 延迟',
          'turn with TTFT',
          'turns with TTFT',
        )}
      </p>
      <GuidePanel />
    </>
  )
}
function App() {
  const preference = useSyncExternalStore(subscribe, snapshot)
  const { data, live, toggle, error, busy, last, refresh } = useSnapshot()
  const [now, tick] = useState(Date.now),
    [page, go] = useState<Page>('home'),
    [filter, set] = useState(emptyFilter)
  const [range, dates] = useState<Range>({ preset: '30', from: '', to: '' }),
    [popup, pop] = useState(''),
    [nav, showNav] = useState(false)
  const [panels, stack] = useState<Panel[]>([]),
    [selected, choose] = useState('')
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    document.title = tr('TokenLens（透镜）', 'TokenLens') + ' · ' + tx(pages[page][0])
  }, [page, preference])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page])
  function navigate(p: Page) {
    go(p)
    showNav(false)
    stack([])
  }
  if (!data)
    return (
      <main className="loading">
        <Logo />
        <Preferences />
        {error ? (
          <>
            <p>{tx('暂时无法读取本机数据，请检查本地服务与数据库权限。')}</p>
            <button className="btn blue" onClick={refresh}>
              {tx('重新连接')}
            </button>
          </>
        ) : (
          <>
            <LoaderCircle className="spin" />
            <p>{tx('正在索引本机日志和会话记录…')}</p>
          </>
        )}
      </main>
    )
  const first = data.turns[0]?.start || now
  const r = range.preset === 'custom' ? range : rangeFor(range.preset, first, now)
  const start = dateAt(r.from),
    end = dateAt(r.to, 1)
  const prev = dateAt(r.from, -Math.round((end - start) / 86400000))
  const sessions = new Map(data.sessions.map((s) => [s.id, s]))
  const threads = new Map(data.threads.map((s) => [s.id, s]))
  const ord = new Map<string, number>()
  grouped(data.turns, (t) => t.session).forEach((items) => items.forEach((t, i) => ord.set(t.id, i + 1)))
  const matched = data.turns.filter((t) => matches(t, sessions.get(t.session)!, filter))
  const rows = matched.filter((t) => t.start >= start && t.start < end)
  const prior =
    range.preset === 'all' || prev < dateAt(day(first))
      ? null
      : matched.filter((t) => t.start >= prev && t.start < start)
  const series = page === 'home' || page === 'models' ? buckets(rows, start, end, r.from === r.to, now) : []

  const push = (item: Panel) =>
    stack((prev) => {
      const i = prev.findIndex((p) => p.type === item.type && p.id === item.id)
      return i === -1 ? [...prev, item] : prev.slice(0, i + 1)
    })
  const v: View = {
    data,
    rows,
    now,
    sessions,
    threads,
    ord,
    session: (id) => push({ type: 'session', id }),
    turn: (t) => push({ type: 'turn', id: t.id }),
    branch: (id) => {
      choose(id)
      navigate('branches')
    },
    drill: (f) => {
      set({ ...filter, ...f })
      navigate('turns')
    },
  }

  const filters: Partial<Record<keyof Filter, string>> = {
    project: filter.project === '未分组' ? tx(filter.project) : filter.project,
    model: filter.model === '未知模型' ? tx(filter.model) : filter.model,
    status: statuses[filter.status],
    source: sources[filter.source],
    review: !filter.review ? '排除审核' : '',
    children: !filter.children ? '排除子任务' : '',
    failed: filter.failed ? '工具失败' : '',
    tool: filter.tool ? nameOf(filter.tool) : '',
    thread: filter.thread ? tx('线程') + ' ' + filter.thread.slice(-8) : '',
    query: filter.query,
  }
  const applied = Object.entries(filters).filter((x) => x[1])
  const showSearch = ['sessions', 'turns'].includes(page)
  const query = <SearchBar value={filter.query} onChange={(query) => set({ ...filter, query })} />
  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv(rows, now)], { type: 'text/csv;charset=utf-8' }))
    a.download = 'TokenLens-' + r.from + '_' + r.to + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    pop('')
  }
  const drillDay = (d: string) => {
    dates({ preset: 'custom', from: d, to: d })
    navigate('turns')
  }
  const scopeKey = JSON.stringify([r, filter])
  return (
    <div className="app">
      {nav && <button aria-label={tx('收起菜单')} className="scrim" onClick={() => showNav(false)} />}
      <aside className={nav ? 'open' : ''}>
        <Logo />
        <nav>
          {(Object.keys(pages) as Page[]).map((k) => {
            const [text, Icon] = pages[k]
            return (
              <div key={k} className={'navitem ' + k}>
                {k === 'home' ? (
                  <label>{tx('工作台')}</label>
                ) : k === 'tools' ? (
                  <label>{tx('深入分析')}</label>
                ) : null}
                <button className={page === k ? 'selected' : ''} onClick={() => navigate(k)}>
                  <Icon />
                  {tx(text)}
                </button>
              </div>
            )
          })}
        </nav>
        <div className="sync">
          <div>
            <i className={error ? 'red' : live ? 'green' : 'grey'} />
            {tx(error ? '连接中断' : live ? '实时同步中' : '已暂停同步')}
            <button
              className="icon"
              aria-label={tx(live ? '暂停同步' : '恢复同步')}
              onClick={() => toggle(!live)}
            >
              {live ? <Pause /> : <Play />}
            </button>
          </div>
          <small>
            {tx('上次更新')} {formatTime(last)}
          </small>
        </div>
      </aside>
      <main className="main">
        <div className="container">
          <header className="top">
            <div className="row">
              <button className="icon hamburger" aria-label={tx('展开菜单')} onClick={() => showNav(true)}>
                <Menu />
              </button>
              <h1>{tx(pages[page][0])}</h1>
              <GuideButton topic={pages[page][0]} />
              <button
                title={tx('立即刷新')}
                aria-label={tx('立即刷新')}
                className="icon refresh"
                disabled={busy}
                onClick={refresh}
              >
                <RefreshCw className={busy ? 'spin' : ''} />
              </button>
              <Preferences />
            </div>
            <div className="actions">
              <DatePicker first={first} now={now} value={r} set={dates} />
              <button className="btn" onClick={() => pop('filter')}>
                <SlidersHorizontal />
                {tx('筛选')}
                {applied.length > 0 ? ' (' + applied.length + ')' : ''}
              </button>
              <button
                className="btn blue"
                aria-label={tx('导出数据')}
                disabled={!rows.length}
                onClick={() => pop('export')}
              >
                <Download />
                {tx('导出')}
                <span>{tr('数据', ' data')}</span>
              </button>
            </div>
          </header>
          {error && (
            <div role="alert" className="warning">
              {tx('同步失败，已保留上次成功读取的结果。')}
              <button className="link" onClick={refresh}>
                {tx('重试')}
              </button>
            </div>
          )}
          {data.warnings.map((w) => (
            <div key={w} className="warning">
              {tx(w)}
            </div>
          ))}
          {applied.length > 0 && (
            <div className="chips">
              {applied.map(([k, val]) => (
                <button key={k} onClick={() => set({ ...filter, [k]: emptyFilter[k as keyof Filter] })}>
                  {['status', 'source', 'review', 'children', 'failed'].includes(k) ? tx(val!) : val}
                  <X size={13} />
                </button>
              ))}
              <button className="link" onClick={() => set(emptyFilter)}>
                {tx('全部清除')}
              </button>
            </div>
          )}
          {!rows.length && !['branches', 'about'].includes(page) && (
            <div className="card empty">
              {tx('没有匹配的轮次，请调整日期或筛选条件。')}
              <button
                className="link"
                onClick={() => {
                  set(emptyFilter)
                  dates(rangeFor('all', first, now))
                }}
              >
                {tx('查看全部时间与会话')}
              </button>
            </div>
          )}
          {page === 'home' && (
            <>
              <Kpis rows={rows} prior={prior} series={series} now={now} />
              <div className="charts">
                <Trend {...{ series, rows, now, start, end }} onDay={drillDay} />
                <ModelChart
                  rows={rows}
                  choose={(model) => (model ? v.drill({ model }) : navigate('models'))}
                />
              </div>
              <section className="card recent">
                <div className="cardhead">
                  <h2>{tx('最近会话')}</h2>
                  <div className="row">
                    {query}
                    <button className="link" onClick={() => navigate('sessions')}>
                      {tx('查看全部')} <ArrowRight />
                    </button>
                  </div>
                </div>
                <Sessions v={v} compact />
              </section>
            </>
          )}
          {showSearch && (
            <>
              <InfoTotal rows={rows} now={now} />
              <section className="card">
                <div className="cardhead">
                  <h2>
                    {tx(page === 'turns' ? '执行轮次' : '活跃会话')}{' '}
                    <small>{page === 'turns' ? rows.length : sum(rows, now).sessions}</small>
                  </h2>
                  {query}
                </div>
                {page === 'turns' ? <Turns key={scopeKey} v={v} /> : <Sessions key={scopeKey} v={v} />}
              </section>
            </>
          )}
          {page === 'branches' && <Branches v={v} selected={selected} change={choose} />}
          {page === 'tools' && (
            <>
              <ToolStats rows={rows} />
              <Tools key={scopeKey} v={v} />
            </>
          )}
          {page === 'models' && (
            <>
              <div className="charts">
                <Trend {...{ series, rows, now, start, end }} onDay={drillDay} />
                <ModelChart
                  rows={rows}
                  choose={(model) =>
                    model ? v.drill({ model }) : document.getElementById('model-list')?.scrollIntoView()
                  }
                />
              </div>
              <Models key={scopeKey} v={v} />
            </>
          )}
          {page === 'about' && <About v={v} />}
          <footer className="bottom">
            <span>
              {r.from}
              {tr(' 至 ', ' to ')}
              {r.to} · {count(rows.length, '个轮次', 'turn')}
            </span>
            <button className="link" onClick={() => navigate('about')}>
              <CircleHelp />
              {tx('统计口径')}
            </button>
          </footer>
        </div>
      </main>
      {popup === 'filter' && <Filters data={data} value={filter} set={set} close={() => pop('')} />}
      {popup === 'export' && (
        <Sheet title={tx('导出轮次数据')} small close={() => pop('')}>
          <div className="export">
            <FileSpreadsheet />
            <div>
              <b>{count(rows.length, '轮', 'turn')} · CSV</b>
              <p>
                {r.from}
                {tr(' 至 ', ' to ')}
                {r.to}
                {tr(
                  '，包含当前筛选范围内所有匹配轮次。',
                  '. Includes all turns matching the current filters.',
                )}
              </p>
            </div>
          </div>
          <p className="sub">
            {tx('文件含原始会话和轮次 ID、时间、模型、Token、工具统计，不含会话标题和消息正文。')}
          </p>
          <div className="actions">
            <button className="btn" onClick={() => pop('')}>
              {tx('取消')}
            </button>
            <button className="btn blue" onClick={download}>
              {tx('下载 CSV')}
            </button>
          </div>
        </Sheet>
      )}
      {panels.map((p, i) => {
        const t = p.type === 'turn' ? data.turns.find((t) => t.id === p.id) : null
        if (i !== panels.length - 1 && p.type === 'turn') return null
        return (
          <Sheet
            key={p.id + '-' + i}
            headerAction={
              <>
                <GuideButton topic={t ? '轮次详情' : '会话详情'} />
                <Preferences />
              </>
            }
            title={t ? tx('轮次详情') + ' · ' + turnNo(ord.get(t.id)) : tx('会话详情')}
            close={() => stack([])}
            back={i ? () => stack((prev) => prev.slice(0, -1)) : undefined}
          >
            {t ? (
              <>
                <button className="link titlelink" onClick={() => v.session(t.session)}>
                  {sessions.has(t.session) && sessionLabel(sessions.get(t.session)!)} <ChevronRight />
                </button>
                <TurnDetail turn={t} all={data.turns} now={now} revision={data.revision} jump={v.turn} />
              </>
            ) : sessions.has(p.id) ? (
              <SessionPanel v={v} id={p.id} />
            ) : (
              <p>{tx('数据已变更，当前记录不可用。')}</p>
            )}
          </Sheet>
        )
      })}
    </div>
  )
}
function ToolStats({ rows }: { rows: Turn[] }) {
  const tools = toolsOf(rows),
    s = sum(rows, 0)
  return (
    <Stats
      pairs={[
        ['工具调用', num(s.calls)],
        ['工具种类', num(tools.length)],
        ['执行失败', num(s.failed)],
        ['失败率', s.calls ? ((s.failed / s.calls) * 100).toFixed(2) + '%' : '—'],
      ]}
    />
  )
}
createRoot(document.getElementById('root')!).render(<App />)
