import type { Grain, Result, Row } from '../types'

const names: Record<string, string> = {
  revenue: 'Revenue', expense: 'Expenses', profit: 'Net profit', margin: 'Net margin',
  cash_flow: 'Net cash flow', inflow: 'Inflow', outflow: 'Outflow', cogs: 'Cost of goods',
  gross_profit: 'Gross profit', gross_margin: 'Gross margin', budget: 'Budget',
  budget_variance: 'Budget variance', amount: 'Amount', value: 'Value', investment: 'Investment',
  receivable: 'Receivables', payable: 'Payables', opex: 'Operating expenses',
  expense_ratio: 'Expense ratio', roi: 'ROI',
}
export const label = (id:string) => names[id] ?? id.charAt(0).toUpperCase() + id.slice(1).replaceAll('_', ' ')
export const ratio = (id:string) => ['margin','gross_margin','expense_ratio','roi'].includes(id)
export const isCost = (id:string) =>
  ['expense','outflow','cogs','budget_variance','opex','payable','expense_ratio'].includes(id)
export const numeric = (x:unknown): x is number => typeof x === 'number' && Number.isFinite(x)
export const defined = (value:unknown) => numeric(value) ? value : undefined

export function periodOf(date:Row['date'], grain:Grain) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}/.test(date)) return ''
  if (grain === 'month') return date.slice(0, 7)
  if (grain === 'year') return date.slice(0, 4)
  return date.slice(0, 4) + '-Q' + Math.ceil(Number(date.slice(5,7)) / 3)
}
const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
export function periodLabel(period:string) {
  const [year, interval] = period.split('-')
  return interval ? (months[Number(interval)-1] ?? interval) + ' ’' + year.slice(-2) : year
}

export type View = 'overview' | 'analytics' | 'forecast'
export type Mode = 'line' | 'area' | 'bar' | 'stacked' | 'pie' | 'donut' | 'rank'
export type ChartId = 'trend' | 'mix' | 'cash' | 'budget' | 'matrix' | 'scatter' | 'bridge' | 'projection'
export type WidgetId = ChartId | 'insights' | 'statistics' | 'ledger' | 'anomalies' | 'scenarios'
export type ChartSettings = { metric?: string; second?: string; dimension?:string; mode?: Mode }
export const titles: Record<WidgetId,string> = {
  trend: 'Performance', mix: 'Distribution', cash: 'Cash flow', budget: 'Budget vs. actual',
  matrix: 'Activity heatmap', scatter: 'Relationships', bridge: 'Waterfall',
  projection: 'Projection', insights: 'Key findings', statistics: 'Descriptive statistics',
  ledger: 'Performance by period', anomalies: 'Unusual entries', scenarios: 'Scenario ranges',
}

export function profile(analysis:Result, rows:Row[]) {
  const {totals, periods, breakdowns, forecast} = analysis
  const keys = Object.keys(totals).filter(k => numeric(totals[k]))
  const metrics = [...Object.keys(names).filter(k => keys.includes(k)), ...keys.filter(k => !(k in names))]
  const timed = metrics.filter(k => periods.some(p => numeric(p[k])))
  const dimensions = Object.keys(breakdowns).filter(k => breakdowns[k].length)
  const projected = Object.keys(forecast).filter(k => forecast[k].length)
  const raw = metrics.filter(k => rows.some(r => numeric(r[k])))
  const pair = raw.flatMap((a,i) => raw.slice(i+1).map(b => [a,b]))
    .find(([a,b]) => rows.some(r => numeric(r[a]) && numeric(r[b])))
  const flow = timed.filter(k => ['inflow','outflow','cash_flow'].includes(k))
  const bridge = timed.filter(k => !ratio(k))
  const widgets: Record<WidgetId, boolean> = {
    trend: !!timed.length, mix: !!dimensions.length,
    cash: flow.includes('inflow') && flow.includes('outflow'),
    budget: timed.includes('budget') && timed.includes('expense'),
    matrix: timed.length > 0 && periods.length > 1, scatter: !!pair,
    bridge: !!bridge.length && periods.length > 1, projection: !!projected.length,
    insights: !!(analysis.summary || analysis.insights.length),
    statistics: Object.keys(analysis.stats).length > 0, ledger: !!timed.length,
    anomalies: !!analysis.anomalies.length, scenarios: !!projected.length,
  }
  return {metrics, timed, flow, dimensions, raw, pair, bridge, projected, widgets}
}
export type Profile = ReturnType<typeof profile>
const defaults:Record<View, WidgetId[]> = {
  overview: ['trend','mix','cash','matrix','insights','ledger'],
  analytics: ['bridge','scatter','budget','mix','statistics','anomalies','insights','ledger'],
  forecast: ['projection','scenarios'],
}
export function recommended(view:View, info:Profile) {
  const available = defaults[view].filter(id => info.widgets[id])
  if (view === 'overview' && !info.timed.length) {
    if (info.widgets.scatter) available.unshift('scatter')
    if (info.widgets.statistics) available.push('statistics')
  }
  return available
}
