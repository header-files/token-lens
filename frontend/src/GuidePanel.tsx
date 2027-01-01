import { t as tx, isEnglish } from './i18n.ts'
import enText from '../../docs/GUIDE.en.md?raw'
import { Preferences } from './Preferences'
import { useState } from 'react'
import { CircleHelp, Search, X } from 'lucide-react'
import text from '../../docs/GUIDE.md?raw'
import { findTopics, guideTopics } from './guide'
import { Sheet } from './ui'
import './guide.css'

const chinese = guideTopics(text)
const english = guideTopics(enText)
export function GuidePanel({ initial = '快速上手' }: { initial?: string }) {
  const [term, search] = useState('')
  const [title, choose] = useState(initial)
  const topics = isEnglish() ? english : chinese
  const active = topics[chinese.findIndex((t) => t.title === title)] ?? topics[0]
  const matches = term.trim() ? findTopics(topics, term) : [active]
  return (
    <section className="guide card" aria-label={tx('页面与指标手册')}>
      <div className="guide-bar">
        <select
          aria-label={tx('手册章节')}
          value={term.trim() ? '' : active.title}
          onChange={(e) => {
            choose(chinese[topics.findIndex((topic) => topic.title === e.target.value)].title)
            search('')
          }}
        >
          {term.trim() && (
            <option disabled value="">
              {tx('全部章节')}
            </option>
          )}
          {topics.map((t) => (
            <option key={t.title}>{t.title}</option>
          ))}
        </select>
        <label className="search">
          <Search size={16} />
          <input
            aria-label={tx('搜索指标或页面')}
            value={term}
            onChange={(e) => search(e.target.value)}
            placeholder={tx('搜索指标或页面，如缓存命中率')}
          />
          {term && (
            <button aria-label={tx('清除手册搜索')} onClick={() => search('')}>
              <X size={15} />
            </button>
          )}
        </label>
      </div>
      {!matches.length && (
        <div className="empty">
          {tx('未找到相关说明，请尝试「缓存」「耗时」或「轮次」。')}
          <button className="link" onClick={() => search('')}>
            {tx('返回章节')}
          </button>
        </div>
      )}
      {matches.map((t) => (
        <article key={t.title}>
          <h3>{t.title}</h3>
          {!term.trim() && <p>{t.intro}</p>}
          <dl>
            {t.entries.map(({ name, description }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{description}</dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
    </section>
  )
}

export function GuideButton({ topic }: { topic: string }) {
  const [open, show] = useState(false)
  return (
    <>
      <button
        className="icon"
        aria-label={tx('页面与指标说明')}
        title={tx('页面与指标说明')}
        onClick={() => show(true)}
      >
        <CircleHelp />
      </button>
      {open && (
        <Sheet headerAction={<Preferences />} title={tx('页面与指标说明')} close={() => show(false)}>
          <GuidePanel initial={topic} />
        </Sheet>
      )}
    </>
  )
}
