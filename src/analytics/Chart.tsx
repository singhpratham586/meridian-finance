import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { init, use, type ECharts, type ECElementEvent } from 'echarts/core'
import { BarChart, HeatmapChart, LineChart, PieChart, ScatterChart } from 'echarts/charts'
import { DataZoomComponent, GridComponent, LegendComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { Row, Theme } from '../types'
import { palette, type Plot } from './plot'

use([BarChart, HeatmapChart, LineChart, PieChart, ScatterChart, GridComponent,
     LegendComponent, TooltipComponent, VisualMapComponent, DataZoomComponent, CanvasRenderer])

type Props = {
  plot: Plot
  onDrill: (rows:Row[],title:string) => void
  theme:Theme
  ref:Ref<() => void>
}

export function Chart({plot,theme,onDrill,ref}:Props) {
  const host = useRef<HTMLDivElement>(null)
  const chart = useRef<ECharts | null>(null)
  useImperativeHandle(ref, () => () => {
    const instance = chart.current
    if (!instance) return
    instance.dispatchAction({type:'hideTip'})
    const link = document.createElement('a')
    link.download = plot.title.replace(/[^\p{L}\p{N}]+/gu,'-') + '.png'
    link.href = instance.getDataURL({pixelRatio:2, type:'png', backgroundColor:palette(theme).paper})
    link.click()
  },[plot.title,theme])
  useEffect(() => {
    const element = host.current!
    const instance = init(element,undefined,{renderer:'canvas'})
    chart.current = instance
    const resize = () => {
      if (element.clientWidth && element.clientHeight) instance.resize({animation:{duration:0}})
    }
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    window.addEventListener('beforeprint',resize)
    return () => {
      window.removeEventListener('beforeprint',resize)
      observer.disconnect()
      instance.dispose()
      chart.current = null
    }
  },[])
  useEffect(() => {
    const instance = chart.current!
    const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    instance.setOption({...plot.option, animation:!prefersReduced}, {notMerge:true})
  },[plot.option])
  useEffect(() => {
    const instance = chart.current!
    const click = (event:ECElementEvent) => {
      if (event.componentType !== 'series') return
      const drill = plot.select?.(event)
      if (drill?.rows.length) onDrill(drill.rows,drill.title)
    }
    instance.on('click',click)
    return () => { instance.off('click',click) }
  },[plot,onDrill])
  return <div className="ma-chart" role="img" aria-label={plot.title} ref={host} />
}
