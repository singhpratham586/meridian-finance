/** Parsed cells stay independent of the machine's locale and time zone. */
export type Cell = string | number | null
export type DateOrder = 'DMY' | 'MDY'
const marks: Record<string, string> = {
  'A$':'AUD', 'C$':'CAD', 'S$':'SGD', 'HK$':'HKD', 'NZ$':'NZD', 'US$':'USD', 'R$':'BRL',
  '$':'USD', '€':'EUR', '£':'GBP', '₹':'INR', '¥':'JPY', '₩':'KRW', '₽':'RUB', '₺':'TRY',
  '₫':'VND', '฿':'THB', '₱':'PHP', '₦':'NGN', '₪':'ILS', 'Rs.':'INR', 'Rs':'INR',
}
export const currencies = Intl.supportedValuesOf('currency')
const codes = new Set(currencies)
const badge = /(?:HK|US|NZ|A|C|S|R)?\$|[€£₹¥₩₽₺₫฿₱₦₪]|\bRs\.?|(?<![a-z])[a-z]{3}(?![a-z])/gi
function currency(token: string) {
  const code = token.toUpperCase()
  return marks[code] || (code === 'RS' || code === 'RS.' ? 'INR' : codes.has(code) ? code : '')
}
export function unit(cell: Cell) {
  if (typeof cell !== 'string') return ''
  for (const match of cell.match(badge) || []) {
    const found = currency(match)
    if (found) return found
  }
  return ''
}
export function blank(cell: Cell) {
  return cell == null || (typeof cell === 'string' && /^(?:n\/?a|nil|null|[—–-])?$/i.test(cell.trim()))
}

export function money(cell: Cell): number | null {
  if (typeof cell === 'number') return Number.isFinite(cell) ? cell : null
  if (!cell || cell.length > 100) return null
  let raw = cell.replace(badge, token => currency(token) ? '' : token).replace(/−/g, '-').trim()
  const accounting = /^\(.*\)$/.test(raw)
  if (accounting) raw = raw.slice(1, -1).trim()
  if (accounting && /^[+-]/.test(raw)) return null
  if (/^[+-]?\d{1,3}(?:[ '\u00a0\u202f]\d{3})+(?:[.,]\d+)?$/.test(raw)) {
    raw = raw.replace(/[ '\u00a0\u202f]/g, '')
  }
  if (/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d+)?$/.test(raw)) {
    raw = raw.replaceAll(',', '')
  } else if (/^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d+$/.test(raw)) {
    raw = raw.replaceAll('.', '').replace(',', '.')
  }
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) return null
  const value = Number(raw) * (accounting ? -1 : 1)
  return Number.isFinite(value) ? value : null
}
export function numberFormat(cell: Cell) {
  if (typeof cell === 'number') return 'native'
  if (cell == null) return ''
  return /,\d{1,2}(?!\d)/.test(cell) && !/\.\d{1,2}(?!\d)/.test(cell) ? 'comma' : 'point'
}

function iso(year:number, month:number, day:number) {
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCMonth() === month - 1 ? date.toISOString().slice(0,10) : null
}
const localDate = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/
const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
function fullYear(text:string) {
  return text.length === 4 ? Number(text) : Number(text) + (Number(text) >= 70 ? 1900 : 2000)
}
export function day(cell: Cell, order: DateOrder): string | null {
  if (typeof cell !== 'string') return null
  const text = cell.trim().replace(/[T ]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)?$/i, '')
  const yearFirst = text.match(/^(\d{4})[/.-](\d{1,2})(?:[/.-](\d{1,2}))?$/)
  if (yearFirst) return iso(+yearFirst[1], +yearFirst[2], +(yearFirst[3] || 1))
  const local = text.match(localDate)
  if (local) return iso(fullYear(local[3]), +local[order === 'MDY' ? 1 : 2], +local[order === 'MDY' ? 2 : 1])
  const named = text.toLowerCase().match(/^(?:(\d{1,2})[- ])?([a-z]{3,9})(?:[- ](\d{1,2}),?)?[- ](\d{4}|\d{2})$/)
  return named ? iso(fullYear(named[4]), months.indexOf(named[2].slice(0,3)) + 1, +(named[1] || named[3] || 1)) : null
}
export function detectOrder(values: Cell[]): DateOrder {
  for (const val of values) {
    const match = String(val).trim().match(localDate)
    if (match && +match[2] > 12) return 'MDY'
    if (match && +match[1] > 12) return 'DMY'
  }
  return 'DMY'
}
