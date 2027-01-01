import { t as tx, tr, count } from './i18n.ts'
import { useId, useState } from 'react'
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  ChevronDown,
  Coins,
  MessagesSquare,
  Workflow,
} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { buckets, day, duration, grouped, num, short, sum, type Turn } from './data'
const modelLabel = (name: string) => (name === '未知模型' || name === '其他模型' ? tx(name) : name)
const palette = Array.from({ length: 6 }, (_, i) => 'var(--series-' + (i + 1) + ')')
function Spark({ values }: { values: number[] }) {
  const id = useId(),
    max = Math.max(...values, 1)
  const points = values.map((v, i) => [(i * 108) / Math.max(values.length - 1, 1), 35 - (31 * v) / max])
  const line = points
    .map(([x, y], i) => {
      if (!i) return 'M0 ' + y
      const [px, py] = points[i - 1],
        mid = (px + x) / 2
      return 'C' + mid + ' ' + py + ' ' + mid + ' ' + y + ' ' + x + ' ' + y
    })
    .join(' ')
  return (
    <svg className="spark" viewBox="0 0 108 40" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".24" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={line + ' L108 40 L0 40Z'} fill={'url(#' + id + ')'} />
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
type Bucket = ReturnType<typeof buckets>[number]
export function Kpis({
  rows,
  prior,
  series,
  now,
}: {
  rows: Turn[]
  prior: Turn[] | null
  series: Bucket[]
  now: number
}) {
  const total = sum(rows, now),
    prev = prior ? sum(prior, now) : null
  return (
    <div className="kpis">
      {(
        [
          ['总 Token 消耗', 'total', Coins],
          ['活跃会话', 'sessions', MessagesSquare],
          ['对话轮次', 'turns', Activity],
          ['工具调用', 'calls', Workflow],
        ] as const
      ).map(([title, k, Icon], i) => {
        const val = total[k],
          base = prev?.[k],
          pct = base ? (val / base - 1) * 100 : null
        const unknown = k === 'total' && !total.known
        return (
          <section key={k} className={'card kpi color' + i}>
            <div>
              <span className="square">
                <Icon size={18} />
              </span>
              {tx(title)}
            </div>
            <strong title={unknown ? tx('没有用量记录') : num(val)}>
              {unknown ? '—' : k === 'total' ? short(val) : num(val)}
            </strong>
            <footer>
              {pct != null && !unknown ? (
                <>
                  <span className={pct >= 0 ? 'increase' : 'decrease'}>
                    {pct >= 0 ? <ArrowUpRight /> : <ArrowDownRight />}
                    {Math.abs(pct).toFixed(1)}%
                  </span>
                  {tx('较上期')}
                </>
              ) : (
                [
                  tr('有用量记录 ' + num(total.known) + ' 轮', num(total.known) + ' with usage'),
                  count(total.threads, '个线程', 'thread'),
                  count(total.roots, '个根轮次', 'root turn'),
                  count(total.failed, '次失败', 'failure'),
                ][i]
              )}
            </footer>
            <Spark values={series.map((b) => b[k])} />
          </section>
        )
      })}
    </div>
  )
}
type Metric = 'total' | 'input' | 'output' | 'cached' | 'ms' | 'calls' | 'turns'
const options: Record<Metric, string> = {
  total: 'Token 总量',
  input: '输入 Token',
  output: '输出 Token',
  cached: '缓存读取',
  ms: '累计耗时',
  calls: '工具调用',
  turns: '轮次',
}
function Tip({ active, payload, metric }: { active?: boolean; payload?: any[]; metric: Metric }) {
  const b = payload?.[0]?.payload as Bucket | undefined
  if (!active || !b) return null
  return (
    <div className="tip">
      <b>{b.label}</b>
      <div>
        {tx(options[metric])}
        <strong>
          {metric === 'ms'
            ? duration(b.timed || !b.turns ? b.ms : null)
            : metric in b.covered && b.turns && !b.covered[metric as keyof typeof b.covered]
              ? tx('未记录')
              : num(b[metric])}
        </strong>
      </div>
      <div>
        {tx('输入 / 输出')}
        <span>
          {short(b.covered.input ? b.input : null)} / {short(b.covered.output ? b.output : null)}
        </span>
      </div>
      <div>
        {tx('缓存命中率')}
        <span>{b.cache == null ? '—' : b.cache.toFixed(1) + '%'}</span>
      </div>
      <div>
        {tx('会话 / 轮次')}
        <span>
          {b.sessions} / {b.turns}
        </span>
      </div>
    </div>
  )
}
export function Trend({
  series,
  rows,
  now,
  start,
  end,
  onDay,
}: {
  series: Bucket[]
  rows: Turn[]
  now: number
  start: number
  end: number
  onDay: (v: string) => void
}) {
  const [metric, set] = useState<Metric>('total'),
    [hour, setHour] = useState(false)
  const agg = sum(rows, now)
  const daily = day(start) !== day(end - 1)
  const data = hour && daily ? buckets(rows, start, end, true, now) : series
  const marked = data.map((b) => ({
    ...b,
    measure:
      metric === 'ms'
        ? b.timed || !b.turns
          ? b.ms
          : null
        : metric in b.covered && b.turns && !b.covered[metric as keyof typeof b.covered]
          ? null
          : b[metric],
  }))
  const marks = Array.from({ length: 7 }, (_, i) => data[Math.round(((data.length - 1) * i) / 6)]?.label)
  const id = useId()
  return (
    <section className="card trend">
      <div className="cardhead">
        <h2>{tx('用量趋势')}</h2>
        <div className="row">
          <label className="chart-select">
            <span className="dot" />
            {tx(options[metric])}
            <ChevronDown size={14} />
            <select
              aria-label={tx('趋势指标')}
              value={metric}
              onChange={(e) => set(e.target.value as Metric)}
            >
              {Object.entries(options).map(([k, v]) => (
                <option value={k} key={k}>
                  {tx(v)}
                </option>
              ))}
            </select>
          </label>
          {daily && (
            <div className="segments">
              <button className={!hour ? 'active' : ''} onClick={() => setHour(false)}>
                {tx('按天')}
              </button>
              <button className={hour ? 'active' : ''} onClick={() => setHour(true)}>
                {tx('按时')}
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="chartbox" aria-label={tx(daily ? '点击数据点查看当日轮次' : '每小时用量')}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={marked}
            margin={{ top: 12, right: 22, left: 0, bottom: 2 }}
            onClick={(e) => {
              const b = data[Number(e.activeTooltipIndex)]
              if (b && daily) onDay(b.date)
            }}
          >
            <defs>
              <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="var(--chart-fill)" stopOpacity=".27" />
                <stop offset="1" stopColor="var(--chart-fill)" stopOpacity=".015" />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="4 4" />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tickMargin={12}
              minTickGap={14}
              ticks={marks}
              tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
              tickFormatter={(x) => (!daily ? x.slice(-5) : x)}
            />
            <YAxis
              width={57}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
              tickFormatter={(v) => (metric === 'ms' ? +(v / 3600000).toFixed(2) + 'h' : short(v, 1))}
              tickCount={6}
            />
            <Tooltip
              cursor={{ stroke: 'var(--chart-cursor)', strokeDasharray: '4 4' }}
              content={<Tip metric={metric} />}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="measure"
              stroke="var(--chart-line)"
              strokeWidth={2.6}
              fill={'url(#' + id + ')'}
              isAnimationActive={false}
              dot={data.length <= 10 ? { r: 3.5, strokeWidth: 2, fill: 'var(--chart-dot)' } : false}
              activeDot={{ r: 5, stroke: 'var(--chart-dot)', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="trendfoot">
        <span>
          {tx('累计耗时')} {duration(agg.timed ? agg.ms : null)}
        </span>
        <span>
          {tx('缓存命中率')} {agg.cache == null ? '—' : agg.cache.toFixed(1) + '%'}
        </span>
        <span>
          {tx('用量覆盖')} {num(agg.known)} / {count(rows.length, '轮', 'turn')}
        </span>
      </div>
    </section>
  )
}
export function ModelChart({ rows, choose }: { rows: Turn[]; choose: (s: string) => void }) {
  const [by, set] = useState<'total' | 'turns'>('total')
  const all = Array.from(
    grouped(rows, (t) => t.model || '未知模型'),
    ([name, r]) => ({
      name,
      value: by === 'total' ? r.reduce((n, t) => n + (t.usage?.total || 0), 0) : r.length,
    }),
  )
    .filter((x) => x.value)
    .sort((a, b) => b.value - a.value)
  const total = all.reduce((n, x) => n + x.value, 0),
    data =
      all.length > 6
        ? [...all.slice(0, 5), { name: '其他模型', value: all.slice(5).reduce((n, x) => n + x.value, 0) }]
        : all
  let acc = 0
  return (
    <section className="card models">
      <div className="cardhead">
        <h2>{tx('模型分布')}</h2>
        <label className="chart-select">
          {tx(by === 'total' ? '按 Token' : '按轮次')}
          <ChevronDown size={14} />
          <select
            value={by}
            onChange={(e) => set(e.target.value as typeof by)}
            aria-label={tx('模型分布指标')}
          >
            <option value="total">{tx('按 Token')}</option>
            <option value="turns">{tx('按轮次')}</option>
          </select>
        </label>
      </div>
      {!total ? (
        <div className="empty">
          <Boxes />
          {tx('暂无模型用量')}
        </div>
      ) : (
        <div className="distribution">
          <div className="ring">
            <svg viewBox="0 0 120 120">
              {data.map(({ name, value }, i) => {
                const percent = (value / total) * 100,
                  start = acc
                acc += percent
                return (
                  <circle
                    key={name}
                    r="50"
                    cx="60"
                    cy="60"
                    pathLength="100"
                    transform="rotate(-90 60 60)"
                    fill="none"
                    stroke={palette[i]}
                    strokeWidth="15"
                    strokeDasharray={
                      Math.max(percent - (data.length > 1 ? Math.min(0.6, percent * 0.15) : 0), 0.06) + ' 100'
                    }
                    strokeDashoffset={-start}
                  >
                    <title>{modelLabel(name) + ' · ' + num(value)}</title>
                  </circle>
                )
              })}
            </svg>
            <div>
              <strong>{all.length}</strong>
              {tr('使用模型', all.length === 1 ? 'Model' : 'Models')}
            </div>
          </div>
          <div className="legend">
            {data.map(({ name, value }, i) => (
              <button
                key={name}
                title={modelLabel(name) + ' · ' + num(value)}
                onClick={() => choose(name === '其他模型' ? '' : name)}
              >
                <i style={{ background: palette[i] }} />
                <span>{modelLabel(name)}</span>
                <b>{value / total < 0.001 ? '<0.1' : ((value / total) * 100).toFixed(1)}%</b>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
