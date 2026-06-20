export function plainText(text: string): string {
  return text
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '• ')
    .replace(/\*/g, '')
    .replace(/`+/g, '')
}

function jsonSpans(text: string): { start: number; end: number; raw: string }[] {
  const spans: { start: number; end: number; raw: string }[] = []
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch !== '{' && ch !== '[') continue
    const close = ch === '{' ? '}' : ']'
    let depth = 0
    let inStr = false
    let esc = false
    for (let j = i; j < text.length; j++) {
      const c = text[j]
      if (inStr) {
        if (esc) esc = false
        else if (c === '\\') esc = true
        else if (c === '"') inStr = false
      } else if (c === '"') inStr = true
      else if (c === ch) depth++
      else if (c === close) {
        depth--
        if (depth === 0) {
          spans.push({ start: i, end: j + 1, raw: text.slice(i, j + 1) })
          i = j
          break
        }
      }
    }
  }
  return spans
}

export function cleanReply(text: string): string {
  let out = text
  const tag = out.search(/<(?:actions|next|suggestions)\b/i)
  if (tag !== -1) out = out.slice(0, tag)
  const bracketTag = out.search(/\[(?:actions?|next|suggest(?:ion)?s?|follow[-\s]?ups?|options?)\]/i)
  if (bracketTag !== -1) out = out.slice(0, bracketTag)
  const machine = out.search(/<[a-z][\w-]*>\s*[[{]/i)
  if (machine !== -1) out = out.slice(0, machine)
  const partial = out.match(/<(?:a(?:c(?:t(?:i(?:o(?:n(?:s)?)?)?)?)?)?|n(?:e(?:x(?:t)?)?)?|s(?:u(?:g(?:g(?:e(?:s(?:t(?:i(?:o(?:n(?:s)?)?)?)?)?)?)?)?)?)?)?$/i)
  if (partial && partial.index !== undefined) out = out.slice(0, partial.index)
  out = out.replace(/```[\s\S]*?```/g, '').replace(/```[a-z]*\s*$/i, '')
  const spans = jsonSpans(out).filter((s) => /"type"\s*:/.test(s.raw))
  for (let i = spans.length - 1; i >= 0; i--) out = out.slice(0, spans[i].start) + out.slice(spans[i].end)
  out = out.replace(/^[ \t]*(json|javascript|js)[ \t]*$/gim, '')
  return out.replace(/\n{3,}/g, '\n\n').trimEnd()
}

export function stripNext(text: string): string {
  const i = text.search(/<(?:next|suggestions)\b/i)
  if (i !== -1) return text.slice(0, i).trimEnd()
  const sq = text.search(/\[(?:next|suggest(?:ion)?s?|follow[-\s]?ups?|options?)\]/i)
  if (sq !== -1) return text.slice(0, sq).trimEnd()
  const partial = text.match(/<(?:n(?:e(?:x(?:t)?)?)?|s(?:u(?:g(?:g(?:e(?:s(?:t(?:i(?:o(?:n(?:s)?)?)?)?)?)?)?)?)?)?)?$/i)
  return partial && partial.index !== undefined ? text.slice(0, partial.index).trimEnd() : text
}

export function friendlyError(e: any, fallback = 'Something went wrong. Please try again.'): string {
  const raw = String(e?.shortMessage ?? e?.message ?? e ?? '').trim()
  if (!raw) return fallback
  if (e?.code === 4001 || /user rejected|user denied|rejected the request/i.test(raw)) {
    return 'You cancelled the request.'
  }
  const looksRaw =
    raw.length > 120 ||
    /[<>{}]|doctype|unexpected token|json|0x[0-9a-f]{6,}|stack|at\s|\bnode_modules\b/i.test(raw)
  return looksRaw ? fallback : raw
}

export function parseNext(text: string): string[] {
  let raw: string | null = null
  const m = text.match(/<(?:next|suggestions)>([\s\S]*?)<\/(?:next|suggestions)>/i)
  if (m) raw = m[1]
  if (raw === null) {
    const tagMatch = text.match(/\[(?:next|suggest(?:ion)?s?|follow[-\s]?ups?|options?)\]/i)
    if (tagMatch && tagMatch.index !== undefined) {
      const after = text.slice(tagMatch.index + tagMatch[0].length)
      const arr = jsonSpans(after).find((s) => s.raw.startsWith('['))
      if (arr) raw = arr.raw
    }
  }
  if (raw === null) return []
  raw = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  try {
    const arr = JSON.parse(raw)
    if (Array.isArray(arr)) {
      return arr.map((s) => String(s).trim()).filter(Boolean).slice(0, 3)
    }
  } catch {}
  return []
}
