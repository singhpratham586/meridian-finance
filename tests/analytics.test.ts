import test from 'node:test'
import assert from 'node:assert/strict'
import { init, use } from 'echarts/core'
import { SVGRenderer } from 'echarts/renderers'
import '../src/analytics/register.ts'
import type { Row, Result } from '../src/types.ts'
import type { ChartContext, Plot } from '../src/analytics/plot.ts'
import { activeLayout, shift, toggle } from '../src/analytics/layout.ts'
import { periodOf, profile, recommended } from '../src/analytics/model.ts'
import { matrix, scatter } from '../src/analytics/activity.ts'
import { distribution, groups, waterfall } from '../src/analytics/breakdown.ts'
import { projection } from '../src/analytics/forecast.ts'
import { seriesKeys, trend } from '../src/analytics/trend.ts'

use([SVGRenderer])
const rows:Row[] = [
  {date:'2025-01-01',revenue:82,expense:48,category:'A'},
  {date:'2025-02-20',revenue:60,expense:113,category:'B'},
  {date:'2025-03-31',revenue:42,expense:12,category:'A'},
]
const report:Result = {
  totals:{revenue:184,expense:173,profit:11,margin:5.978},
  changes:{},periods:[
    {period:'2025-01',revenue:82,expense:48,profit:34,margin:41.46},
    {period:'2025-02',revenue:60,expense:113,profit:-53,margin:-88.33},
    {period:'2025-03',revenue:42,expense:12,profit:30,margin:71.43},
  ],
  stats:{},insights:[],summary:'',warnings:[],anomalies:[],
  breakdowns:{category:[
    {label:'A',revenue:124,expense:60,profit:64},
    {label:'B',revenue:60,expense:113,profit:-53},
  ]},
  assumptions:'',forecast:{revenue:[{period:'2025-04',low:3,value:21,high:39}]},
}
const ctx:ChartContext = {
  analysis:report,rows,theme:'dark',grain:'month',currency:'USD',settings:{},profile:profile(report,rows),
}
function render(plot:Plot) {
  const chart = init(null,undefined,{renderer:'svg',ssr:true,width:385,height:254})
  try {
    chart.setOption({...plot.option,animation:false})
    const output = chart.renderToSVGString()
    assert.match(output,/<path/)
    assert.doesNotMatch(output,/NaN|Infinity|undefined/)
    return output
  } finally {
    chart.dispose()
  }
}

test('Date selection agrees with calendar chart buckets and excludes undated rows',() => {
  assert.equal(periodOf('2024-12-31','year'),'2024')
  assert.equal(periodOf('2024-12-31','quarter'),'2024-Q4')
  assert.equal(periodOf('2024-02-29','month'),'2024-02')
  assert.equal(periodOf(null,'year'),'')
  assert.deepEqual(trend('trend',ctx).select?.({dataIndex:1,value:60})?.rows,[rows[1]])
  assert.deepEqual(matrix(ctx).select?.({dataIndex:0,value:[0,1,0.42,48]})?.rows,[rows[0]])
})

test('Missing periods, forecast and paired measurements disable unsuitable widgets',() => {
  const data = {...report,periods:[],forecast:{},totals:{expense:0}}
  const sparse = profile(data,[{expense:0}])
  assert.deepEqual(recommended('overview',sparse),['mix'])
  assert.equal(sparse.widgets.scatter,false)
  assert.deepEqual(recommended('forecast',sparse),[])
  const saved = activeLayout('overview',sparse,{kpis:['revenue','expense'],widgets:['projection','mix']})
  assert.deepEqual(saved.kpis,['expense'])
  assert.deepEqual(saved.visible,['mix'])
})

test('Sorting and toggling widgets preserve untouched layout choices',() => {
  const original = ['mix','matrix','trend']
  assert.deepEqual(shift(original,1,-1),['matrix','mix','trend'])
  assert.deepEqual(toggle(original,'matrix'),['mix','trend'])
  assert.deepEqual(shift(original,0,-1),original)
  assert.deepEqual(original,['mix','matrix','trend'])
})

test('A signed breakdown uses bars. A ratio cannot share a currency axis.',() => {
  const signed = {...ctx,settings:{metric:'profit'}}
  assert.equal(groups(signed).mode,'rank')
  assert.deepEqual(distribution(signed).select?.({dataIndex:0,value:64})?.rows,[rows[0],rows[2]])
  const margins = {...ctx,settings:{metric:'margin',second:'revenue'}}
  assert.deepEqual(seriesKeys('trend',margins),['margin'])
  assert.equal(projection(ctx).select?.({dataIndex:3,value:21}),undefined)
})

test('The application chart modules render all interactive chart families in both themes',() => {
  for (const theme of ['dark','light'] as const) {
    const context = {...ctx,theme}
    for (const mode of ['line','area','bar','stacked'] as const)
      render(trend('trend',{...context,settings:{mode}}))
    for (const mode of ['pie','donut','rank'] as const)
      render(distribution({...context,settings:{mode}}))
    render(waterfall(context))
    render(matrix(context))
    render(scatter(context))
    assert.match(render(projection(context)),/Expected/)
  }
})

test('Long time series and category rankings retain all points behind the visible window',() => {
  const periods = Array.from({length:50},(_,i) => ({
    period:new Date(Date.UTC(2020,i,1)).toISOString().slice(0,7),revenue:i,expense:50-i,
  }))
  const category = periods.map((p,i) => ({...p,label:'Office ' + i}))
  const analysis = {...report,periods,breakdowns:{category}}
  const extended = {...ctx,analysis,profile:profile(analysis,rows)}
  assert.equal(groups(extended).mode,'rank')
  assert.equal(groups(extended).values.length,50)
  render(distribution(extended))
  render(matrix(extended))
})

test('Missing categories do not collide with a literal Unassigned category',() => {
  const category = [{label:'Unassigned',expense:12},{label:'Unassigned (blank)',expense:4}]
  const analysis = {...report,breakdowns:{category}}
  const records = [{category:'Unassigned',expense:12},{category:null,expense:4}]
  const plot = distribution({...ctx,analysis,rows:records})
  assert.deepEqual(plot.select?.({dataIndex:1,value:4})?.rows,[records[1]])
})
