import { format } from '../format.ts'
import { defined, label, numeric, periodLabel, ratio } from './model.ts'
import { axes, palette, type ChartContext, type Plot } from './plot.ts'
import { periodDrill } from './trend.ts'

// ECharts rich-text tokens must never be interpreted from uploaded labels.
export const plain = (s:string) => s.replace(/[{}]/g,'').replace(/\s+/g,' ').slice(0,86)

export function groups(ctx:ChartContext) {
  const {settings,profile,analysis} = ctx
  const dimension = profile.dimensions.find(k => k === settings.dimension) ?? profile.dimensions[0]
  const groups = analysis.breakdowns[dimension]
  const keys = profile.metrics.filter(k => groups.some(g => numeric(g[k])))
  const key = keys.find(k => k === settings.metric) ?? (keys.includes('expense') ? 'expense' : keys[0])
  const values = groups.flatMap(g => {
    const value = defined(g[key])
    return value === undefined ? [] : [{label:g.label, value}]
  }).sort((a,b) => b.value - a.value)
  const canSlice = !ratio(key) && values.some(d => d.value > 0) && values.every(d => d.value >= 0)
  const mode = canSlice ? settings.mode ?? (values.length > 8 ? 'rank' : 'donut') : 'rank'
  return {dimension, key, keys, values, canSlice, mode}
}

export function distribution(ctx:ChartContext):Plot {
  const {dimension,key,values,mode} = groups(ctx)
  const {theme,rows,currency} = ctx
  const {colors,paper,ink} = palette(theme)
  const shape = axes(ctx,key)
  const ranking = mode === 'rank'
  const zoom = values.length > 8 && ranking
  const labelAt = (id:string) => plain(values[Number(id)].label)
  const tooltip = {
    ...shape.tooltip,trigger:'item',
    formatter:({dataIndex:i}:{dataIndex:number}) =>
      plain(values[i].label) + '\n' + format(values[i].value,key,currency),
  }
  const slices = {
    color:colors,textStyle:shape.textStyle,tooltip,
    legend:{...shape.legend,formatter:labelAt,textStyle:{...shape.legend.textStyle,width:96,overflow:'truncate'}},
    series:[{
      name:label(key),type:'pie',radius:[mode === 'donut' ? '52%' : 0,'77%'],center:['50%','44%'],
      padAngle:1.5,label:{show:false},itemStyle:{borderColor:paper,borderWidth:1},
      data:values.map((v,i) => ({name:String(i),value:v.value})),
    }],
  }
  const bars = {
    ...shape,tooltip,
    grid:{...shape.grid,right:zoom ? 25 : 8},
    xAxis:shape.yAxis,
    yAxis:{...shape.xAxis,data:values.map((_,i) => String(i)),inverse:true,
      axisLabel:{...shape.xAxis.axisLabel,formatter:labelAt,width:86,overflow:'truncate'}},
    dataZoom:zoom ? [{
      yAxisIndex:0,type:'slider',right:0,width:12,top:20,bottom:47,startValue:0,endValue:7,
      showDetail:false,showDataShadow:false,handleSize:0,borderColor:'transparent',fillerColor:'#9099a757',
    }] : undefined,
    series:[{name:label(key),type:'bar',barMaxWidth:16,data:values.map(d => d.value),itemStyle:{color:ink}}],
  }
  return {
    title:label(key) + ' by ' + dimension,
    option:ranking ? bars : slices,
    select:({dataIndex}) => {
      const item = values[dataIndex].label
      const labels = new Set(rows.map(r => String(r[dimension] ?? '').trim()))
      let empty = 'Unassigned'
      while (labels.has(empty)) empty += ' (blank)'
      return {
        rows:rows.filter(r => (String(r[dimension] ?? '').trim() || empty) === item),
        title:label(dimension) + ' / ' + item,
      }
    },
  }
}

export function bridgeKey({profile,settings}:ChartContext) {
  return [settings.metric,'profit','cash_flow'].find(k => k && profile.bridge.includes(k)) ?? profile.bridge[0]
}

// Stack from the previous signed cumulative value, including crossings of zero.
export function waterfall(ctx:ChartContext):Plot {
  const key = bridgeKey(ctx)
  const shape = axes(ctx,key)
  const {periods} = ctx.analysis
  const {green,red,ink} = palette(ctx.theme)
  const base:number[] = []
  let sum = 0
  const bars = periods.map(p => {
    const value = defined(p[key])
    base.push(sum)
    if (value === undefined) return null
    sum += value
    return {value,itemStyle:{color:value < 0 ? red : green}}
  })
  base.push(0)
  bars.push({value:sum,itemStyle:{color:ink}})
  const stack = {type:'bar',stack:'steps',stackStrategy:'all',barMaxWidth:38}
  return {
    title:label(key) + ' waterfall',
    hint:'Cumulative total of reported periods',
    option:{
      ...shape,
      tooltip:{...shape.tooltip,trigger:'item'},
      xAxis:{...shape.xAxis,data:[...periods.map(p => periodLabel(p.period)),'Total']},
      series:[
        {...stack,data:base,itemStyle:{opacity:0},silent:true,tooltip:{show:false}},
        {...stack,name:label(key),data:bars},
      ],
    },
    select:({dataIndex}) => dataIndex === periods.length
      ? {title:label(key),rows:ctx.rows.filter(r => r.date)}
      : periodDrill(ctx,dataIndex),
  }
}
