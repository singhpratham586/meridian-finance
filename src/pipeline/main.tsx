import {useEffect,useMemo,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {ChartColumn, Cpu, Download, FileSpreadsheet, Filter, Layers, Pause, Play, RotateCcw} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/space-grotesk/index.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../style.css'
import './pipeline.css'
import {calculate} from '../engine'
import {filter,initialFilters,unique} from '../filters'
import type {Result} from '../types'
import {readExample,type Ledger} from './sample'
import {Inspect} from './Inspect'
import diagram from './flow.svg'

const stages=[
  ['Read file','Read',FileSpreadsheet],['Map columns','Map',Layers],['Filter rows','Filter',Filter],
  ['Calculate','Calculate',Cpu],['Explore','Explore',ChartColumn]
] as const

function Pipeline(){
  const [ledger,setLedger]=useState<Ledger>()
  const [city,selectCity]=useState('')
  const [step,setStep]=useState(4)
  const [playing,setPlaying]=useState(false)
  const [problem,fail]=useState('')
  const [answer,show]=useState<{result:Result;city:string}>()
  const result=answer?.city===city?answer.result:undefined
  const selection=useMemo(()=>filter(ledger?.rows??[],{...initialFilters(),by:'city',match:city}),[ledger,city])
  useEffect(()=>{
    const job=new AbortController()
    readExample(job.signal).then(setLedger,e=>{if(!job.signal.aborted)fail(e.message)})
    return ()=>job.abort()
  },[])
  useEffect(()=>{
    if(!ledger)return
    let current=true
    calculate(selection,'month').then(result=>{
      if(current)show({result,city})
    },e=>{if(current)fail(e.message)})
    return ()=>{current=false}
  },[selection,ledger,city])
  useEffect(()=>{
    if(!playing||!result)return
    if(step===4){setPlaying(false);return}
    const timer=window.setTimeout(()=>setStep(step+1),5500)
    return ()=>clearTimeout(timer)
  },[playing,step,result])
  function inspect(index:number){setPlaying(false);setStep(index)}
  function scope(value:string){
    selectCity(value)
    setPlaying(false)
    if(step<2)setStep(2)
  }
  return <>
    <header className="barTop"><div>
      <a href="/" className="logo"><img src="/meridian.svg" alt="" width="37"/>Meridian</a>
      <a className="btn" href="/">Open dashboard</a>
    </div></header>
    <main className="trace">
      <div className="intro">
        <div><h1>From spreadsheet to dashboard</h1>
          <p>Follow six sample entries through Meridian. Select a stage to inspect its data.</p></div>
        <a className="btn" download href="/sample-ledger.csv"><Download/>Sample CSV</a>
      </div>
      <div className="flow" role="group" aria-label="Pipeline stages">
        <img className="art" src={diagram} alt=""/>
        {stages.map(([title,short,Icon],i)=><button type="button" key={title} className="node"
          aria-label={title} aria-pressed={step===i} aria-controls="stage" onClick={()=>inspect(i)}>
          <Icon/><span>{short}</span>
        </button>)}
      </div>
      <section className="panel walkthrough" id="stage" aria-label="Pipeline walkthrough">
        <div className="controls">
          <div className="scopes" role="group" aria-label="City filter">
            {['',...unique(ledger?.rows??[],'city')].map(name=>
              <button key={name} aria-pressed={city===name} onClick={()=>scope(name)}>{name||'All rows'}</button>)}
          </div>
          <button className="btn tour" disabled={!result||!!problem} onClick={()=>{
            if(step===4)setStep(0)
            setPlaying(!playing)
          }}>{playing?<Pause/>:<Play/>}{playing?'Pause':step===4?'Play steps':'Resume'}</button>
        </div>
        <div className="inspect">
          <div className="status" role="status">
            <span>{stages[step][0]} · {step+1} / {stages.length}</span>
            <span>{problem?'Stopped':!ledger?'Reading CSV…':!result?'Calculating…':
              (step<2?ledger.rows.length:selection.length)+' rows · USD'}</span>
          </div>
          {problem?<div className="pending"><p role="alert">{problem}</p>
            <button className="btn" onClick={()=>location.reload()}><RotateCcw/>Try again</button></div>:
            ledger?<Inspect step={step} ledger={ledger} selection={selection} result={result}/>:
            <div className="pending">Opening sample-ledger.csv…</div>}
        </div>
      </section>
      <footer><span>Processed in this tab</span>
        <a href="https://github.com/singhpratham586/meridian-finance#readme">Read the documentation</a></footer>
    </main>
  </>
}
createRoot(document.getElementById('root')!).render(<Pipeline/>)
