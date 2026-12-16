import type { Row } from '../types'
import type { Cell, DateOrder } from './cells.ts'
import type { Column, Role } from './schema.ts'
import { blank, conflict, day, money, numberFormat, unit } from './cells.ts'
import { numeric, roles } from './schema.ts'

const magnitudes = new Set<Role>(['expense','cogs','opex','inflow','outflow'])
const direction: Record<string, Role> = {
  dr:'outflow', debit:'outflow', withdrawal:'outflow', outflow:'outflow', 'cash out':'outflow',
  cr:'inflow', credit:'inflow', deposit:'inflow', inflow:'inflow', 'cash in':'inflow',
  expense:'expense', expenses:'expense', cost:'expense', expenditure:'expense',
  income:'revenue', sale:'revenue', sales:'revenue', revenue:'revenue',
}
function fieldNames(columns: Column[]) {
  const used = new Set<string>([...roles, '__proto__','constructor','prototype','toString','hasOwnProperty'])
  return columns.map(({role,name}) => {
    if (role !== 'keep') return role
    let k = name, i = 1
    while (used.has(k)) k = name + ' (' + (++i) + ')'
    used.add(k)
    return k
  })
}

export function normalize(rows:Cell[][], columns:Column[], order:DateOrder, dedup:boolean) {
  const seen = new Set<string>()
  const units = new Set<string>()
  const formats = columns.map(() => new Set<string>())
  const fields = fieldNames(columns)
  const mapped: Role[] = columns.map(c => c.role).filter(r => r !== 'keep' && r !== 'ignore')
  const repeated = mapped.find((role,i) => mapped.indexOf(role) !== i)
  const records: Array<{row: Row; currency:string}> = []
  const issues = { missing:0, invalid:0, duplicates:0, inconsistent:0, conflicts:0, empty:0 }
  const explicit = columns.findIndex(c => c.role === 'currency')
  let negative = false
  for (const raw of rows) {
    const key = JSON.stringify(raw)
    if (seen.has(key)) {
      issues.duplicates++
      if (dedup) continue
    }
    seen.add(key)
    const row: Row = {}
    let measures = 0
    const tags = new Set<string>()
    const label = explicit < 0 || blank(raw[explicit]) ? '' : unit(raw[explicit])
    if (label) tags.add(label)
    if (explicit >= 0 && !blank(raw[explicit]) && !label) { issues.conflicts++; continue }
    for (let i = 0; i < columns.length; i++) {
      const { role, currency } = columns[i]
      if (role === 'ignore' || role === 'currency') continue
      const field = fields[i], cell = raw[i] ?? null
      if (blank(cell)) {
        if (role !== 'keep') issues.missing++
        row[field] = null
      } else if (role === 'date') {
        row[field] = day(cell, order)
        if (!row[field]) issues.invalid++
        else formats[i].add(/^[0-9]{4}/.test(String(cell)) ? 'iso' : /[a-z]/i.test(String(cell)) ? 'name' : 'local')
      } else if (numeric.has(role)) {
        const value = money(cell)
        if (value === null) { issues.invalid++; row[field] = null; continue }
        const cellUnit = unit(cell)
        if (currency) tags.add(currency)
        if (cellUnit) tags.add(cellUnit)
        formats[i].add(numberFormat(cell))
        row[field] = magnitudes.has(role) ? Math.abs(value) : value
        if (role === 'amount' && value < 0) negative = true
        measures++
      } else {
        row[field] = role === 'keep' ? cell : String(cell).trim()
      }
    }
    if (!measures) { issues.empty++; continue }
    if (tags.size > 1 || tags.has(conflict)) { issues.conflicts++; continue }
    const currency = [...tags][0] || ''
    if (currency) units.add(currency)
    records.push({row, currency})
  }
  issues.inconsistent = formats.filter(set => set.size > 1).length
  if (mapped.includes('amount')) {
    for (const {row} of records) {
      if (typeof row.amount !== 'number') continue
      const type = String(row.type || '').toLowerCase()
      const mode = Object.hasOwn(direction,type) ? direction[type] : negative && !type ? (row.amount < 0 ? 'outflow' : 'inflow') : null
      if (mode && !mapped.includes(mode)) row[mode] = Math.abs(row.amount)
    }
  }
  return { records, units: Array.from(units).sort(), repeated, issues, signed:negative && !mapped.includes('type') }
}
export function selectRows(profile: ReturnType<typeof normalize>, currency: string) {
  // Ambiguous unitless amounts are excluded from mixed-currency workbooks.
  return profile.records.filter(r => r.currency ? r.currency === currency : profile.units.length < 2).map(r => r.row)
}
