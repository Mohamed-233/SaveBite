// Arabic-aware search: prefix-first ranking, typo tolerance, and a fix for
// text typed on the wrong keyboard layout (e.g. "fdj" -> "بيت").

const DIACRITICS = /[\u064B-\u065F\u0670\u0640]/g // tashkeel + tatweel
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'

export function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

// Strip the definite article so "المطعم" also matches "مطعم".
const bare = (w) => (w.length > 3 && w.startsWith('ال') ? w.slice(2) : w)

// Standard Arabic (101) keyboard: the Arabic letter on each Latin key.
const KEYS = {
  q: 'ض', w: 'ص', e: 'ث', r: 'ق', t: 'ف', y: 'غ', u: 'ع', i: 'ه', o: 'خ', p: 'ح', '[': 'ج', ']': 'د',
  a: 'ش', s: 'س', d: 'ي', f: 'ب', g: 'ل', h: 'ا', j: 'ت', k: 'ن', l: 'م', ';': 'ك', "'": 'ط',
  z: 'ئ', x: 'ء', c: 'ؤ', v: 'ر', b: 'لا', n: 'ى', m: 'ة', ',': 'و', '.': 'ز', '/': 'ظ', '`': 'ذ',
}
export function fromLatinKeys(s) {
  return /^[a-z\s;',./[\]`]+$/i.test(s) ? s.toLowerCase().split('').map((c) => KEYS[c] ?? c).join('') : ''
}

function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      best = Math.min(best, cur[j])
    }
    if (best > max) return max + 1
    prev = cur
  }
  return prev[b.length]
}

// Score one query word against one target word. Higher is better, 0 = no match.
function wordScore(q, w) {
  if (w.startsWith(q)) return 3
  const bq = bare(q), bw = bare(w)
  if (bw.startsWith(bq)) return 2.8
  if (q.length >= 2 && w.includes(q)) return 1.5
  if (q.length >= 3) {
    const allowed = bq.length >= 6 ? 2 : 1
    for (let k = bq.length - 1; k <= bq.length + 1; k++) {
      if (k >= 2 && k <= bw.length + 0 && editDistance(bq, bw.slice(0, k), allowed) <= allowed) return 0.8
    }
  }
  return 0
}

function scoreText(qWords, text) {
  const words = text.split(' ')
  let total = 0
  let fuzzy = false
  for (const q of qWords) {
    let best = 0
    for (const w of words) best = Math.max(best, wordScore(q, w))
    if (!best) return { score: 0 }
    if (best < 1) fuzzy = true
    total += best
  }
  if (text.startsWith(qWords.join(' '))) total += 4 // whole query is a prefix of the name
  return { score: total, fuzzy }
}

/**
 * Rank items for a query.
 * fields: (item) => [primaryText, ...secondaryTexts]
 * Returns [{ item, score, similar }] best first. `similar` marks typo matches.
 */
export function search(items, query, fields, { limit = 40 } = {}) {
  const q = norm(query)
  if (!q) return items.slice(0, limit).map((item) => ({ item, score: 0, similar: false }))
  const run = (qq) => {
    const qWords = qq.split(' ').filter(Boolean)
    const out = []
    for (const item of items) {
      const [main, ...rest] = fields(item).map(norm)
      const m = scoreText(qWords, main)
      let score = m.score * 2, similar = m.fuzzy
      if (!score) {
        for (const r of rest) {
          const s = scoreText(qWords, r)
          if (s.score) { score = s.score; similar = s.fuzzy; break }
        }
      }
      if (score) out.push({ item, score: score - (similar ? 3 : 0), similar, len: main.length })
    }
    return out.sort((a, b) => b.score - a.score || a.len - b.len)
  }
  let res = run(q)
  if (res.filter((r) => !r.similar).length < 3) {
    const alt = norm(fromLatinKeys(query))
    if (alt) {
      const seen = new Set(res.map((r) => r.item))
      res = res.concat(run(alt).filter((r) => !seen.has(r.item)).map((r) => ({ ...r, similar: true })))
    }
  }
  return res.slice(0, limit)
}

/** Split text into [before, match, after] for highlighting the matched letters. */
export function highlight(text, query) {
  const t = String(text || '')
  const q = norm(query).split(' ')[0]
  if (!q) return [t, '', '']
  // Map positions in the normalised string back to the original.
  let n = '', map = []
  for (let i = 0; i < t.length; i++) {
    const c = norm(t[i]) || (/\s/.test(t[i]) ? ' ' : '')
    for (const ch of c) { n += ch; map.push(i) }
  }
  let at = -1
  const re = new RegExp('(^|\\s)(ال)?' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const m = re.exec(n)
  if (m) at = m.index + m[1].length + (m[2] && !q.startsWith('ال') ? 2 : 0)
  else at = n.indexOf(q)
  if (at < 0) return [t, '', '']
  const s = map[at], e = (map[at + q.length - 1] ?? t.length - 1) + 1
  return [t.slice(0, s), t.slice(s, e), t.slice(e)]
}
