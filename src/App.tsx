import { lazy,Suspense,useEffect,useMemo,useRef,useState } from 'react'
import { X } from 'lucide-react'
import { example } from './demo'
import { filter,initialFilters } from './filters'
import { calculate,stopEngine } from './engine'
import type { Page,Dataset,Grain,Result,Row,Theme } from './types'
import { Footer,Navigation,Toolbar } from './Navigation'
import { Atlas } from './globe/Atlas'
import './shell.css'

const Upload=lazy(()=>import('./importer/Upload').then(m=>({default:m.Upload})))
const Explorer=lazy(()=>import('./importer/Explorer').then(m=>({default:m.Explorer})))
const Analysis=lazy(()=>import('./analytics/Analysis').then(m=>({default:m.Analysis})))
const Copilot=lazy(()=>import('./Copilot'))
const Reports=lazy(()=>import('./Reports'))
const Settings=lazy(()=>import('./Settings'))
const demo=example()
const route=()=>['overview','analytics','forecast','upload','reports','settings','copilot','explorer'].includes(location.hash.slice(1))?location.hash.slice(1) as Page:'globe'
const read=(k:string)=>{try{return localStorage.getItem('meridian.'+k)}catch{return null}}
const loading=<div className="loading" role="status" aria-label="Preparing view"><i/><i/><i/></div>

export default function App(){
  const [page,navigate]=useState<Page>(route)
  const [datasets,store]=useState([demo]),[active,setActive]=useState(demo.id)
  const data=datasets.find(d=>d.id===active)??datasets[0]
  const [theme,setTheme]=useState<Theme>(read('theme')==='light'?'light':'dark')
  const [collapsed,collapse]=useState(read('collapsed')==='true')
  const [filters,update]=useState(()=>initialFilters(true))
  const [grain,setGrain]=useState<Grain>('month')
  const [details,show]=useState<{title:string;rows:Row[]}>()
  const [attempt,retry]=useState(0)
  const dialog=useRef<HTMLDialogElement>(null)
  const rows=useMemo(()=>filter(data.rows,filters),[data,filters])
  const calcGrain=page==='globe'?'month':grain
  const [output,save]=useState<{result?:Result;error?:string;rows:Row[];grain:Grain}>()
  const current=output?.rows===rows&&output.grain===calcGrain?output:undefined
  const result=current?.result
  useEffect(()=>{
    document.documentElement.dataset.theme=theme
    try{localStorage.setItem('meridian.theme',theme);localStorage.setItem('meridian.collapsed',String(collapsed))}catch{}
  },[theme,collapsed])
  useEffect(()=>{
    const handle=()=>{navigate(route());window.scrollTo(0,0);show(undefined)}
    window.addEventListener('hashchange',handle)
    return ()=>window.removeEventListener('hashchange',handle)
  },[])
  useEffect(()=>{
    let alive=true
    const timer=setTimeout(()=>{
      if(!rows.length)return
      calculate(rows,calcGrain).then(result=>{
        if(alive)save({result,rows,grain:calcGrain})
      }).catch(e=>{if(alive)save({error:e.message,rows,grain:calcGrain})})
    },50)
    return ()=>{alive=false;clearTimeout(timer)}
  },[rows,calcGrain,attempt])
  useEffect(()=>{if(details)dialog.current?.showModal()},[details])
  const select=(id:string)=>{setActive(id);update(initialFilters(id===demo.id))}
  const go=(p:Page)=>{location.hash=p}
  const drill=(rows:Row[],title:string)=>show({title,rows})
  const upload=()=>go('upload')
  function body(){
    if(page==='upload')return <Upload onImport={d=>{store(s=>[...s,d]);select(d.id);go('overview')}} onCancel={()=>go('overview')}/>
    if(page==='settings')return <Settings data={data} theme={theme} onTheme={setTheme}
      rename={name=>store(s=>s.map(d=>d.id===active?{...d,name}:d))}
      clear={()=>{stopEngine();store([demo]);select(demo.id);show(undefined);save(undefined);go('globe')}}/>
    if(!rows.length)return <section className="empty panel"><h2>No entries match these filters</h2><button className="btn" onClick={()=>update(initialFilters())}>Clear filters</button></section>
    if(page==='explorer')return <Explorer data={data} rows={rows} onUpload={upload}/>
    if(current?.error)return <section className="empty panel"><h2>{current.error}</h2><button className="btn" onClick={()=>{save(undefined);retry(x=>x+1)}}>Retry calculation</button></section>
    if(page==='globe')return <Atlas data={data} rows={rows} result={result} theme={theme} go={go} drill={drill}/>
    if(!result)return loading
    if(page==='copilot')return <Copilot key={active+JSON.stringify(filters)+grain} data={data} rows={rows} grain={grain} result={result}/>
    if(page==='reports')return <Reports key={active} data={data} datasets={datasets} rows={rows} result={result} grain={grain} filters={filters} go={go}/>
    return <Analysis data={data} page={page} theme={theme} rows={rows} analysis={result} grain={grain} onDrill={drill}/>
  }
  return <div className={'app '+(page==='globe'?'landing':'workspace')+(collapsed?' closed':'')}>
    <Navigation page={page} go={go} collapsed={collapsed} collapse={()=>collapse(!collapsed)}/>
    <main>
      <Toolbar key={page+active} page={page} go={go} data={data} datasets={datasets} select={select} filters={filters} update={update} grain={grain} setGrain={setGrain}/>
      <Suspense fallback={loading}>{body()}</Suspense>
    </main>
    {page==='globe'&&<Footer rows={rows.length} currency={data.currency}/>}
    <dialog className="records panel" ref={dialog} onClose={()=>show(undefined)}>
      {details&&<><div className="dialogTitle"><h2>{details.title}</h2><button className="square" aria-label="Close entries" onClick={()=>dialog.current?.close()}><X/></button></div>
      <Suspense fallback={loading}><Explorer data={data} rows={details.rows} onUpload={upload}/></Suspense></>}
    </dialog>
  </div>
}
