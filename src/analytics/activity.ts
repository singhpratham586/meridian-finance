import { format } from '../format.ts'
import { label, numeric, periodLabel } from './model.ts'
import { axes, palette, type ChartContext, type Plot } from './plot.ts'
import { periodDrill } from './trend.ts'
import { plain } from './breakdown.ts'

export function matrix(ctx:ChartContext):Plot {
  const {currency,theme,analysis:{periods},profile:{timed}} = ctx
  const shape = axes(ctx,timed[0])
  const paint = palette(theme)
  const chosen = timed.slice(0,8)
  const cells = chosen.flatMap((key,y) => {
    let peak = 0
    for (const p of periods) {
      const value = p[key]
      if (numeric(value)) peak = Math.max(peak,Math.abs(value))
    }
    return periods.flatMap((p,x) => {
      const value = p[key]
      return numeric(value) ? [[x,y,peak ? Math.abs(value) / peak : 0,value]] : []
    })
  })
  const zoom = periods.length > 36
  return {
    title:'Activity heatmap',
    hint:'Brighter cells mark larger magnitudes within each row.',
    option:{
      ...shape,
      grid:{...shape.grid,bottom:zoom ? 32 : 14},
      xAxis:{...shape.xAxis,data:periods.map(p => periodLabel(p.period))},
      yAxis:{...shape.xAxis,inverse:true,data:chosen.map(label),axisLabel:{...shape.xAxis.axisLabel,width:90,overflow:'truncate'}},
      visualMap:{show:false,min:0,max:1,dimension:2,inRange:{color:[paint.muted,paint.dim,paint.ink]}},
      tooltip:{...shape.tooltip,trigger:'item',formatter:({value:[x,y,,n]}:{value:number[]}) =>
        periodLabel(periods[x].period) + '\n' + label(chosen[y]) + '  ' + format(n,chosen[y],currency)},
      dataZoom:zoom ? [{
        type:'slider',height:10,bottom:0,startValue:periods.length-36,endValue:periods.length-1,
        showDataShadow:false,showDetail:false,handleSize:0,fillerColor:'#9099a757',
      }] : undefined,
      series:[{
        type:'heatmap',data:cells,itemStyle:{borderWidth:3,borderColor:paint.paper},
        emphasis:{itemStyle:{borderColor:paint.hot}},
      }],
    },
    select:({value}) => periodDrill(ctx,(value as number[])[0]),
  }
}

export function paired({settings,profile,rows}:ChartContext) {
  const viable = (a:string,b:string) => a !== b && rows.some(r => numeric(r[a]) && numeric(r[b]))
  const xs = profile.raw.filter(a => profile.raw.some(b => viable(a,b)))
  const x = xs.find(k => k === settings.metric) ?? xs[0]
  const ys = xs.filter(b => viable(x,b))
  const y = ys.find(k => k === settings.second) ?? ys[0]
  return {x,y,xs,ys}
}

export function scatter(ctx:ChartContext):Plot {
  const {rows,currency} = ctx
  const {x,y} = paired(ctx)
  const shape = axes(ctx,y)
  const title = label(y) + ' vs. ' + label(x).toLowerCase()
  const points = rows.flatMap((r,index) => numeric(r[x]) && numeric(r[y]) ? [[r[x],r[y],index]] : [])
  return {
    title,hint:'Each dot represents one record.',
    option:{
      ...shape,
      xAxis:{...axes(ctx,x).yAxis,scale:true},
      yAxis:{...shape.yAxis,scale:true},
      tooltip:{...shape.tooltip,trigger:'item',formatter:({value:[a,b,i]}:{value:number[]}) => {
        const record = rows[i]
        const caption = [record.date,record.category ?? record.department].filter(Boolean).join(' · ')
        return plain(caption || ('Record ' + (i+1))) + '\n' +
          label(x) + '  ' + format(a,x,currency) + '\n' + label(y) + '  ' + format(b,y,currency)
      }},
      series:[{
        type:'scatter',symbolSize:points.length > 500 ? 5 : 9,name:label(x) + ' (X) · ' + label(y) + ' (Y)',
        data:points,itemStyle:{opacity:0.72},emphasis:{itemStyle:{color:palette(ctx.theme).hot,opacity:1}},
      }],
    },
    select:({value}) => ({rows:[rows[(value as number[])[2]]],title}),
  }
}
