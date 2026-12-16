import { useMemo, useRef, useState } from 'react'
import { Download, SlidersHorizontal, TableProperties } from 'lucide-react'
import type { Row } from '../types'
import { Chart } from './Chart'
import { label, type Mode, type ChartId, type ChartSettings } from './model'
import { compatible, seriesKeys, trend } from './trend'
import { bridgeKey, distribution, groups, waterfall } from './breakdown'
import { matrix, paired, scatter } from './activity'
import { projection, projectionKey } from './forecast'
import type { ChartContext, Plot } from './plot'

type Props = {
  id:ChartId
  ctx:ChartContext
  update:(settings:ChartSettings) => void
  onDrill:(rows:Row[],title:string) => void
}
function makePlot(id:ChartId,ctx:ChartContext):Plot {
  switch (id) {
    case 'projection': return projection(ctx)
    case 'mix': return distribution(ctx)
    case 'matrix': return matrix(ctx)
    case 'scatter': return scatter(ctx)
    case 'bridge': return waterfall(ctx)
    default: return trend(id,ctx)
  }
}

const names:Partial<Record<Mode,string>> = {bar:'Columns',rank:'Ranked bars',stacked:'Stacked columns'}
type Choice = {name:string; value:string; values:string[]; choose:(key:string)=>void}
function Select({name,value,values,choose}:Choice) {
  return <label>{name}
    <select value={value} onChange={event => choose(event.target.value)}>
      {values.map(k => <option key={k} value={k}>{k ? names[k as Mode] ?? label(k) : 'None'}</option>)}
    </select>
  </label>
}

function Options({id,ctx,update}:Omit<Props,'onDrill'>) {
  const {settings,profile} = ctx
  const mode = (value:Mode,values:Mode[]) => <Select
    name="Chart type" value={value} values={values} choose={m => update({...settings,mode:m as Mode})}/>
  const keys = (value:string,values:string[],name='Measure') => <Select
    name={name} value={value} values={values} choose={metric => update({...settings,metric,second:undefined})}/>
  const compare = (value:string,values:string[],name='Compare with') => <Select
    name={name} value={value} values={values} choose={second => update({...settings,second})}/>
  switch (id) {
    case 'matrix': return null
    case 'projection': return keys(projectionKey(ctx),profile.projected)
    case 'bridge': return keys(bridgeKey(ctx),profile.bridge)
    case 'scatter': {
      const {x,y,xs,ys} = paired(ctx)
      return <>{keys(x,xs,'X axis')}{compare(y,ys,'Y axis')}</>
    }
    case 'mix': {
      const data = groups(ctx)
      return <>
        {keys(data.key,data.keys)}
        <Select name="Group by" value={data.dimension} values={profile.dimensions}
          choose={dimension => update({...settings,dimension})}/>
        {data.canSlice && mode(data.mode,['donut','pie','rank'])}
      </>
    }
    default: {
      const [first,second] = seriesKeys(id,ctx)
      const choices:Mode[] = ['area','line','bar']
      if (id === 'trend' && second) choices.push('stacked')
      return <>
        {id === 'trend' && <>
          {keys(first,profile.timed)}
          {compare(second ?? '', ['',...profile.timed.filter(k => compatible(first,k))])}
        </>}
        {mode(settings.mode && choices.includes(settings.mode) ?
          settings.mode : id === 'trend' && ctx.analysis.periods.length > 1 ? 'area' : 'bar',choices)}
      </>
    }
  }
}

export function ChartPanel({id,ctx,update,onDrill}:Props) {
  const [open,setOpen] = useState(false)
  const download = useRef<() => void>(null)
  const plot = useMemo(() => makePlot(id,ctx),
    [id,ctx.settings,ctx.analysis,ctx.profile,ctx.grain,ctx.rows,ctx.theme,ctx.currency])
  return <>
    <header className="ma-head">
      <h3>{plot.title}</h3>
      <div className="ma-actions ma-no-print">
        {id !== 'matrix' && <button className="ma-icon" title="Chart options" aria-pressed={open}
          aria-label={'Configure ' + plot.title} onClick={() => setOpen(!open)}>
          <SlidersHorizontal size={15}/>
        </button>}
        <button className="ma-icon" title="View source records" aria-label={'View records for ' + plot.title}
          onClick={() => onDrill(ctx.rows,plot.title)}><TableProperties size={15}/></button>
        <button className="ma-icon" title="Save chart as PNG" aria-label={'Download ' + plot.title + ' as PNG'}
          onClick={() => download.current?.()}><Download size={15}/></button>
      </div>
    </header>
    {open && <div className="ma-controls ma-no-print"><Options id={id} ctx={ctx} update={update}/></div>}
    <Chart ref={download} plot={plot} theme={ctx.theme} onDrill={onDrill}/>
    {plot.hint && <p className="ma-hint">{plot.hint}</p>}
  </>
}
