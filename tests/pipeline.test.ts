import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadPyodide } from 'pyodide'
import { parseFile } from '../src/importer/workbook.ts'
import { WorkbookReview } from '../src/importer/review.ts'
import { filter, initialFilters, relativeRange } from '../src/filters.ts'
import { profile } from '../src/analytics/model.ts'
import type { Result } from '../src/types.ts'

test('CSV through local CPython to plotted metrics, filters, projections and copilot',async()=>{
  const csv=['Date,City,Category,Revenue,Expense',...Array.from({length:6},(_,i)=>[
    '2025-0'+(i+1)+'-12',i<3?'London':'Mumbai',i<3?'Cloud':'Services',100+20*i,50
  ].join(','))].join('\n')
  const review=new WorkbookReview(parseFile('ledger.csv',new TextEncoder().encode(csv).buffer))
  review.select(0)
  const rows=review.finish('USD')
  const py=await loadPyodide()
  for(const name of ['finance','atlas']) py.runPython(readFileSync('engine/'+name+'.py','utf8'))
  py.globals.set('raw',JSON.stringify(rows))
  py.runPython('import json\nrows = json.loads(raw)')
  const result:Result=JSON.parse(py.runPython("json.dumps(atlas(rows,'month'),allow_nan=False)"))
  assert.equal(result.totals.revenue,900)
  assert.equal(result.totals.expense,300)
  assert.equal(result.totals.profit,600)
  assert.equal(result.sites?.London,360)
  assert.equal(result.sites?.Mumbai,540)
  assert.equal(result.trend?.reduce((s,b)=>s+b.value,0),900)
  assert.ok(profile(result,rows).timed.includes('revenue'))
  assert.equal(result.forecast.revenue[0].period,'2025-07')
  assert.equal(result.forecast.revenue[0].value,220)
  const answer=JSON.parse(py.runPython("json.dumps(ask(rows,'Compare quarters'))"))
  assert.deepEqual(answer.chart.map((p:{value:number})=>p.value),[360,540])
  const range=relativeRange('2025-06-30',3)
  const subset=filter(rows,{...initialFilters(),...range,by:'category',match:'Services'})
  assert.equal(subset.length,3)
  py.globals.set('raw',JSON.stringify(subset))
  const selected=JSON.parse(py.runPython("json.dumps(atlas(json.loads(raw),'month'))"))
  assert.deepEqual(selected.sites,{Mumbai:540})
  assert.equal(selected.forecast.revenue,undefined)
})
