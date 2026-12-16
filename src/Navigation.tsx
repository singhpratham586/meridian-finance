import {useEffect,useRef,useState} from 'react'
import { CalendarDays,ChartSpline,ChevronDown,ChevronsLeft,ChevronsRight,Check,Database,FileText,Globe2,LayoutGrid,Menu,Settings,SlidersHorizontal,Sparkles,Table2,TrendingUp,UploadCloud,X } from 'lucide-react'
import {bounds,dimensions,initialFilters,relativeRange,unique,type Filters} from './filters'
import type {Page,Dataset,Grain} from './types'
import {label} from './format'

const pages=[
 ['globe',Globe2,'Globe'],['overview',LayoutGrid,'Dashboard'],['analytics',ChartSpline,'Analytics'],
 ['forecast',TrendingUp,'Forecast'],['explorer',Table2,'Data explorer'],['copilot',Sparkles,'AI Copilot'],
 ['reports',FileText,'Reports'],['settings',Settings,'Settings'],['upload',UploadCloud,'Upload data']
] as const
export function Navigation({page,go,collapsed,collapse}:{page:Page;go:(p:Page)=>void;collapsed:boolean;collapse:()=>void}){
 const [menu,open]=useState(false)
 const globe=page==='globe'
 const goto=(p:Page)=>{go(p);open(false)}
 return <header className={globe?'topbar':'sidebar'}>
  <button className="brand" onClick={()=>goto('globe')}><img alt="" src="/meridian.svg"/><span>Meridian</span></button>
  <nav className={menu?'mobileOpen':''}>{pages.map(([p,Icon,text])=>
    <button key={p} className={'link '+p} title={text} aria-current={page===p?'page':undefined} onClick={()=>goto(p)}><Icon/><span>{text}</span></button>)}
    <button className="link collapse" onClick={collapse} title={collapsed?'Expand sidebar':'Collapse sidebar'}>{collapsed?<ChevronsRight/>:<ChevronsLeft/>}<span>Collapse</span></button>
  </nav>
  <div className="rightNav">
    <button title="Settings" aria-label="Settings" className="square" onClick={()=>goto('settings')}><Settings/></button>
    <button className="btn primary" onClick={()=>goto('upload')}><UploadCloud/>Upload data</button>
  </div>
  <button className="square burger" aria-label="Toggle navigation" onClick={()=>open(!menu)}>{menu?<X/>:<Menu/>}</button>
 </header>
}
const date=(s:string)=>s?new Date(s+'T00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'…'
type BarProps={data:Dataset;datasets:Dataset[];select:(id:string)=>void;go:(p:Page)=>void;page:Page;filters:Filters;update:(f:Filters)=>void;grain:Grain;setGrain:(g:Grain)=>void}
export function Toolbar({data,datasets,select,go,page,filters:f,update,grain,setGrain}:BarProps){
  const [panel,toggle]=useState('')
  const ref=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    function close(e:Event){if(!ref.current?.contains(e.target as Node))toggle('')}
    const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')toggle('')}
    document.addEventListener('pointerdown',close);document.addEventListener('keydown',esc)
    return ()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',esc)}
  },[])
  const show=(p:string)=>toggle(panel===p?'':p)
  const globe=page==='globe'
  const isDashboard=page==='overview'
  const {min,max}=bounds(data.rows)
  const dims=dimensions(data.rows)
  const title=globe?'Global overview':isDashboard?data.name:pages.find(([p])=>p===page)?.[2]
  return <div className="toolbar" ref={ref}>
    <h1 title={title}>{title}</h1>
    {!['upload','settings'].includes(page)&&<>
    <div className="relative">
      <button className="dataset" onClick={()=>show('data')} aria-expanded={panel==='data'}><i/>{data.demo?'Demo data':isDashboard?'My data':data.name}<ChevronDown/></button>
      {panel==='data'&&<div className="popover panel datasets">
        {datasets.map(d=><button key={d.id} onClick={()=>{select(d.id);toggle('')}}><Database/><span>{d.name}{d.demo?' · Demo':''}<small>{d.rows.length.toLocaleString()} rows · {d.currency}</small></span>{data.id===d.id&&<Check/>}</button>)}
        <button onClick={()=>go('upload')}><UploadCloud/>Upload dataset</button>
      </div>}
    </div>
    <div className="filterset">
      {max&&!globe&&page!=='explorer'&&<select aria-label="Reporting period" value={grain} onChange={e=>setGrain(e.target.value as Grain)}>
        <option value="month">Monthly</option><option value="quarter">Quarterly</option><option value="year">Annual</option>
      </select>}
      {max&&<button className="btn period" onClick={()=>show('when')}><CalendarDays/>{f.from||f.to?date(f.from)+' – '+date(f.to):'All dates'}<ChevronDown/></button>}
      {dims.length>0&&<button className={'btn refine'+(f.match?' applied':'')} onClick={()=>show('what')}><SlidersHorizontal/>{f.match||'Filters'}</button>}
      {panel==='when'&&<div className="popover panel dates">
        <div>{[1,3,6,12,0].map(n=><button key={n} className="btn" onClick={()=>{update({...f,...(n?relativeRange(max,n):{from:'',to:''})});toggle('')}}>{n===12?'1Y':n?n+'M':'All'}</button>)}</div>
        <label>From<input type="date" min={min} max={max} value={f.from} onChange={e=>update({...f,from:e.target.value})}/></label>
        <label>To<input type="date" min={min} max={max} value={f.to} onChange={e=>update({...f,to:e.target.value})}/></label>
        <button className="btn primary" onClick={()=>toggle('')}>Done</button>
      </div>}
      {panel==='what'&&<div className="popover panel dates">
        <label>Filter by<select value={f.by||dims[0]} onChange={e=>update({...f,by:e.target.value,match:''})}>{dims.map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>
        <label>Value<select value={f.match} onChange={e=>update({...f,by:f.by||dims[0],match:e.target.value})}><option value="">All</option>{unique(data.rows,f.by||dims[0]).map(v=><option key={v}>{v}</option>)}</select></label>
        <button className="btn" onClick={()=>{update(initialFilters());toggle('')}}>Clear all filters</button>
        <button className="btn primary" onClick={()=>toggle('')}>Done</button>
      </div>}
    </div>
    </>}
  </div>
}
export function Footer({rows,currency}:{rows:number;currency:string}){
 const [now,set]=useState(new Date())
 useEffect(()=>{const id=setInterval(()=>set(new Date()),1000);return ()=>clearInterval(id)},[])
 return <footer><span><i/>System online</span><b/><span>{rows.toLocaleString()} records</span><span className="push">{currency}</span><b/><time>{now.toISOString().slice(11,19)} UTC</time></footer>
}
