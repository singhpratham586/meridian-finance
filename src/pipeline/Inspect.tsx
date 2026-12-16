import {Check, Minus} from 'lucide-react'
import type { Result, Row } from '../types'
import { label, format } from '../format'
import { periodLabel } from '../analytics/model'
import type { Ledger } from './sample'

const money=(n:number)=>format(n,'revenue','USD')

function LedgerTable({ledger,selection,filtering}:{ledger:Ledger;selection:Row[];filtering:boolean}){
  const columns=ledger.review.settings.columns
  return <div className="tableWrap" tabIndex={0} role="region" aria-label="Sample records">
    <table className="ledger">
      <thead><tr>{filtering&&<th>Keep</th>}
        {columns.map(c=><th key={c.name}>{c.name}</th>)}</tr></thead>
      <tbody>{ledger.rows.map((r,i)=>{
        const keep=selection.includes(r)
        return <tr key={i} className={filtering&&!keep?'excluded':''}>
          {filtering&&<td>{keep?<Check className="gain" aria-label="Included"/>:<Minus aria-label="Excluded"/>}</td>}
          {columns.map(c=><td key={c.name} data-field={c.name}>{r[c.role]}</td>)}
        </tr>
      })}</tbody>
    </table>
  </div>
}

function Metrics({result}:{result:Result}){
  return <dl className="metrics">{['revenue','expense','profit','margin'].map(key=>
    <div key={key}><dt>{label(key)}</dt><dd>{format(result.totals[key],key,'USD')}</dd></div>)}</dl>
}

function RevenueChart({result}:{result:Result}){
  const future=result.forecast.revenue??[]
  const series=[
    ...result.periods.map(p=>({label:p.period,amount:Number(p.revenue),projected:false})),
    ...future.map(p=>({label:p.period,amount:p.value,projected:true}))
  ]
  const top=Math.max(...series.map(p=>p.amount),1)
  return <figure>
    <figcaption>Monthly revenue <span><i/>Recorded</span>{!!future.length&&<span><i className="projected"/>Forecast</span>}</figcaption>
    <div className="bars">{series.map(p=><div key={p.label} className="barCol">
      <strong>{money(p.amount)}</strong>
      <div className={'bar'+(p.projected?' projected':'')} style={{height:(70*p.amount/top)+'%'}}/>
      <small>{periodLabel(p.label).split(' ')[0]}</small>
    </div>)}</div>
    <p className="hint">{future.length?
      'The six recorded months form a straight line. A linear fit projects the next three months, shown in orange.':
      'Only three months remain. Meridian needs six consecutive months to show a monthly forecast.'}</p>
  </figure>
}

type Props={step:number;ledger:Ledger;selection:Row[];result?:Result}
export function Inspect({step,ledger,selection,result}:Props){
  const {review,rows}=ledger
  switch(step){
    case 0:return <>
      <h2>Read the spreadsheet</h2>
      <p>A browser worker checks the file type and size, then reads the headers and cells. This fictional USD ledger contains {rows.length} monthly entries from January through June 2025.</p>
      <LedgerTable ledger={ledger} selection={selection} filtering={false}/>
    </>
    case 1:return <>
      <h2>Recognize financial fields</h2>
      <p>Meridian matches headers and cell types to financial roles. The sample has {review.issues.missing} missing values, {review.issues.invalid} invalid entries and {review.issues.duplicates} duplicate rows. Its currency is set to USD.</p>
      <div className="tableWrap"><table>
        <thead><tr><th>Column</th><th>Type</th><th>First value</th><th>Role</th></tr></thead>
        <tbody>{review.settings.columns.map((col,i)=><tr key={col.name}>
          <td>{col.name}</td><td>{col.kind}</td><td>{review.sample[0][i]}</td><td>{label(col.role)}</td>
        </tr>)}</tbody>
      </table></div>
    </>
    case 2:return <>
      <h2>{selection.length} of {rows.length} rows selected</h2>
      <p>Change the city above to choose which rows reach Python. The full ledger stays intact. London covers the first quarter and Mumbai covers the second.</p>
      <LedgerTable ledger={ledger} selection={selection} filtering/>
    </>
  }
  if(!result)return <div className="pending" role="status">Running Python in your browser…</div>
  const {revenue,expense,profit,margin}=result.totals
  if(step===3)return <>
    <h2>Calculate profit and margin</h2>
    <p>Meridian sends the selected rows to a second worker running Python. This ledger has no reported profit column, so the engine subtracts recorded expenses from revenue.</p>
    <Metrics result={result}/>
    <div className="equations">
      <p>Net profit <code>{money(revenue)} − {money(expense)} = {money(profit)}</code></p>
      <p>Net margin <code>{money(profit)} ÷ {money(revenue)} × 100 ≈ {format(margin,'margin','USD')}</code></p>
    </div>
  </>
  return <>
    <h2>Explore the results</h2>
    <p>The dashboard, Copilot and reports share the selected records. Change the city to recalculate the figures and see when forecasting becomes available.</p>
    <Metrics result={result}/>
    <RevenueChart result={result}/>
  </>
}
