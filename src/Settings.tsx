import {useState} from 'react'
import {Monitor,ShieldCheck,Trash2} from 'lucide-react'
import type {Dataset,Theme} from './types'
import './tools.css'

export default function Settings({data,theme,onTheme,rename,clear}:{
  data:Dataset;theme:Theme;onTheme:(t:Theme)=>void;rename:(name:string)=>void;clear:()=>void
}){
 const [name,set]=useState(data.name),[status,notify]=useState(''),[confirm,ask]=useState(false)
 return <div className="tools settingsView">
  <section className="panel"><h2><Monitor/>Workspace</h2>
    <form onSubmit={e=>{e.preventDefault();if(name.trim()){rename(name.trim());notify('Dashboard renamed for this session.')}}}>
      <label>Dashboard name<input value={name} maxLength={70} required onChange={e=>set(e.target.value)}/></label><button className="btn primary">Save</button>
    </form>
    <label>Appearance<select value={theme} onChange={e=>onTheme(e.target.value as Theme)}><option value="dark">Dark</option><option value="light">Light</option></select></label>
    <p className="hint">Your theme and chart layout stay in this browser. The dashboard name belongs to the current dataset.</p>
    <div><button className="btn" onClick={()=>{
      try{
        Object.keys(localStorage).filter(k=>k.startsWith('meridian.layout.')).forEach(k=>localStorage.removeItem(k))
        notify('Dashboard layouts reset.')
      }catch{notify('Browser storage unavailable.')}
    }}>Reset layouts</button></div><p role="status">{status}</p>
  </section>
  <section className="panel"><h2><ShieldCheck/>Data privacy</h2>
    <p>Files are analyzed in this tab using a local Python engine. Imported records stay in memory until you clear this session, reload, or close the tab.</p>
    <p className="hint">The finance assistant uses local calculations and question matching. No ledger or question is sent to a remote model.</p>
    {confirm?<div className="actionRow"><strong>Remove all imported datasets?</strong><button className="btn" onClick={()=>ask(false)}>Cancel</button><button className="btn" onClick={clear}>Clear now</button></div>:<div><button className="btn" onClick={()=>ask(true)}><Trash2/>Clear session</button></div>}
  </section>
 </div>
}
