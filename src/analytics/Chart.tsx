import { useEffect, useImperativeHandle, useRef, type Ref, type CSSProperties } from 'react'
import { init, use, type ECharts, type ECElementEvent } from 'echarts/core'
import './register'
import { CanvasRenderer } from 'echarts/renderers'
import type { Row, Theme } from '../types'
import { palette, type Plot } from './plot'

use([CanvasRenderer])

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
    const {paper,ink} = palette(theme)
    const chartImage = instance.renderToCanvas({pixelRatio:2,backgroundColor:paper})
    const image = document.createElement('canvas')
    image.width = chartImage.width + 64
    image.height = chartImage.height + 100
    const context = image.getContext('2d')
    if (!context) return
    context.fillStyle = paper
    context.fillRect(0,0,image.width,image.height)
    context.drawImage(chartImage,32,76)
    context.fillStyle = ink
    context.font = '500 32px "IBM Plex Mono", monospace'
    context.fillText(plot.title,32,51,chartImage.width)
    const link = document.createElement('a')
    link.download = plot.title.replace(/[^\p{L}\p{N}]+/gu,'-') + '.png'
    link.href = image.toDataURL('image/png')
    link.click()
  },[plot.title,theme])
  useEffect(() => {
    const element = host.current!
    const instance = init(element,undefined,{renderer:'canvas'})
    chart.current = instance
    const resize = () => {
      if (!instance.isDisposed() && element.clientWidth && element.clientHeight) instance.resize({animation:{duration:0}})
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
    return () => { if (!instance.isDisposed()) instance.off('click',click) }
  },[plot,onDrill])
  const style = {'--ma-paper':palette(theme).paper} as CSSProperties
  return <div style={style} className="ma-chart" role="img" aria-label={plot.title} ref={host} />
}
