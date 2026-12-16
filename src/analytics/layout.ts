import { recommended, titles, type ChartSettings, type WidgetId, type Profile, type View } from './model.ts'

export const sizes = {third:'Third',half:'Half',wide:'Two thirds',full:'Full width'}
export type Size = keyof typeof sizes
const widths:Partial<Record<WidgetId,Size>> = {
  trend:'wide',mix:'third',statistics:'full',ledger:'full',insights:'full',
  anomalies:'full',scenarios:'full',projection:'full',budget:'wide',
}
export type Layout = {
  kpis?:string[]
  widgets?:WidgetId[]
  widths?:Partial<Record<WidgetId,Size>>
  charts?:Partial<Record<WidgetId,ChartSettings>>
}
export function activeLayout(view:View, profile:Profile, stored:Layout) {
  const {metrics,widgets} = profile
  const fallback = recommended(view,profile)
  const enabled = (Object.keys(titles) as WidgetId[]).filter(id =>
    widgets[id] && (view === 'forecast') === (id === 'projection' || id === 'scenarios'))
  const visible = stored.widgets?.filter(id => enabled.includes(id)) ?? fallback
  const kpis = view === 'forecast' ? [] :
    stored.kpis?.filter(k => metrics.includes(k)) ?? metrics.slice(0,4)
  return {
    visible, kpis, enabled,
    width:(id:WidgetId) => stored.widths?.[id] ?? widths[id] ?? 'half',
  }
}
export type Active = ReturnType<typeof activeLayout>
export const toggle = <T,>(list:T[],key:T) =>
  list.includes(key) ? list.filter(k => k !== key) : [...list,key]

export function shift<T>(list:T[],i:number,direction:-1|1) {
  const next = [...list]
  const dest = i + direction
  if (dest >= 0 && dest < next.length) [next[dest],next[i]] = [next[i],next[dest]]
  return next
}

export function loadLayout(key:string):Layout {
  try {
    const data:Layout = JSON.parse(localStorage.getItem(key) || '{}')
    if (!data || typeof data !== 'object') return {}
    if (data.kpis && !Array.isArray(data.kpis)) return {}
    if (data.widgets && !Array.isArray(data.widgets)) return {}
    return data
  } catch {
    return {}
  }
}
