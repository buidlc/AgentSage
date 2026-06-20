import { LANGS, useI18n } from '../lib/i18n'

export default function LanguageSwitcher() {
  const { lang, setLang } = useI18n()
  return (
    <select
      value={lang}
      onChange={(e) => setLang(e.target.value as typeof lang)}
      aria-label="Language"
      className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-bone-dim outline-none transition hover:border-bone-dim/40 focus:border-brass/50"
    >
      {LANGS.map((l) => (
        <option key={l.code} value={l.code} className="bg-surface text-bone">
          {l.label}
        </option>
      ))}
    </select>
  )
}
