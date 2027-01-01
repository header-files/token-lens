import { readPreference } from './storage.ts'
import { t as tx, tr } from './i18n.ts'
import { useState } from 'react'
import { Columns3, ChevronRight } from 'lucide-react'
import { Sheet, Table, type Col } from './ui'
import './metrics.css'

export function MetricTable<T>({
  storage,
  defaults,
  cols,
  rows,
  id,
  open,
  limit,
}: {
  storage: string
  defaults: string[]
  cols: Col<T>[]
  rows: T[]
  id: (r: T) => string
  open: (r: T) => void
  limit: number
}) {
  const key = 'tokenlens.columns.v1.' + storage
  const names = cols.map((c) => c.title)
  const [chosen, setChosen] = useState<string[]>(() => {
    try {
      const value = JSON.parse(readPreference(key) || 'null')
      if (Array.isArray(value)) return names.filter((n, i) => !i || value.includes(n))
    } catch {}
    return defaults
  })
  const [draft, edit] = useState<string[] | null>(null)
  const [memoryOnly, warn] = useState(false)
  const visible = cols.filter((c, i) => !i || chosen.includes(c.title))
  function save() {
    if (!draft) return
    setChosen(draft)
    try {
      localStorage.setItem(key, JSON.stringify(draft))
      warn(false)
    } catch {
      warn(true)
    }
    edit(null)
  }
  return (
    <div className="metrics">
      <div className="metric-bar">
        <span>
          {memoryOnly
            ? tx('浏览器未允许保存，仅本次生效')
            : tr('已显示 ', 'Showing ') + visible.length + ' / ' + cols.length + tr(' 列', ' columns')}
          {visible.length > 7 && (
            <span className="metric-hint">{tr(' · 可横向滚动', ' · Scroll horizontally')}</span>
          )}
        </span>
        <button className="btn" onClick={() => edit(chosen)}>
          <Columns3 />
          {tx('自定义指标')}
        </button>
      </div>
      <Table rows={rows} cols={visible} id={id} open={open} limit={limit} initial={0} />
      {draft && (
        <Sheet title={tx('自定义指标')} small close={() => edit(null)}>
          <div className="metric-presets">
            <button onClick={() => edit(names)}>{tx('全部显示')}</button>
            <button onClick={() => edit(defaults)}>{tx('恢复默认')}</button>
            <button onClick={() => edit(names.filter((n, i) => !i || /缓存|输入|输出|Token|响应/.test(n)))}>
              {tx('Token 分析')}
            </button>
          </div>
          <div className="metric-options">
            {cols.map(({ title }, i) => (
              <label key={title}>
                <input
                  type="checkbox"
                  checked={draft.includes(title) || !i}
                  disabled={!i}
                  onChange={(e) =>
                    edit(e.target.checked ? [...draft, title] : draft.filter((s) => s !== title))
                  }
                />
                {tx(title)}
                {!i && <small>{tx('固定')}</small>}
              </label>
            ))}
          </div>
          <p className="sub">{tx('偏好仅保存在此浏览器，适用于同类表格。')}</p>
          <div className="actions">
            <button className="btn" onClick={() => edit(null)}>
              {tx('取消')}
            </button>
            <button className="btn blue" onClick={save}>
              {tx('应用指标')}
              <ChevronRight />
            </button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
