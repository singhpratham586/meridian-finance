import { useMemo, useState } from 'react'
import { ChartNoAxesCombined, Info, Printer } from 'lucide-react'
import type { Dataset, Grain, Result, Row, Theme } from '../types'
import { ChartPanel } from './ChartPanel'
import { Customize } from './Customize'
import { Evidence } from './Evidence'
import { Kpis } from './Kpis'
import { activeLayout, loadLayout, type Layout } from './layout'
import { periodLabel, profile, type Profile, type View } from './model'
import './charts.css'
import './analysis.css'

type Props = {
  page:View
  data:Dataset
  analysis:Result
  rows:Row[]
  grain:Grain
  theme:Theme
  onDrill:(rows:Row[],title:string) => void
}
type DashboardProps = Props & {preferences:string; info:Profile}
const defaultSettings = {}

function Dashboard({data,page,analysis,rows,grain,theme,onDrill,preferences,info}:DashboardProps) {
  const [layout,setLayout] = useState<Layout>(() => loadLayout(preferences))
  const [persisted,setPersisted] = useState(true)
  const save = (next:Layout) => {
    setLayout(next)
    try {
      localStorage.setItem(preferences,JSON.stringify(next))
      setPersisted(true)
    } catch {
      setPersisted(false)
    }
  }
  const active = activeLayout(page,info,layout)
  const currency = data.currency
  const {periods,changes,warnings} = analysis
  const latest = periods.at(-1), previous = periods.at(-2)
  const forecast = page === 'forecast'
  if (forecast && !info.projected.length) return <div className="panel ma-empty">
    <ChartNoAxesCombined size={24}/>
    <h3>More history needed</h3>
    <p>Choose a date range with at least six consecutive periods of revenue, expenses, profit or cash flow.
      {grain !== 'month' && ' Try grouping by month.'}</p>
  </div>

  return <div className="ma-dashboard">
    <p className="ma-print-title">{data.name}{data.demo && ' · Demo'} · {currency} · {rows.length.toLocaleString()} records</p>
    <div className="ma-topline">
      <p>
        {forecast ? 'Estimates for the next three ' + grain + 's' :
          active.kpis.length && latest && previous && Object.keys(changes).length ?
            'Selected range · Changes compare ' + periodLabel(latest.period) + ' with ' + periodLabel(previous.period)
            : 'Selected range · ' + rows.length.toLocaleString() + ' records'}
      </p>
      <div className="ma-actions ma-no-print">
        <button className="square" title="Print or save as PDF" aria-label="Print or save as PDF" onClick={() => window.print()}>
          <Printer/>
        </button>
        <Customize view={page} profile={info} active={active} layout={layout} save={save} persisted={persisted}/>
      </div>
    </div>
    <Kpis metrics={active.kpis} analysis={analysis} currency={currency} rows={rows} onDrill={onDrill}/>
    <div className="ma-grid">
      {active.visible.map(id => <section key={id} className={'panel ma-widget ma-' + id + ' ma-' + active.width(id)}>
        {id === 'insights' || id === 'statistics' || id === 'ledger' || id === 'anomalies' || id === 'scenarios' ?
          <Evidence id={id} analysis={analysis} rows={rows} grain={grain} currency={currency}
            onDrill={onDrill} timed={info.timed}/> :
          <ChartPanel id={id} ctx={{analysis,rows,grain,currency,theme,profile:info,settings:layout.charts?.[id] ?? defaultSettings}}
            onDrill={onDrill} update={settings => save({...layout,charts:{...layout.charts,[id]:settings}})}/>}
      </section>)}
    </div>
    {!active.visible.length && <div className="panel ma-empty">
      <h3>No visible widgets</h3>
      <p>Choose widgets under Customize or restore the suggested layout for this selection.</p>
      <button className="btn" onClick={() => save({})}>Restore layout</button>
    </div>}
    {(forecast || warnings.length > 0) && <aside className="ma-method">
      <Info size={16}/>
      <div>{forecast && <p>{analysis.assumptions}</p>}
        {warnings.map(w => <p key={w}>{w}</p>)}
      </div>
    </aside>}
  </div>
}

export function Analysis(props:Props) {
  const {analysis,rows,page} = props
  const info = useMemo(() => profile(analysis,rows),[analysis,rows])
  if (!rows.length || !info.metrics.length) return <div className="panel ma-empty">
    <ChartNoAxesCombined size={24}/>
    <h3>{rows.length ? 'No mapped values' : 'No matching records'}</h3>
    <p>{rows.length ? 'Import a file with at least one numeric measure.' : 'Expand your date range or clear your filters.'}</p>
  </div>
  // Only canonical measure names and layout choices persist, never file names or row content.
  const preferences = ['meridian','layout',page,...info.metrics,...info.dimensions].join('.')
  return <Dashboard key={preferences} {...props} info={info} preferences={preferences}/>
}
