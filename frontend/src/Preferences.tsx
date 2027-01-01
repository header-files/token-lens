import { Moon, Sun } from 'lucide-react'
import { isDark, isEnglish, toggleLanguage, toggleTheme, tr } from './i18n'

export function Preferences() {
  const theme = isDark()
    ? tr('切换至浅色模式', 'Switch to light mode')
    : tr('切换至深色模式', 'Switch to dark mode')
  const language = tr('切换至英文 · Switch to English', 'Switch to Chinese · 切换至中文')
  return (
    <div className="preferences">
      <button className="icon" aria-label={theme} title={theme} onClick={toggleTheme}>
        {isDark() ? <Sun /> : <Moon />}
      </button>
      <button
        className="icon language"
        aria-label={language}
        title={language}
        onClick={toggleLanguage}
        lang={isEnglish() ? 'zh-CN' : 'en'}
      >
        {tr('EN', '中文')}
      </button>
    </div>
  )
}
