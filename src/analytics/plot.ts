import type { EChartsCoreOption } from 'echarts/core'
import type { Grain, Result, Row, Theme } from '../types'
import { format } from '../format'
import type { ChartSettings, Profile } from './model'

export type ChartContext = {
  theme:Theme
  analysis:Result
  rows:Row[]
  profile:Profile
  grain:Grain
  currency:string
  settings:ChartSettings
}
export type Selection = { dataIndex:number; seriesIndex:number; value:unknown }
export type Drill = { rows:Row[]; title:string }
export type Plot = {
  option:EChartsCoreOption
  title:string
  hint?:string
  select?:(point:Selection) => Drill | undefined
}
export function palette(theme:Theme) {
  return theme === 'dark' ? {
    ink:'#e7ebeb', dim:'#a5a9ac', grid:'#2a2d30', paper:'#141519',
    colors:['#e0e5e6','#ff9259','#5fd4af','#919da9','#ef737b','#b5aae2','#72c0e7'],
    muted:'#33363c', hot:'#ff8950', green:'#64dab7', red:'#f47d84',
  } : {
    ink:'#181b1e', dim:'#535b66', grid:'#dfe1e5', paper:'#ffffff',
    colors:['#22282e','#cf5317','#04795e','#728190','#c34455','#8452bc','#247ba2'],
    muted:'#e2e7eb', hot:'#cc5519', green:'#098263', red:'#b33a49',
  }
}
export function axes({theme,currency}:ChartContext,metric:string) {
  const paint = palette(theme)
  const font = '"IBM Plex Mono", Consolas, monospace'
  const text = {fontFamily:font,fontSize:11,color:paint.dim}
  const axis = {
    axisLabel:{...text, hideOverlap:true, margin:11},
    axisLine:{show:false},axisTick:{show:false},
    splitLine:{show:true,lineStyle:{color:paint.grid,type:'dashed'}},
  }
  return {
    color:paint.colors,
    textStyle:{fontFamily:font,color:paint.ink},
    grid:{left:6,top:20,right:10,bottom:47,outerBoundsMode:'same'},
    xAxis:{...axis,type:'category',splitLine:{show:false}},
    yAxis:{...axis,type:'value',axisLabel:{...axis.axisLabel,formatter:(n:number) => format(n,metric,currency,true)}},
    legend:{
      type:'scroll',bottom:3,left:'center',textStyle:{...text,fontSize:12},itemGap:18,
      itemWidth:8,itemHeight:8,icon:'rect',pageIconColor:paint.ink,
      inactiveColor:paint.dim,pageTextStyle:text,pageIconSize:10,
    },
    tooltip:{
      trigger:'axis',confine:true,renderMode:'richText',backgroundColor:paint.paper,
      borderWidth:1,borderColor:paint.grid,textStyle:{...text,color:paint.ink,fontSize:12},
      extraCssText:'box-shadow:none',axisPointer:{lineStyle:{color:paint.dim,type:'dashed'}},
      valueFormatter:(n:unknown) => typeof n === 'number' ? format(n,metric,currency) : '—',
    },
    animationDuration:420,
    animationDurationUpdate:260,
  }
}
export function gradient(color:string) {
  return {type:'linear',x:0,y:0,x2:0,y2:1,colorStops:[
    {offset:0,color:color+'51'},{offset:1,color:color+'02'},
  ]}
}
