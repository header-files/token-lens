import { t as tx, count } from './i18n.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Search,
  X,
} from 'lucide-react'
import { statuses } from './data'
export function Status({ value }: { value: string }) {
  return (
    <span className={'badge ' + value}>
      <i />
      {tx(statuses[value] || value)}
    </span>
  )
}
export function SearchBar({
  value,
  onChange,
  placeholder = '搜索会话、项目或 ID',
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return (
    <label className="search">
      <Search size={16} />
      <input
        type="search"
        aria-label={tx(placeholder)}
        placeholder={tx(placeholder)}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
export function Select({
  label,
  value,
  options,
  change,
  all = true,
  translateOptions = false,
}: {
  label: string
  value: string
  options: Record<string, string>
  change: (x: string) => void
  all?: boolean
  translateOptions?: boolean
}) {
  return (
    <select aria-label={tx(label)} value={value} onChange={(e) => change(e.target.value)}>
      {all && <option value="">{tx(label)}</option>}
      {Object.entries(options).map(([k, v]) => (
        <option key={k} value={k}>
          {translateOptions ? tx(v) : v}
        </option>
      ))}
    </select>
  )
}
export function CopyId({ value, label }: { value: string; label?: string }) {
  const [copied, set] = useState(false)
  return (
    <button
      className="copy"
      title={tx('复制') + ' ' + value}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          set(true)
          setTimeout(() => set(false), 1300)
        } catch {
          window.prompt(tx('复制标识'), value)
        }
      }}
    >
      {label || value}
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </button>
  )
}
export function Sheet({
  title,
  back,
  close,
  children,
  small = false,
  headerAction,
}: {
  title: string
  back?: () => void
  close: () => void
  children: ReactNode
  small?: boolean
  headerAction?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={small ? 'modal' : 'sheet'}
      onCancel={(e) => {
        e.preventDefault()
        // Escape should only dismiss the topmost dialog, preserving the underlying detail view.
        e.stopPropagation()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-in">
        <header>
          {back && (
            <button aria-label={tx('返回')} className="icon" onClick={back}>
              <ChevronLeft />
            </button>
          )}
          <h2>{title}</h2>
          {headerAction}
          <button aria-label={tx('关闭')} className="icon" onClick={close}>
            <X />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </dialog>
  )
}
export function Pager({
  page,
  total,
  limit,
  set,
}: {
  page: number
  total: number
  limit: number
  set: (p: number) => void
}) {
  const pages = Math.ceil(total / limit)
  return (
    <div className="pager">
      <span>{count(total, '条', 'record')}</span>
      {pages > 1 && (
        <>
          <button className="icon" aria-label={tx('上一页')} disabled={!page} onClick={() => set(page - 1)}>
            <ChevronLeft />
          </button>
          {page + 1} / {pages}
          <button
            className="icon"
            aria-label={tx('下一页')}
            disabled={page + 1 >= pages}
            onClick={() => set(page + 1)}
          >
            <ChevronRight />
          </button>
        </>
      )}
    </div>
  )
}
export type Col<T> = {
  title: string
  render: (r: T) => ReactNode
  sort?: (r: T) => string | number | null | undefined
  cls?: string
}
export function Table<T>({
  rows,
  cols,
  id,
  open,
  limit = 12,
  initial = -1,
  compact = false,
}: {
  rows: T[]
  cols: Col<T>[]
  id: (r: T) => string
  open?: (r: T) => void
  limit?: number
  initial?: number
  compact?: boolean
}) {
  const [sortName, sort] = useState(cols[initial]?.title),
    [desc, setDesc] = useState(true),
    [page, setPage] = useState(0)
  const activeIndex = cols.findIndex((c) => c.title === sortName)
  const col = activeIndex < 0 ? initial : activeIndex
  const get = cols[col]?.sort
  const sorted = get
    ? [...rows].sort((a, b) => {
        const x = get(a),
          y = get(b)
        if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1
        return (desc ? -1 : 1) * (typeof x === 'number' ? x - Number(y) : x.localeCompare(String(y)))
      })
    : rows
  const p = Math.max(0, Math.min(page, Math.ceil(rows.length / limit) - 1))
  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th
                  key={i}
                  className={c.cls}
                  aria-sort={i === col ? (desc ? 'descending' : 'ascending') : undefined}
                >
                  {c.sort ? (
                    <button
                      onClick={() => {
                        setDesc(i === col ? !desc : true)
                        sort(c.title)
                        setPage(0)
                      }}
                    >
                      {tx(c.title)}
                      {i === col ? desc ? <ArrowDown /> : <ArrowUp /> : <ArrowUpDown />}
                    </button>
                  ) : (
                    tx(c.title)
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(p * limit, (p + 1) * limit).map((r) => (
              <tr
                key={id(r)}
                className={open ? 'clickable' : ''}
                onClick={() => open?.(r)}
                tabIndex={open ? 0 : undefined}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.target === e.currentTarget) open?.(r)
                }}
              >
                {cols.map((c, i) => (
                  <td key={i} className={c.cls}>
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <div className="empty">{tx('当前范围没有匹配记录')}</div>}
      {!compact && <Pager page={p} total={rows.length} limit={limit} set={setPage} />}
    </>
  )
}
export function Stats({ pairs }: { pairs: [string, ReactNode][] }) {
  return (
    <div className="stats">
      {pairs.map(([k, v]) => (
        <div key={k}>
          <span>{tx(k)}</span>
          <b>{v}</b>
        </div>
      ))}
    </div>
  )
}
