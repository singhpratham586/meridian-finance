import { useState, type ReactNode } from 'react'
import { ChevronDown, ScanLine } from 'lucide-react'
import type { Grain, Result, Row } from '../types'
import { format } from '../format'
import { defined, isCost, label, periodLabel, periodOf, titles } from './model'
import './evidence.css'

type Props = {
  id:'insights'|'statistics'|'ledger'|'anomalies'|'scenarios'
  analysis:Result
  rows:Row[]
  currency:string
  grain:Grain
  onDrill:(rows:Row[],title:string) => void
  timed:string[]
}

function Table({headers,children}:{headers:string[];children:ReactNode}) {
  return <div className="ma-scroll" tabIndex={0}>
    <table>
      <thead><tr>{headers.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>
}

function Insights({analysis}:{analysis:Result}) {
  const [all,setAll] = useState(false)
  const {summary,insights} = analysis
  return <div className="ma-insights">
    <p>{summary}</p>
    {insights.map((item,index) =>
      <article className={!all && index >= 4 ? 'ma-extra' : ''} key={index}>
        <h4><i className={item.kind}/>{item.title}</h4>
        <p>{item.detail}</p>
        <details>
          <summary>View calculation <ChevronDown size={14}/></summary>
          <p>{item.evidence}</p>
        </details>
      </article>)}
    {insights.length > 4 && <button className="btn ma-no-print" onClick={() => setAll(v => !v)}>
      {all ? 'Show fewer' : 'Show all ' + insights.length + ' findings'}
    </button>}
  </div>
}

export function Evidence({id,analysis,rows,currency,grain,onDrill,timed}:Props) {
  const {stats,periods,forecast,anomalies} = analysis
  const [limit,setLimit] = useState(100)
  const count = id === 'ledger' ? periods.length : id === 'anomalies' ? anomalies.length : 0
  const fmt = (value:unknown,k:string) => format(defined(value),k,currency)
  const columns = ['mean','median','stddev','variance','min','max']
  return <>
    <header className="ma-head">
      {id === 'insights' && <ScanLine size={16}/>}<h3>{titles[id]}</h3>
    </header>
    {id === 'insights' && <Insights analysis={analysis}/>}
    {id === 'statistics' && <>
      <Table headers={['Measure','Count','Mean','Median','Std. dev.','Variance','Min','Max']}>
        {Object.entries(stats).map(([key,s]) => <tr key={key}>
          <th scope="row">{label(key)}</th><td>{s.count.toLocaleString()}</td>
          {columns.map(c => <td key={c}>{c === 'variance' ? fmt(s[c],'value') : fmt(s[c],key)}</td>)}
        </tr>)}
      </Table>
      <p className="ma-hint">Population statistics use available row values for each measure. Variance is in squared units.</p>
    </>}
    {id === 'ledger' && <Table headers={[label(grain),...timed.map(label)]}>
      {periods.slice(-limit).reverse().map(p => <tr key={p.period}>
        <th scope="row"><button onClick={() => onDrill(
          rows.filter(row => periodOf(row.date,grain) === p.period),periodLabel(p.period))}>
          {periodLabel(p.period)}
        </button></th>
        {timed.map(k => <td key={k}>{fmt(p[k],k)}</td>)}
      </tr>)}
    </Table>}
    {id === 'scenarios' && <>
      <Table headers={['Measure',label(grain),'Downside','Expected','Upside']}>
        {Object.entries(forecast).flatMap(([k,series]) => series.map(p =>
          <tr key={k+p.period}>
            <th scope="row">{label(k)}</th><td>{periodLabel(p.period)}</td>
            <td className="ma-bad">{fmt(isCost(k) ? p.high : p.low,k)}</td>
            <td>{fmt(p.value,k)}</td>
            <td className="ma-good">{fmt(isCost(k) ? p.low : p.high,k)}</td>
          </tr>))}
      </Table>
      <p className="ma-hint">Higher costs and outflows are downside scenarios. Lower values for those measures are upside scenarios.</p>
    </>}
    {id === 'anomalies' && <>
      <Table headers={['Record','Date','Measure','Value','Distance']}>
        {anomalies.slice(0,limit).map(({index,metric,value,score}) => <tr key={index+metric}>
          <th scope="row"><button onClick={() => onDrill([rows[index]],label(metric) + ' · ' + fmt(value,metric))}>
            Record {index+1}
          </button></th>
          <td>{rows[index]?.date ?? '—'}</td><td>{label(metric)}</td>
          <td>{fmt(value,metric)}</td><td>{score.toFixed(2)} σ</td>
        </tr>)}
      </Table>
      <p className="ma-hint">Ranked by distance from the median in robust standard deviations. Review entries above 3.5.</p>
    </>}
    {limit < count && <button className="btn ma-more ma-no-print" onClick={() => setLimit(n => n+100)}>
      Show {Math.min(100,count-limit)} more
    </button>}
  </>
}
