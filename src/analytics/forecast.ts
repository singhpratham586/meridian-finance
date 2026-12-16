import { defined, label, periodLabel } from './model.ts'
import { axes, gradient, palette, type ChartContext, type Plot } from './plot.ts'
import { periodDrill } from './trend.ts'

export function projectionKey(ctx:ChartContext) {
  const {settings,profile} = ctx
  return profile.projected.find(key => key === settings.metric) ?? profile.projected[0]
}

export function projection(ctx:ChartContext):Plot {
  const {periods,forecast} = ctx.analysis
  const key = projectionKey(ctx)
  const history = periods.map(p => defined(p[key]) ?? null)
  const estimates = forecast[key]
  const shape = axes(ctx,key)
  const paint = palette(ctx.theme)
  const trace = {type:'line',symbol:'circle',symbolSize:5,lineStyle:{width:2}}
  const lines = (['value','low','high'] as const).map((field,i) => ({
    ...trace,
    name:['Expected','Low','High'][i],
    color:i === 0 ? paint.hot : paint.dim,
    lineStyle:{type:i === 0 ? 'dashed' : 'dotted',width:i === 0 ? 2 : 1},
    data:[...history.map((value,j) => j === history.length - 1 ? value : null), ...estimates.map(p => p[field])],
    cursor:'default',
  }))
  return {
    title:label(key) + ' forecast',
    hint:'Solid line shows recorded values. Dashed and dotted lines show estimates.',
    option:{
      ...shape,
      xAxis:{...shape.xAxis,boundaryGap:false,data:[...periods,...estimates].map(p => periodLabel(p.period))},
      yAxis:{...shape.yAxis,scale:true},
      series:[
        {...trace,name:'Actual',data:history,color:paint.ink,areaStyle:{color:gradient(paint.ink)}},
        ...lines,
      ],
    },
    select:({dataIndex}) => periodDrill(ctx,dataIndex),
  }
}
