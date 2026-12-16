import { blank, day, detectOrder, money, unit } from './cells.ts'
import type { Cell } from './cells.ts'

export const names = {
  keep: 'Keep as detail', ignore: 'Skip column',
  date: 'Date', currency: 'Currency', type: 'Transaction type',
  category: 'Category', source: 'Source', department: 'Department', region: 'Region', city:'City',
  revenue: 'Revenue', expense: 'Expense', profit: 'Net profit', gross_profit: 'Gross profit',
  cogs: 'Cost of goods sold', opex: 'Operating expenses', budget: 'Expense budget',
  inflow: 'Cash inflow', outflow: 'Cash outflow', investment: 'Investment',
  receivable: 'Receivables', payable: 'Payables', amount: 'Amount', value: 'Value',
}
export type Role = keyof typeof names
export const roles = Object.keys(names) as Role[]
export const numeric = new Set(roles.slice(roles.indexOf('revenue')))
export type Column = { name: string; kind: string; role: Role; currency: string }
export type Sheet = { name:string; rows:Cell[][] }

const aliases: Partial<Record<Role,string>> = {
  date: 'transaction date|posting date|order date|sale date|invoice date|time|timestamp|period|month|month year|date time|value date',
  currency: 'currency code|ccy|iso currency|curr',
  type: 'type|entry type|direction|debit credit|dr cr|txn type|income expense|flow type',
  category: 'segment|business segment|product|product category|expense category|transaction category|class|group|product line',
  source: 'revenue source|vendor|customer|client|merchant|counterparty|payee|channel|account|sales channel',
  department: 'dept|division|team|business unit|cost center|cost centre',
  region: 'country|state|location|territory|market|geography',
  city: 'office city|branch city|municipality|town',
  revenue: 'sales|sales amount|total sales|net sales|sales revenue|total revenue|gross revenue|net revenue|income|total income|turnover',
  expense: 'expenses|total expense|total expenses|expense amount|cost|costs|total costs|total cost|expenditure|expenditures|total expenditure|spend|spending|actual spend|actual expense|actual expenses|actual expenditure',
  profit: 'profit|net income|earning|net earnings|net profit loss|net profit after tax|profit loss',
  cogs: 'cogs|cost of sales|cost of goods',
  opex: 'opex|operating expense|operating costs|operating cost',
  budget: 'budget|budgeted expense|budgeted expenses|planned expenditure|budget amount|planned spend',
  inflow: 'inflow|inflows|cash in|cash received|credit|credits|credit amount|cr|deposit|deposits',
  outflow: 'outflow|outflows|cash out|cash paid|debit|debits|debit amount|dr|withdrawal|withdrawals',
  receivable: 'ar|a r|accounts receivable|receivable|account receivable',
  payable: 'ap|a p|accounts payable|payable|account payable',
  investment: 'capital invested|investment cost|investments|invested capital',
  amount: 'transaction amount|net amount|amount paid|amt|signed amount',
  value: 'transaction value|total value',
}
function key(text:string) {
  return text.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}
const known = new Map<string, Role>()
for (const role of roles) {
  if (role === 'ignore' || role === 'keep') continue
  for (const alias of [names[role],...(aliases[role] || '').split('|')]) if (alias) known.set(key(alias), role)
}
function guess(text:string) {
  const tag = unit(text)
  const stripped = tag ? text.replace(new RegExp('\\b(?:in\\s+)?' + tag + '\\b', 'i'), '') : text
  return known.get(key(stripped)) ?? 'keep'
}
export function infer(headers: Cell[], rows: Cell[][]) {
  const assigned = new Set<Role>()
  const samples = rows.slice(0, 150)
  const columns = headers.map((item,index):Column => {
    const name = String(item ?? '').trim().slice(0,120) || 'Column ' + (index + 1)
    const values = samples.map(row => row[index]).filter(cell => !blank(cell))
    const order = detectOrder(values)
    const most = (fn:(cell:Cell)=>boolean) => values.length > 0 && values.filter(fn).length >= values.length * .8
    const kind = !values.length ? 'Empty' : most(v => money(v) !== null) ? 'Number' :
      most(v => !!day(v, order)) ? 'Date' : most(v => !!unit(v) && String(v).length <= 3) ? 'Currency' : 'Text'
    let role = guess(name)
    if (role === 'keep' && kind === 'Date') role = 'date'
    if (role === 'keep' && kind === 'Currency') role = 'currency'
    if (assigned.has(role)) role = 'keep'
    assigned.add(role)
    return {name, kind, role, currency:unit(name)}
  })
  // An otherwise unknown numeric measure can be totaled without guessing its business meaning.
  const measures = columns.filter(c => c.kind === 'Number' && !/\b(id|code|index|year|zip|phone|number|no)\b/i.test(c.name))
  if (measures.length === 1 && !columns.some(c => numeric.has(c.role))) measures[0].role = 'value'
  const date = columns.findIndex(c => c.role === 'date')
  return { columns, order:detectOrder(samples.map(row => row[date])) }
}
export function headerIndex(rows:Cell[][]) {
  let best = -1, index = 0
  rows.slice(0,12).forEach((row, i) => {
    const text = row.filter(cell => typeof cell === 'string' && cell.trim())
    const score = text.length + text.filter(cell => guess(String(cell).slice(0,120)) !== 'keep').length * 4
    if (score > best) { best = score; index = i }
  })
  return index
}
