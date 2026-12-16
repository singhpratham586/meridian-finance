import {useMemo} from 'react'
import {Activity,ChevronRight,ChartNoAxesColumn,MapPin,TrendingDown,TrendingUp,Radio,MousePointer2,Mouse} from 'lucide-react'
import type {Dataset,Theme,Row,Result,Page} from '../types'
import {label,format} from '../format'
import {locationOf} from '../places'
import {Earth} from './Earth'
import {sphere} from './geometry'
import {Spark,Flow} from './Minis'
import './atlas.css'

type Props={data:Dataset;rows:Row[];result?:Result;theme:Theme;go:(p:Page)=>void;drill:(rows:Row[],title:string)=>void}
export function Atlas({data,rows,result,theme,go,drill}:Props) {
  const currency=data.currency
  const metric=Object.keys(result?.totals??{})[0]||'revenue'
  const hubs=useMemo(()=>Object.entries(result?.sites||{}).flatMap(([name,value])=>{
    const coord=locationOf(name)
    return coord?[{name,value,point:sphere(...coord)}]:[]
  }).slice(0,35),[result])
  const dimension=['region','department','category','source'].find(k=>result?.breakdowns[k]?.length)
  const groups=(dimension&&result?result.breakdowns[dimension]:[]).filter(g=>typeof g[metric]==='number').sort((a,b)=>Number(b[metric])-Number(a[metric])).slice(0,5)
  const change=result?.changes[metric],total=result?.totals[metric]
  const rising=Number(change)>=0
  const recent=useMemo(()=>rows.filter(r=>typeof r[metric]==='number').sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).slice(0,5),[rows,metric])
  const heading=(id:string)=>id==='revenue'?'Total revenue':'Total '+label(id).toLowerCase()
  const loading=<div className="loading" aria-label="Calculating"><i/><i/><i/></div>
  return <section className="atlas">
    <div className="amiddle">
      <Earth focusImported={!data.demo} theme={theme} metric={metric} currency={currency} hubs={hubs} onOpen={name=>drill(rows.filter(r=>(r.city||r.region)===name),name)}/>
      <div className="help">{result&&!hubs.length?<span>No mapped locations in this selection</span>:<><MousePointer2/>Drag to rotate<span>·</span><Mouse/>Scroll to zoom</>}</div>
    </div>
    <aside className="aleft">
      <article className="instrument total">
        <button className="ihead" onClick={()=>go('overview')}><Activity/>{heading(metric)}<ChevronRight/></button>
        {!result?loading:<>
          <div className="money" title={format(total,metric,currency)}>{format(total,metric,currency,Math.abs(total??0)>=1e9 || (total!=null && !Number.isInteger(total) && Math.abs(total)>1e6))}</div>
          <div className="delta">{change!=null?<><b className={rising?'gain':'loss'}>{rising?<TrendingUp/>:<TrendingDown/>}{Math.abs(change).toFixed(1)}%</b>latest vs prior month</>:<span>{rows.length.toLocaleString()} entries</span>}</div>
          <Spark points={result.trend||[]} currency={currency} metric={metric} open={(start,end)=>drill(rows.filter(r=>r.date!=null&&r.date>=start&&r.date<=end),start+' – '+end)}/>
        </>}
      </article>
      <article className="instrument regions">
        <button className="ihead" onClick={()=>go('analytics')}><MapPin/>{dimension?'Top '+(dimension==='category'?'categories':dimension+'s'):'Key figures'}<ChevronRight/></button>
        {!result?loading:groups.length?<div className="rlist">{groups.map((g,i)=>{
          const share=total?100*Number(g[metric])/total:undefined
          return <button key={g.label} onClick={()=>drill(rows.filter(r=>r[dimension!]===g.label),g.label)}>
            <div><span>{g.label}</span><b>{share!=null?share.toFixed(1)+'%':format(Number(g[metric]),metric,currency,true)}</b></div>
            <div className="track"><i style={{width:Math.min(100,100*Math.abs(Number(g[metric]))/Math.max(1,...groups.map(row=>Math.abs(Number(row[metric])))))+'%',opacity:1-i*.115}}/></div>
          </button>
        })}</div>:<div className="rlist">{Object.entries(result.totals).slice(0,5).map(([k,v])=><button key={k} onClick={()=>go('analytics')}><div><span>{label(k)}</span><b>{format(v,k,currency,true)}</b></div></button>)}</div>}
      </article>
    </aside>
    <aside className="aright">
      <article className="instrument cash">
        <button className="ihead" onClick={()=>go('analytics')}><ChartNoAxesColumn/>{result?.totals.cash_flow!=null?'Cash flow':'Monthly activity'}<ChevronRight/></button>
        {result?<Flow result={result} currency={currency} drill={p=>drill(p==='Total'?rows:rows.filter(r=>String(r.date).startsWith(p)),p)}/>:loading}
      </article>
      <article className="instrument recent">
        <button className="ihead" onClick={()=>go('explorer')}><Radio/>Recent activity<ChevronRight/></button>
        {!result?loading:<div className="alist">{recent.map((r,i)=><button key={i} onClick={()=>drill([r],'Entry details')}>
          <div className="pixel" aria-hidden="true">{Array.from({length:25},(_,n)=><i key={n} style={{opacity:Math.sin((Math.abs(n%5-2)+Math.floor(n/5)*7+1)*(i+4))>.03?1:.13}}/>)}</div>
          <div><span>{r.city||r.source||r.region||r.category||label(metric)}</span><small>{r.date?String(r.date):label(metric)}</small></div>
          <b>{format(Number(r[metric]),metric,currency,Math.abs(Number(r[metric]))>999999)}</b>
        </button>)}</div>}
      </article>
    </aside>
  </section>
}

