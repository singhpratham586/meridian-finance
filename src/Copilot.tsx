import {useEffect,useRef,useState} from 'react'
import {Sparkles,SendHorizontal} from 'lucide-react'
import type {Row,Grain,Dataset,Result,Answer} from './types'
import {query} from './engine'
import {format} from './format'
import './tools.css'

const operations=['Summarize this dataset','Compare quarters','Identify unusual transactions','Forecast revenue','Show expense by department','Where can I reduce expenses?','Top five revenue sources','Why did revenue change?','What are my risks?','Forecast cash flow','Show expense trends','Compare profit by region']
type Model={availability:()=>Promise<string>;create:(options:object)=>Promise<{prompt:(p:string,opts:object)=>Promise<string>;destroy:()=>void}>}
const model=(globalThis as typeof globalThis & {LanguageModel?:Model}).LanguageModel
// Only use an already-installed local model for routing. It never receives worksheet content.
async function interpret(q:string){
  if(!model || /\d/.test(q))return q
  const session=await model.create({signal:AbortSignal.timeout(9000)})
  try{
    const response=await session.prompt('Pick the closest financial question by meaning. Use "other" when not a match. Options: '+JSON.stringify(operations)+'\nQuestion: '+JSON.stringify(q),{
      responseConstraint:{type:'string',enum:[...operations,'other']}
    })
    const intent=JSON.parse(response)
    return operations.includes(intent)?intent:q
  }finally{session.destroy()}
}
type Turn={question:string;used?:string;reply:Answer}
export default function Copilot({rows,grain,data,result}:{rows:Row[];grain:Grain;data:Dataset;result:Result}){
  const [q,edit]=useState(''),[turns,set]=useState<Turn[]>([]),[busy,wait]=useState(false)
  const [supported,enable]=useState(false)
  const end=useRef<HTMLDivElement>(null)
  useEffect(()=>{model?.availability().then(v=>enable(v==='available')).catch(()=>{})},[])
  useEffect(()=>{if(turns.length)end.current?.scrollIntoView({block:'nearest'})},[turns])
  async function send(text:string){
    const question=text.trim()
    if(!question||busy)return
    wait(true);edit('')
    try{
      let reply=await query(rows,grain,question),used=question
      if(supported && reply.answer.startsWith('Ask for a summary')){
        used=await interpret(question).catch(()=>question)
        if(used!==question)reply=await query(rows,grain,used)
      }
      set(t=>[...t,{question,used,reply}])
    }catch{set(t=>[...t,{question,reply:{answer:'Unable to complete this calculation. Retry with fewer rows.'}}])}
    finally{wait(false)}
  }
  return <section className="tools chat panel">
    <div className="chatHeader"><Sparkles/><span>{supported?'On-device model + Python':'Local question matching + Python'}</span><span>{rows.length.toLocaleString()} rows · {data.currency}</span></div>
    <div className="chatBody" aria-live="polite">
      {!turns.length&&<div className="welcome"><img src="/meridian.svg" width={66} alt=""/><h2>Ask about {data.name}</h2><p className="hint">{result.summary}</p></div>}
      {turns.map(({question,used,reply},i)=>{
        const max=Math.max(1,...(reply.chart||[]).map(p=>Math.abs(p.value)))
        return <div className="exchange" key={i}>
          <p className="question">{question}</p>
          {used&&used!==question&&<small>Interpreted as “{used}”</small>}
          <p>{reply.answer}</p>
          {reply.chart?.map((p,j)=><div key={j} className="botbar"><span>{p.label}</span><i style={{width:Math.abs(p.value)*100/max+'%',background:p.value<0?'var(--red)':'var(--accent)'}}/><b>{format(p.value,reply.metric||'amount',data.currency,true)}</b></div>)}
          {!!reply.table?.length&&<details><summary>Calculation details</summary><div className="tableScroll"><table><thead><tr>{Object.keys(reply.table[0]).map(k=><th key={k}>{k}</th>)}</tr></thead>
            <tbody>{reply.table.map((r,j)=><tr key={j}>{Object.keys(reply.table![0]).map(k=><td key={k}>{typeof r[k]==='number'?r[k].toLocaleString('en-US',{maximumFractionDigits:2}):r[k]??'—'}</td>)}</tr>)}</tbody></table></div></details>}
        </div>
      })}
      {busy&&<p>Calculating…</p>}<div ref={end}/>
    </div>
    <div className="suggestions">{operations.slice(0,5).map(v=><button key={v} disabled={busy} className="btn" onClick={()=>send(v)}>{v}</button>)}</div>
    <form onSubmit={e=>{e.preventDefault();send(q)}}>
      <input aria-label="Financial question" placeholder="Ask a question about the selected records…" maxLength={1024} value={q} onChange={e=>edit(e.target.value)}/>
      <button className="btn primary" disabled={busy||!q.trim()} aria-label="Send question"><SendHorizontal/></button>
    </form>
  </section>
}
