import { defined, label, periodLabel, periodOf, ratio, titles } from './model.ts'
import { axes, gradient, palette, type ChartContext, type Plot } from './plot.ts'

export function periodDrill(ctx:ChartContext,index:number) {
  const period = ctx.analysis.periods[index]?.period
  if (!period) return
  return {
    rows:ctx.rows.filter(row => periodOf(row.date,ctx.grain) === period),
    title:periodLabel(period),
  }
}

export const compatible = (first:string,second:string) =>
  first !== second && ratio(first) === ratio(second) && (first === 'value') === (second === 'value')

export function seriesKeys(id:'trend'|'budget'|'cash',ctx:ChartContext) {
  const {profile:{timed},settings} = ctx
  if (id === 'budget') return ['budget','expense']
  if (id === 'cash') return ['inflow','outflow']
  const key = timed.find(k => k === settings.metric) ?? timed[0]
  const second = timed.filter(k => compatible(key,k))
  if (settings.second === '') return [key]
  const comparison = second.find(k => k === settings.second) ?? second[0]
  return comparison ? [key,comparison] : [key]
}

export function trend(id:'trend'|'budget'|'cash',ctx:ChartContext):Plot {
  const {analysis:{periods},settings,theme} = ctx
  const keys = seriesKeys(id,ctx)
  const chosen = settings.mode === 'stacked' && keys.length < 2 ? undefined : settings.mode
  const mode = chosen ?? (id === 'trend' && periods.length > 1 ? 'area' : 'bar')
  const bar = mode === 'bar' || mode === 'stacked'
  const shape = axes(ctx,keys[0])
  const {colors} = palette(theme)
  const series = keys.map((key,i) => ({
    name:label(key),type:bar ? 'bar' : 'line',
    data:periods.map(p => defined(p[key]) ?? null),
    stack:mode === 'stacked' ? 'total' : undefined,
    barMaxWidth:30,barGap:'15%',symbol:'circle',symbolSize:periods.length > 80 ? 3 : 5,
    itemStyle:{color:colors[i]},
    lineStyle:{width:1.8},
    areaStyle:mode === 'area' ? {color:gradient(colors[i])} : undefined,
    emphasis:{focus:'series'},
  }))
  return {
    title:titles[id],
    option:{
      ...shape,
      xAxis:{...shape.xAxis,boundaryGap:bar || periods.length === 1,data:periods.map(p => periodLabel(p.period))},
      series,
      tooltip:{...shape.tooltip,axisPointer:bar ? {type:'shadow'} : shape.tooltip.axisPointer},
    },
    select:point => periodDrill(ctx,point.dataIndex),
  }
}
