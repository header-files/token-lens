import { tr, t, isEnglish } from './i18n'
import { ItemContent, RequestDetail } from './inspection'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Clock3,
  FilePenLine,
  GitBranch,
  Globe,
  Image,
  MessageSquare,
  Terminal,
  Wrench,
} from 'lucide-react'
import {
  duration,
  formatTime,
  nameOf,
  num,
  runMs,
  source,
  sources,
  sum,
  type Activity,
  type Detail,
  type Turn,
} from './data'
import { CopyId, Pager, Select, Stats, Status, Table } from './ui'
import './detail.css'

type Props = { turn: Turn; all: Turn[]; now: number; revision: number; jump: (t: Turn) => void }
const ms = (n: number | null) => (n == null ? '—' : num(n) + ' ms')
const fail = (item: Activity) =>
  item.status === 'failed' || item.status === 'error' || (item.exit != null && item.exit !== 0)

type ReadProps = { turn: Turn; revision: number }
function ActivityRow({ item, turn, revision }: { item: Activity } & ReadProps) {
  const [expanded, setExpanded] = useState(false)
  const Icon =
    (
      {
        commandExecution: Terminal,
        fileChange: FilePenLine,
        webSearch: Globe,
        imageView: Image,
        imageGeneration: Image,
        subAgentActivity: GitBranch,
      } as Record<string, typeof Terminal>
    )[item.type] || (item.name ? Wrench : MessageSquare)
  return (
    <details
      onToggle={(e) => setExpanded(e.currentTarget.open)}
      className={'td-event' + (fail(item) ? ' td-failed' : '')}
    >
      <summary>
        <time>{formatTime(item.start, false, true)}</time>
        <span className="td-point">
          <Icon size={14} />
        </span>
        <span className="td-event-label">
          <b>{nameOf(item.name || item.type)}</b>
          {item.summary && (
            <small>
              {isEnglish()
                ? item.summary
                    .split(' · ')
                    .map((part) => t(part))
                    .join(' · ')
                : item.summary}
            </small>
          )}
        </span>
        {item.status ? <Status value={item.status} /> : fail(item) ? <Status value="failed" /> : <span />}
        <span className="td-event-time">{duration(item.ms)}</span>
        <ChevronDown className="td-arrow" size={14} />
      </summary>
      <div className="td-event-info">
        <span>
          {t('开始')}　{formatTime(item.start, true, true)}
        </span>
        <span>
          {t('结束')}　{formatTime(item.end, true, true)}
        </span>
        {item.name && (
          <span>
            {t('工具耗时')}　{ms(item.ms)}
          </span>
        )}
        {item.exit != null && (
          <span>
            {t('退出码')}　{item.exit}
          </span>
        )}
        <span>
          {t('类型')}　{item.type}
        </span>
        {item.name && (
          <span>
            {tr('工具', 'Tool')}　{item.name}
          </span>
        )}
        {expanded && <ItemContent item={item} turn={turn} revision={revision} />}
      </div>
    </details>
  )
}

function ActivityList({ items, turn, revision }: { items: Activity[] } & ReadProps) {
  const [tools, setTools] = useState(false),
    [failed, setFailed] = useState(false)
  const [kind, setKind] = useState(''),
    [reverse, setReverse] = useState(false),
    [page, setPage] = useState(0)
  const limit = 20
  const matching = items
    .map((item, i) => ({ item, i }))
    .filter(
      ({ item }) =>
        (!tools || item.name) && (!failed || fail(item)) && (!kind || (item.name || item.type) === kind),
    )
  const options = Object.fromEntries(
    items.filter((v) => !tools || v.name).map((v) => [v.name || v.type, nameOf(v.name || v.type)]),
  )
  if (reverse) matching.reverse()
  const current = Math.max(0, Math.min(page, Math.ceil(matching.length / limit) - 1))
  return (
    <>
      <div className="td-filter">
        <Select
          label="全部类型"
          value={kind}
          options={options}
          change={(k) => {
            setKind(k)
            setPage(0)
          }}
        />
        <label>
          <input
            type="checkbox"
            checked={tools}
            onChange={(e) => {
              setTools(e.target.checked)
              setKind('')
              setPage(0)
            }}
          />
          {t('只看工具')}
        </label>
        <label>
          <input
            type="checkbox"
            checked={failed}
            onChange={(e) => {
              setFailed(e.target.checked)
              setPage(0)
            }}
          />
          {t('只看失败')}
        </label>
        <button
          onClick={() => {
            setReverse(!reverse)
            setPage(0)
          }}
        >
          <ArrowDownUp size={14} />
          {t(reverse ? '最新在前' : '最早在前')}
        </button>
      </div>
      <div className="td-note">
        {tr(
          '展开查看消息、命令参数与返回结果。内容仅在本机按需读取，已做基础脱敏，长内容会截断。',
          'Expand an activity to read messages, command arguments and results locally. Basic redaction applies, and long entries are truncated.',
        )}
      </div>
      {matching.slice(current * limit, (current + 1) * limit).map(({ item, i }) => (
        <ActivityRow item={item} turn={turn} revision={revision} key={item.ordinal} />
      ))}
      {!matching.length && (
        <div className="td-empty">
          {items.length
            ? tr('没有符合条件的活动', 'No matching activities')
            : tr('本轮尚无活动记录', 'No activities recorded for this turn yet')}
        </div>
      )}
      <Pager page={current} total={matching.length} limit={limit} set={setPage} />
    </>
  )
}

function Responses({ detail, turn, revision }: { detail: Detail } & ReadProps) {
  const [choice, choose] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const index = detail.responses.findIndex((r) => r.id === choice)
  const entry = detail.responses[index]
  const open = (id: string) => {
    choose((prev) => (prev === id ? '' : id))
    if (choice !== id) requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'start' }))
  }
  const rows = detail.responses
  const total = rows.reduce((acc, r) => acc + r.usage.total, 0)
  const known = !!rows.length && turn.usage?.total != null
  const matches = known && total === turn.usage?.total
  return (
    <>
      <div className={'td-check' + (matches ? ' td-good' : known ? ' td-warn' : '')}>
        {matches ? <CheckCircle2 size={16} /> : <CircleAlert size={16} />}
        <span>
          {rows.length
            ? tr('响应合计 ' + num(total) + ' Token', num(total) + ' tokens across responses')
            : tr('暂无逐响应记录', 'No individual responses recorded')}{' '}
          ·{' '}
          {matches
            ? tr('与本轮总量一致', 'Matches the turn total')
            : known
              ? tr(
                  '与本轮记录不一致，统计以轮次用量为准',
                  'Totals differ. The dashboard uses the recorded turn total.',
                )
              : tr('无法核对本轮总量', 'Unable to verify the turn total')}
        </span>
      </div>
      {rows.length > 0 && (
        <p className="td-note">
          {tr(
            '点击任一响应，查看对应参数、新增输入、助手输出和工具调用。记录时间取自用量日志。',
            'Select a response to see its settings, new input, assistant output and tool calls. Timestamps come from the usage log.',
          )}
        </p>
      )}
      <div ref={ref}>
        {entry && (
          <RequestDetail
            key={entry.id}
            turn={turn}
            entry={entry}
            index={index}
            revision={revision}
            close={() => choose('')}
          />
        )}
      </div>
      {rows.length > 0 && (
        <Table
          open={(r) => open(r.id)}
          rows={rows}
          id={(r) => r.id}
          cols={[
            {
              title: '请求 / 响应',
              render: (r) => (
                <span className="inspect-link">
                  <ChevronRight size={14} />
                  {tr(`第 ${rows.indexOf(r) + 1} 次`, `#${rows.indexOf(r) + 1}`)}
                </span>
              ),
            },
            {
              title: '时间',
              sort: (r) => r.time,
              render: (r) => <time title={formatTime(r.time, true, true)}>{formatTime(r.time)}</time>,
            },
            { title: '总量', sort: (r) => r.usage.total, render: (r) => <b>{num(r.usage.total)}</b> },
            { title: '输入', sort: (r) => r.usage.input, render: (r) => num(r.usage.input) },
            { title: '缓存读', sort: (r) => r.usage.cached, render: (r) => num(r.usage.cached) },
            { title: '缓存写', sort: (r) => r.usage.write, render: (r) => num(r.usage.write) },
            { title: '输出', sort: (r) => r.usage.output, render: (r) => num(r.usage.output) },
            { title: '推理', sort: (r) => r.usage.reasoning, render: (r) => num(r.usage.reasoning) },
          ]}
        />
      )}
    </>
  )
}

function Relationships({ turn, all, now, jump }: Props) {
  const byId = new Map(all.map((t) => [t.id, t]))
  const linked = new Map<string, string>()
  if (turn.root && turn.root !== turn.id) linked.set(turn.root, '根轮次')
  if (turn.parent && turn.parent !== turn.id)
    linked.set(turn.parent, turn.parent === turn.root ? '上级 · 根轮次' : '上级轮次')
  const descendants = new Set([turn.id])
  // Walk actual parent links. Also retain root-linked tasks if an intermediate parent is missing.
  for (const t of all) if (t.root === turn.id) descendants.add(t.id)
  let previous = 0
  while (previous !== descendants.size) {
    previous = descendants.size
    for (const t of all) if (t.parent && descendants.has(t.parent)) descendants.add(t.id)
  }
  for (const t of all)
    if (t.id !== turn.id && descendants.has(t.id))
      linked.set(t.id, t.parent === turn.id ? '直接下级' : '下属轮次')
  const summary = sum(
    all.filter((t) => descendants.has(t.id)),
    now,
  )
  const rows = Array.from(linked, ([id, relation]) => ({ id, relation, row: byId.get(id) }))
  return (
    <>
      <div className="td-note">
        {tr(
          `全历史范围内，本轮及下属共 ${summary.turns} 轮，已记录 ${summary.known ? num(summary.total) : '—'} Token，覆盖 ${summary.known} 轮。点击相关轮次可跳转。`,
          `Across all dates, this turn and its descendants used ${summary.known ? num(summary.total) : '—'} tokens. Usage is available for ${summary.known} of ${summary.turns} ${summary.turns === 1 ? 'turn' : 'turns'}.`,
        )}
      </div>
      {rows.map(({ id, row, relation }) => (
        <button key={id} className="td-relation" disabled={!row} onClick={() => row && jump(row)}>
          <span>{t(relation)}</span>
          <span>
            {row ? formatTime(row.start, true) : t('记录缺失')}
            <small>
              {row ? t(sources[source(row)] || source(row)) : ''} · {id.slice(-8)}
            </small>
          </span>
          {row && <Status value={row.status} />}
          <b>
            {num(row?.usage?.total)} {tr('Token', 'tokens')}
          </b>
          {row && <ChevronRight size={16} />}
        </button>
      ))}
      {!rows.length && <div className="td-empty">{tr('没有关联轮次', 'No related turns')}</div>}
    </>
  )
}

function DetailPanel(props: Props) {
  const { turn, now, revision } = props
  const [detail, setDetail] = useState<Detail | null>(null)
  const [error, setError] = useState(false),
    [retry, setRetry] = useState(0),
    [tab, setTab] = useState(0)
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    top.current?.closest('.sheet-body')?.scrollTo(0, 0)
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/turn/' + encodeURIComponent(turn.id), {
      headers: { 'X-TokenLens': '1' },
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw new Error()
        const d: Detail = await r.json()
        if (!controller.signal.aborted) {
          setDetail(d)
          setError(false)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
    return () => controller.abort()
  }, [revision, turn.id, retry])
  const u = turn.usage,
    elapsed = runMs(turn, now)
  const calls = turn.tools.reduce((n, a) => n + a.count, 0),
    fails = turn.tools.reduce((n, a) => n + a.failed, 0)
  const tabs = [
    tr('活动时间线', 'Activity timeline') + ' · ' + num(turn.items),
    tr('请求与响应', 'Requests and responses') + ' · ' + num(turn.responses),
    tr('关联轮次', 'Related turns'),
  ]
  return (
    <div className="td-panel" ref={top}>
      <div className="td-meta">
        <Status value={turn.status} />
        <span>{t(sources[source(turn)] || source(turn))}</span>
        <b>{turn.model || t('未知模型')}</b>
        <span>
          {t('推理强度')} {turn.effort || '—'}
        </span>
        <CopyId value={turn.id} label={tr('轮次', 'Turn') + ' ' + turn.id.slice(-8)} />
      </div>
      <div className="td-dates">
        <Clock3 size={14} />
        {formatTime(turn.start, true)}  →  
        {turn.status === 'inProgress' ? tr('执行中', 'Running') : formatTime(turn.end, true)}
      </div>
      <Stats
        pairs={[
          ['本轮 Token', num(u?.total)],
          [turn.status === 'inProgress' ? '已运行' : '本轮耗时', duration(elapsed)],
          ['首 Token 延迟', duration(turn.ttft)],
          [
            '工具调用',
            <>
              {num(calls)}
              {fails > 0 && (
                <small className="td-errors">
                  {' '}
                  {fails} {tr('失败', 'failed')}
                </small>
              )}
            </>,
          ],
        ]}
      />
      <div className="td-usage">
        <div>
          <span>{t('输入')}</span>
          <b>{num(u?.input)}</b>
        </div>
        <div>
          <span>{t('缓存读取')}</span>
          <b>{num(u?.cached)}</b>
        </div>
        <div>
          <span>{t('缓存写入')}</span>
          <b>{num(u?.write)}</b>
        </div>
        <div>
          <span>{t('输出')}</span>
          <b>{num(u?.output)}</b>
        </div>
        <div>
          <span>{t('推理输出')}</span>
          <b>{num(u?.reasoning)}</b>
        </div>
      </div>
      {u && u.total > 0 && u.cached != null && u.input != null && u.output != null && (
        <div className="td-bar" aria-hidden="true">
          <i
            title={t('非缓存输入') + ' ' + num(u.input - u.cached)}
            style={{ flex: Math.max(0, u.input - u.cached) }}
          />
          <i title={t('缓存读取') + ' ' + num(u.cached)} style={{ flex: u.cached }} />
          <i title={t('输出') + ' ' + num(u.output)} style={{ flex: u.output }} />
        </div>
      )}
      <div className="td-note">
        {u
          ? tr(
              '输入包含缓存读取，输出包含推理输出。',
              'Input includes cache reads. Output includes reasoning tokens. ',
            )
          : tr('本轮未记录 Token 用量。', 'No token usage recorded for this turn.')}
        {u && u.input != null && u.input > 0 && u.cached != null
          ? tr(
              `缓存命中率 ${((100 * u.cached) / u.input).toFixed(2)}%，非缓存输入 ${num(u.input - u.cached)}。`,
              `Cache hit rate ${((100 * u.cached) / u.input).toFixed(2)}% · ${num(u.input - u.cached)} uncached input tokens`,
            )
          : ''}
      </div>
      <details className="td-more">
        <summary>
          {t('精确耗时与标识')} <ChevronDown className="td-arrow" size={14} />
        </summary>
        <div>
          {t('耗时')}　{ms(elapsed)}
          {turn.status === 'inProgress' ? tr('（估算）', ' (estimated)') : ''}　 · 　{t('首 Token 延迟')}　
          {ms(turn.ttft)}
        </div>
        <div>
          {t('触发方式')}　{turn.trigger || '—'}
          {turn.thread !== turn.projection && tr('　·　双 ID 历史记录', ' · Dual-ID history')}
        </div>
        {(
          [
            ['轮次', turn.id],
            ['会话', turn.session],
            ['线程', turn.thread],
            ['日志投影', turn.projection],
            ['根轮次', turn.root],
            ['上级轮次', turn.parent],
          ] as const
        ).map(([key, value]) => (
          <div key={key}>
            <span>{key === '轮次' ? tr('轮次', 'Turn') : t(key)}</span>
            {value ? <CopyId value={value} /> : '—'}
          </div>
        ))}
      </details>
      <div className="td-tabs">
        {tabs.map((name, i) => (
          <button key={i} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {i === 0 ? <Clock3 size={16} /> : i === 1 ? <MessageSquare size={16} /> : <GitBranch size={16} />}
            {name}
          </button>
        ))}
      </div>
      {error && tab !== 2 && (
        <div className="td-check td-warn" role="alert">
          {detail
            ? tr('同步失败，当前显示上次的详情。', 'Sync failed. Showing the last available details.')
            : tr('详情读取失败。', 'Could not load details.')}
          <button
            onClick={() => {
              setError(false)
              setRetry(retry + 1)
            }}
          >
            {t('重试')}
          </button>
        </div>
      )}
      {detail ? (
        <>
          <div hidden={tab !== 0}>
            <ActivityList items={detail.items} turn={turn} revision={revision} />
          </div>
          <div hidden={tab !== 1}>
            <Responses turn={turn} detail={detail} revision={revision} />
          </div>
        </>
      ) : (
        !error &&
        tab !== 2 && (
          <div className="td-empty" role="status">
            {tr('正在读取本轮活动…', 'Loading turn activity…')}
          </div>
        )
      )}
      {tab === 2 && <Relationships {...props} />}
    </div>
  )
}

export function TurnDetail(props: Props) {
  return <DetailPanel key={props.turn.id} {...props} />
}
