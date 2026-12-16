import { TrendingDown, TrendingUp } from 'lucide-react'
import type { Result, Row } from '../types'
import { format } from '../format'
import { defined, isCost, label, numeric, periodLabel } from './model'
import './kpis.css'

type Props = {
  metrics: string[]
  analysis:Result
  rows:Row[]
  currency:string
  onDrill:(rows:Row[],title:string) => void
}

// Retain gaps instead of connecting missing readings or drawing invented zeros.
function Spark({values}:{values:(number|undefined)[]}) {
  const data = values.filter(numeric)
  if (data.length < 2) return null
  const min = Math.min(...data)
  const span = Math.max(...data) - min
  const path = values.map((v,i) => {
    if (v === undefined) return ''
    const x = i / (values.length-1) * 100
    const y = span ? 28 - (v-min) / span * 24 : 16
    return (values[i-1] === undefined ? 'M' : 'L') + x.toFixed(2) + ' ' + y.toFixed(2)
  }).join(' ')
  return <svg className="ma-spark" aria-hidden="true" viewBox="0 0 102 32" preserveAspectRatio="none">
    <path d={path} vectorEffect="non-scaling-stroke" stroke="currentColor" strokeWidth="1.4" fill="none" />
  </svg>
}

function contributing(rows:Row[],metric:string) {
  const fields:Record<string,string[]> = {
    profit:['revenue','expense'],gross_profit:['revenue','cogs'],margin:['profit','revenue','expense'],
    gross_margin:['gross_profit','revenue','cogs'],roi:['profit','revenue','expense','investment'],
    cash_flow:['inflow','outflow'],budget_variance:['expense','budget'],expense_ratio:['expense','revenue'],
  }
  const derived = !rows.some(row => numeric(row[metric]))
  return rows.filter(row => numeric(row[metric]) || (derived && fields[metric]?.some(k => numeric(row[k]))))
}

export function Kpis({metrics,analysis,rows,currency,onDrill}:Props) {
  if (!metrics.length) return null
  const {totals,periods,changes} = analysis
  const latest = periods.at(-1)?.period, previous = periods.at(-2)?.period
  return <div className="ma-kpis">{metrics.map(key => {
    const delta = changes[key]
    const favorable = delta > 0 !== isCost(key)
    const exact = format(totals[key],key,currency)
    const full = label(key) + ' · ' + exact
    const comparison = numeric(delta) && latest && previous
      ? periodLabel(latest) + ' vs. ' + periodLabel(previous) : ''
    return <button key={key} type="button" className="panel ma-kpi"
      title={full + (comparison ? '\n' + comparison : '')}
      onClick={() => onDrill(contributing(rows,key),full)}>
      <span className="ma-kpi-name">{label(key)}</span>
      <strong>{exact.length > 12 ? format(totals[key],key,currency,true) : exact}</strong>
      <span className="ma-kpi-bottom">
        {comparison ? <span className={delta === 0 ? '' : favorable ? 'ma-good' : 'ma-bad'}>
          {delta > 0 ? <TrendingUp size={14}/> : delta < 0 ? <TrendingDown size={14}/> : null}
          {delta > 0 ? '+' : ''}{delta.toLocaleString('en-US',{maximumFractionDigits:2})}%
        </span> : <span>Selected range</span>}
        <Spark values={periods.slice(-40).map(p => defined(p[key]))}/>
      </span>
    </button>
  })}</div>
}
