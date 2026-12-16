import { useEffect,useRef,useState } from 'react'
import { Crosshair,Minus,Pause,Play,Plus,X,Maximize,Minimize } from 'lucide-react'
import type {Hub} from './geometry'
import {renderer} from './renderer'
import {format,label} from '../format'
import type {Theme} from '../types'
type Props={focusImported:boolean;hubs:Hub[]; metric:string; currency:string;theme:Theme; onOpen:(name:string)=>void}
const clamp=(n:number,l:number,h:number)=>Math.min(h,Math.max(n,l))
const initial=()=>({lon:-9,lat:19,z:1})
export function Earth({focusImported,hubs,metric,currency,theme,onOpen}:Props){
  const canvas=useRef<HTMLCanvasElement>(null)
  const location=useRef<HTMLSpanElement>(null)
  const position=useRef(initial())
  const [playing,play]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [expanded,expand]=useState(false)
  const [chosen,choose]=useState('')
  const selected=hubs.find(h=>h.name===chosen)
  useEffect(()=>{
    choose('')
    if(!focusImported||!hubs.length)return
    // Center imported locations on the sphere, including those across the date line.
    const [a,b,c]=hubs.reduce(([x,y,z],h)=>[x+h.point[0],y+h.point[1],z+h.point[2]],[0,0,0])
    position.current={lon:Math.atan2(a,c)*180/Math.PI,lat:Math.atan2(b,Math.hypot(a,c))*180/Math.PI,z:1}
  },[hubs,focusImported])
  const zoom=(scale:number)=>{position.current.z=clamp(position.current.z*scale,.64,3.6)}
  const reset=()=>{position.current=initial();choose('');play(false)}
  useEffect(()=>{
    const el=canvas.current!
    const ctx=el.getContext('2d')!
    const draw=renderer(ctx,hubs)
    let frame=0,last=0,motion=0,previous=''
    let hits:ReturnType<typeof draw>=[]
    let hover='',drag=false,moved=false
    const pointers=new Map<number,{x:number;y:number}>()
    const gap=()=>{const [a,b]=Array.from(pointers.values());return Math.hypot(a.x-b.x,a.y-b.y)}
    const target=(e:PointerEvent)=>{
      const {left,top}=el.getBoundingClientRect()
      return hits.find(p=>Math.abs(p.x-e.clientX+left)<(p.width?p.width/2:13) && Math.abs(p.y-e.clientY+top)<13)?.name||''
    }
    function animate(now:number){
      frame=requestAnimationFrame(animate)
      if(now-last<32)return
      const p=position.current,dt=Math.min(64,now-last)
      last=now
      if(playing&&!drag&&!chosen){
        motion+=dt
        if(!hover)p.lon+=dt*.0011
      }
      const w=el.clientWidth,h=el.clientHeight,dpr=clamp(devicePixelRatio,1,2)
      if(!w||!h)return
      if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){
        el.width=Math.round(w*dpr);el.height=Math.round(h*dpr)
        ctx.setTransform(dpr,0,0,dpr,0,0)
      }
      p.lon=(p.lon+540)%360-180
      const signature=[w,h,dpr,p.lon,p.lat,p.z,motion,hover].join('|')
      if(signature===previous)return
      previous=signature
      hits=draw(w,h,p.lon,p.lat,p.z,motion,chosen||hover,theme==='light')
      const coords=Math.abs(p.lat).toFixed(2)+'° '+(p.lat>=0?'N':'S')+'   '+Math.abs(p.lon).toFixed(2)+'° '+(p.lon>=0?'E':'W')
      if(location.current && location.current.textContent!==coords)location.current.textContent=coords
    }
    function down(e:PointerEvent){
      if(e.button>0)return
      el.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
      drag=true;moved=pointers.size>1;el.style.cursor='grabbing'
    }
    function move(e:PointerEvent){
      const prev=pointers.get(e.pointerId)
      if(!prev){
        hover=target(e)
        el.style.cursor=hover?'pointer':'grab'
        return
      }
      const x=e.clientX,y=e.clientY,dx=x-prev.x,dy=y-prev.y
      if(!moved&&Math.abs(dx)+Math.abs(dy)<3)return
      moved=true
      if(pointers.size===2){
        const d=gap()
        pointers.set(e.pointerId,{x,y});zoom(gap()/Math.max(1,d))
      }else{
        const p=position.current,unit=140/(Math.min(el.clientWidth,el.clientHeight)*p.z)
        p.lon-=unit*dx;p.lat=clamp(p.lat+dy*unit,-89,89)
        pointers.set(e.pointerId,{x,y})
      }
    }
    function up(e:PointerEvent){
      pointers.delete(e.pointerId);drag=!!pointers.size
      if(drag)return
      el.style.cursor='grab'
      if(moved){play(false);choose('');hover=''}
      else if(e.type==='pointerup'){const name=target(e);choose(chosen===name?'':name)}
    }
    function scroll(e:WheelEvent){
      e.preventDefault();zoom(Math.exp(clamp(-.0015*e.deltaY,-.3,.3)))
    }
    function keys(e:KeyboardEvent){
      if(e.key==='Escape'){expand(false);choose('')}
      if(e.target!==el)return
      const p=position.current
      if(e.key==='ArrowLeft')p.lon-=8
      else if(e.key==='ArrowRight')p.lon+=8
      else if(e.key==='ArrowUp')p.lat=clamp(p.lat+6,-89,89)
      else if(e.key==='ArrowDown')p.lat=clamp(p.lat-6,-89,89)
      else if(['+','='].includes(e.key))zoom(1.2)
      else if(e.key==='-')zoom(1/1.2)
      else return
      e.preventDefault();play(false)
    }
    el.onpointerdown=down;el.onpointermove=move;el.onpointerup=up;el.onpointercancel=up
    el.onpointerleave=()=>{hover=''}
    el.addEventListener('wheel',scroll,{passive:false})
    window.addEventListener('keydown',keys)
    frame=requestAnimationFrame(animate)
    return ()=>{cancelAnimationFrame(frame);el.removeEventListener('wheel',scroll);window.removeEventListener('keydown',keys)}
  },[playing,hubs,chosen,theme])
  return <div className={'earth'+(expanded?' expanded':'')}>
    <canvas ref={canvas} tabIndex={0} aria-label="Interactive Earth. Drag or use arrow keys to rotate. Scroll, pinch or use plus and minus to zoom."/>
    <div className="earth-top"><span className="coordinates" ref={location}/>
      <button className="square" aria-label={expanded?'Exit full view':'Expand globe'} title="Expand globe" onClick={()=>expand(!expanded)}>{expanded?<Minimize/>:<Maximize/>}</button></div>
    {selected&&<div className="hubInfo panel"><div><strong>{selected.name}</strong><small>{label(metric)} · {format(selected.value,metric,currency)}</small></div>
      <button className="btn" onClick={()=>onOpen(selected.name)}>View rows</button><button className="square" aria-label="Close location" onClick={()=>choose('')}><X/></button></div>}
    <div className="cameraTools">
      <button className={'square'+(playing?' running':'')} aria-label={playing&&!chosen?'Pause rotation':'Rotate globe'} title={playing&&!chosen?'Pause rotation':'Rotate globe'} onClick={()=>{choose('');play(!playing||!!chosen)}}>{playing&&!chosen?<Pause/>:<Play/>}</button>
      <i/><button className="square" title="Zoom out" aria-label="Zoom out" onClick={()=>zoom(.82)}><Minus/></button>
      <button className="square" title="Zoom in" aria-label="Zoom in" onClick={()=>zoom(1/.82)}><Plus/></button>
      <i/><button className="square" title="Reset view" aria-label="Reset view" onClick={reset}><Crosshair/></button>
    </div>
    <div className="srOnly" aria-label="Mapped locations">{hubs.map(h=><button key={h.name} onClick={()=>{
        position.current.lon=Math.atan2(h.point[0],h.point[2])*180/Math.PI
        position.current.lat=Math.asin(h.point[1])*180/Math.PI
        choose(h.name)
      }}>{h.name}</button>)}</div>
  </div>
}
