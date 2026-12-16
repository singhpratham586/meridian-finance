import {useEffect,useState} from 'react'
import {Download,Printer} from 'lucide-react'
import {filter,type Filters} from './filters'
import {calculate} from './engine'
import {format,label} from './format'
import type {Dataset,Result,Row,Page,Grain} from './types'
import type {ExportKind} from './exports'
import './tools.css'

type Props={data:Dataset;datasets:Dataset[];rows:Row[];result:Result;grain:Grain;filters:Filters;go:(p:Page)=>void}
export default function Reports({data,datasets,rows,result,grain,filters,go}:Props){
 const [picked,pick]=useState(''),[busy,start]=useState(false),[error,fail]=useState('')
 const [comparison,save]=useState<Result>()
 const other=datasets.find(d=>d.id===picked)
 useEffect(()=>{
   save(undefined);fail('')
   if(!other)return
   let alive=true
   const subset=filter(other.rows,filters)
   if(!subset.length){fail('The second dataset has no records matching these filters.');return}
   calculate(subset,grain).then(r=>{if(alive)save(r)}).catch(()=>{if(alive)fail('The second dataset could not be calculated.')})
   return ()=>{alive=false}
 },[other,filters,grain])
 async function run(kind:ExportKind){
   start(true);fail('')
   try{await (await import('./exports')).exportFile(kind,data,rows,result)}
   catch{fail('Export failed. Try a smaller date range or another format.')}
   finally{start(false)}
 }
 const files:Record<ExportKind,string>={report:'Performance · XLSX',summary:'Summary · TXT',pptx:'Presentation · PPTX',csv:'Data · CSV',xlsx:'Data · XLSX'}
 return <div className="tools report">
   <section className="panel noPrint"><h2>Export selected records</h2>
     <div className="actionRow">
       {Object.entries(files).map(([key,name])=><button className="btn" key={key} disabled={busy} onClick={()=>run(key as ExportKind)}><Download/>{name}</button>)}
       <button className="btn" onClick={()=>window.print()}><Printer/>Print / Save PDF</button>
     </div>
     {busy&&<p>Preparing file…</p>}
   </section>
   <section className="panel">
     <h2>{data.name} · {data.currency}{data.demo?' · Demo':''}</h2>
     <p>{result.summary}</p>
     <div className="actionRow noPrint"><select aria-label="Compare with another dataset" value={picked} onChange={e=>pick(e.target.value)}>
       <option value="">Compare with…</option>
       {datasets.filter(d=>d.id!==data.id).map(d=><option value={d.id} key={d.id}>{d.name} · {d.currency}{d.demo?' (demo)':''}</option>)}
     </select><button className="btn" onClick={()=>go('upload')}>Import another file</button></div>
     {error&&<p role="alert" className="loss">{error}</p>}
     <div className="tableScroll"><table><thead><tr><th>Metric</th><th>{data.name} ({data.currency})</th>
       {other&&<><th>{other.name} ({other.currency})</th>{other.currency===data.currency&&<th>Difference</th>}</>}</tr></thead><tbody>
       {Object.entries(result.totals).map(([k,v])=>{
          const b=comparison?.totals[k]
          return <tr key={k}><td>{label(k)}</td><td>{format(v,k,data.currency)}</td>
            {other&&<><td>{format(b,k,other.currency)}</td>{other.currency===data.currency&&<td>{b==null?'—':format(v-b,k,data.currency)}</td>}</>}</tr>
       })}
     </tbody></table></div>
     {result.warnings.map(w=><p key={w} className="hint">{w}</p>)}
   </section>
   {result.insights.map((i,n)=><section key={n} className="panel"><h2>{i.title}</h2><p>{i.detail}</p><p className="hint">{i.evidence}</p></section>)}
 </div>
}
