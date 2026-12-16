import { useState } from 'react'
import type {Result} from '../types'
import {format,label} from '../format'
const short=(s:string)=>new Date(s+'T00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
export function Spark({points,currency,metric,open}:{points:NonNullable<Result['trend']>,currency:string,metric:string,open:(start:string,end:string)=>void}){
  const [active,set]=useState<number>()
  if(points.length<2)return <p className="hint">A trend needs multiple dated entries.</p>
  const values=points.map(d=>d.value),lo=Math.min(...values),hi=Math.max(...values)
  const y=(v:number)=>hi===lo?49:88-76*(v-lo)/(hi-lo)
  const x=(i:number)=>3+294*i/(points.length-1)
  const line=values.map((p,i)=>x(i)+','+y(p)).join(' ')
  const index=active??values.length-1,point=points[index]
  return <div className="mspark" role="group" aria-label={label(metric)+' trend'}>
    <svg viewBox="0 0 300 102" preserveAspectRatio="none" role="img" aria-label={label(metric)+' by date'}>
      <defs><linearGradient id="burn" x1="0" x2="0" y1="0" y2="1">
        <stop stopColor="var(--accent)" stopOpacity=".35"/><stop offset="1" stopColor="var(--accent)" stopOpacity="0"/></linearGradient>
      </defs>
      {[12,40,68,96].map(v=><path key={v} d={'M0 '+v+'h300'} stroke="var(--chart-line)" strokeDasharray="3 4"/>)}
      <polygon points={'3,100 '+line+' 297,100'} fill="url(#burn)"/>
      <polyline points={line} fill="none" stroke="var(--accent)" vectorEffect="non-scaling-stroke" strokeWidth="1.75" strokeLinejoin="round"/>
      <circle cx={x(index)} cy={y(values[index])} r="7" fill="var(--accent)" opacity=".25"/>
      <circle cx={x(index)} cy={y(values[index])} r="3.5" fill="var(--accent)"/>
    </svg>
    <div className="mstops" onMouseLeave={()=>set(undefined)}>{points.map((d,i)=>
      <button key={i} aria-label={short(d.start)+' '+format(d.value,metric,currency)} onFocus={()=>set(i)} onBlur={()=>set(undefined)} onMouseEnter={()=>set(i)} onClick={()=>open(d.start,d.end)}/>)}</div>
    {active!=null&&point&&<span className="minitip">{short(point.start)} – {short(point.end)} · {format(point.value,metric,currency,true)}</span>}
    <div className="maxis">{[...new Set([0,.33,.66,1].map(v=>short(points[Math.round(v*(points.length-1))].start)))].map(s=><span key={s}>{s}</span>)}</div>
  </div>
}
export function Flow({result,currency,drill}:{result:Result,currency:string,drill:(p:string)=>void}){
  const [hide,toggle]=useState('')
  const [first,second]=result.totals.inflow!=null && result.totals.outflow!=null?['inflow','outflow']:Object.keys(result.totals).slice(0,2)
  const periods=result.periods.slice(-12)
  const bars=(periods.length?periods:[{period:'Total',...result.totals} as Result['periods'][number]])
  const keys=[first,second].filter(Boolean)
  const high=Math.max(1,...bars.flatMap(p=>keys.map(k=>Math.abs(Number(p[k])||0))))
  return <>
    <div className="mlegend">{keys.map(k=><button key={k} className={hide===k?'off':''} onClick={()=>toggle(hide===k?'':k)}><i/>{label(k)}<b>{format(result.totals[k],k,currency,true)}</b></button>)}</div>
    <div className="mbars">{bars.map((p)=><button key={p.period} title={p.period+' · '+keys.map(k=>label(k)+' '+format(Number(p[k]),k,currency)).join(' / ')} onClick={()=>drill(p.period)}>
      {keys.map(k=><span key={k} style={{height:hide===k?'0%':Math.abs(Number(p[k])||0)*100/high+'%'}}/>)}</button>)}</div>
    <div className="maxis">{[...new Set([bars[0],bars.at(-1)!])].map(p=><span key={p.period}>{p.period}</span>)}</div>
  </>
}
