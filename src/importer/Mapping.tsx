import { ChartNoAxesCombined, FileSpreadsheet, RotateCcw, TriangleAlert } from 'lucide-react'
import type { DateOrder } from './cells.ts'
import { currencies } from './cells.ts'
import type { Request, Review, Settings } from './review.ts'
import type { Role } from './schema.ts'
import { roles, names, numeric } from './schema.ts'

type Props = {
  file:string; review:Review; currency:string; busy:boolean
  send:(message:Request)=>void; onReset:()=>void; onCurrency:(code:string)=>void
}
const count = (n:number) => n.toLocaleString()
function notices(review:Review) {
  const {issues,settings,units,unlabelled,signed,repeated} = review
  const details:string[] = []
  if (repeated) details.push('Map only one column to ' + names[repeated] + '.')
  if (!settings.columns.some(c => numeric.has(c.role))) {
    details.push('Assign a numeric field such as Revenue, Expense or Amount to continue.')
  }
  if (units.length > 1) {
    details.push('Mixed currencies detected. Only rows in the selected currency will be imported. No conversion is applied.')
    if (unlabelled) details.push(count(unlabelled) + ' rows without a currency will be excluded.')
  } else if (units.length === 1 && unlabelled) {
    details.push('Amounts without a currency label are treated as ' + units[0] + '.')
  }
  if (issues.conflicts) details.push('Excluded rows with conflicting or unknown currencies (' + count(issues.conflicts) + '). Check currency fields and amounts.')
  if (issues.empty) details.push('Excluded rows without a valid measure (' + count(issues.empty) + ').')
  if (issues.invalid) details.push('Invalid numbers and dates are left blank.')
  if (signed) details.push('Positive amounts count as inflows and negative amounts as outflows when no separate cash columns exist.')
  const labels = settings.columns.filter(c => ['expense','outflow','inflow','cogs','opex'].includes(c.role))
  if (labels.length) details.push('These fields use absolute values for analysis — ' + labels.map(c => names[c.role]).join(', ') + '.')
  return details
}

export function Mapping({file,review,currency,busy,send,onReset,onCurrency}:Props) {
  const {settings,sheets,issues,counts,unlabelled,units,sample,repeated,total} = review
  const {columns,sheet,order,header,dedup} = settings
  const rows = (counts[currency] || 0) + (units.length < 2 ? unlabelled : 0)
  const details = notices(review)
  const patch = (next:Partial<Settings>) => send({type:'profile', settings:{...settings,...next}})
  const map = (index:number,role:Role) => patch({columns:columns.map((c,i) => i === index ? {...c,role} : c)})
  const chooseHeader = (input:HTMLInputElement) => {
    const next = input.valueAsNumber-1
    if (!Number.isInteger(next) || next < 0 || next >= total-1) {
      input.value = String(header+1)
    } else if (next !== header) send({ type:'sheet',index:sheet,header:next })
  }
  const metrics:[string,number][] = [
    ['Available rows',total-header-1],['Missing cells',issues.missing],
    ['Invalid cells',issues.invalid],['Duplicate rows',issues.duplicates],['Mixed formats',issues.inconsistent],
  ]
  return <section className="imp-review" aria-label="Review import" aria-busy={busy}>
    <div className="imp-row">
      <div className="imp-name"><FileSpreadsheet size={19}/><strong title={file}>{file}</strong></div>
      <button className="btn" onClick={onReset}>Change file</button>
    </div>
    <fieldset disabled={busy}>
      <div className="imp-options">
        <label>Worksheet
          <select value={sheet} onChange={e=>send({type:'sheet',index:Number(e.target.value)})}>
            {sheets.map((s,i) => <option key={i} value={i}>{s}</option>)}
          </select>
        </label>
        <label>Header row
          <input type="number" min={1} max={total-1} defaultValue={header+1} key={sheet+'-'+header}
            onBlur={e => chooseHeader(e.currentTarget)}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}/>
        </label>
        {review.localDates && <label>Date order
          <select value={order} onChange={e=>patch({order:e.target.value as DateOrder})}>
            <option value="DMY">Day / Month / Year</option>
            <option value="MDY">Month / Day / Year</option>
          </select>
        </label>}
        <label>{units.length ? 'Detected currency' : 'Currency for amounts'}
          <select value={currency} onChange={e=>onCurrency(e.target.value)} disabled={units.length === 1}>
            {(units.length ? units : currencies).map(code => <option key={code} value={code}>
              {code}{units.length > 1 ? ' · '+count(counts[code])+' rows' : ''}
            </option>)}
          </select>
        </label>
      </div>
      <div className="imp-profile panel">
        <dl>{metrics.map(([title,n],index) => <div key={title}>
          <dt>{title}</dt><dd className={n && index ? 'imp-warn' : ''}>{count(n)}</dd>
        </div>)}</dl>
        {issues.duplicates > 0 && <label className="imp-check"><input type="checkbox" checked={dedup}
          onChange={e => patch({dedup:e.target.checked})}/> Skip exact duplicate rows</label>}
        {details.length > 0 && <div className="imp-notes">
          {(issues.invalid > 0 || issues.conflicts > 0 || !!repeated || !rows) && <TriangleAlert size={17}/>}
          <p>{details.join(' ')}</p>
        </div>}
      </div>
      <div className="panel imp-columns">
        <div className="imp-row">
          <h2>Column mapping</h2>
          <button className="btn" onClick={()=>send({type:'sheet',index:sheet,header})}>
            <RotateCcw size={14}/> Reset mapping
          </button>
        </div>
        <div className="imp-grid" tabIndex={0} aria-label="Source data preview">
          <table>
            <thead><tr><th>Source column</th><th>Map to</th><th>Type</th>
              {sample.map((_,i) => <th key={i}>Row {header+i+2}</th>)}
            </tr></thead>
            <tbody>{columns.map(({name,kind,role},i) => <tr key={i}>
              <th scope="row" title={name}>{name}</th>
              <td><select className={role === 'ignore' || role === 'keep' ? 'imp-quiet' : ''}
                aria-label={'Map '+ name} value={role} aria-invalid={role === repeated}
                onChange={e => map(i,e.target.value as Role)}>
                {roles.map(r => <option key={r} value={r}>{names[r]}</option>)}
              </select></td>
              <td className="imp-quiet">{kind}</td>
              {sample.map((row,j) => <td key={j} title={String(row[i] ?? '')}>{row[i] ?? '—'}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </div>
      <div className="imp-row imp-confirm">
        <span role="status">{busy ? 'Updating preview…' : count(rows)+' rows ready to import'}</span>
        <button className="btn primary" disabled={!rows || !!repeated} onClick={()=>send({type:'finish',currency})}>
          <ChartNoAxesCombined size={16}/> Generate dashboard
        </button>
      </div>
    </fieldset>
  </section>
}
