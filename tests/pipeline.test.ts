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
  const csv=readFileSync(new URL('../public/sample-ledger.csv',import.meta.url),'utf8')
  const review=new WorkbookReview(parseFile('sample-ledger.csv',new TextEncoder().encode(csv).buffer))
  const sheet=review.select(0)
  assert.deepEqual(sheet.settings.columns.map(c=>c.role),['date','city','category','revenue','expense'])
  assert.equal(sheet.issues.duplicates,0)
  const rows=review.finish('USD')
  const py=await loadPyodide()
  for(const name of ['finance','atlas']) py.runPython(readFileSync('engine/'+name+'.py','utf8'))
  py.globals.set('raw',JSON.stringify(rows))
  py.runPython('import json\nrows = json.loads(raw)')
  const result:Result=JSON.parse(py.runPython("json.dumps(atlas(rows,'month'),allow_nan=False)"))
  assert.equal(result.totals.revenue,900)
  assert.equal(result.totals.expense,300)
  assert.equal(result.totals.profit,600)
  assert.equal(result.totals.margin.toFixed(1),'66.7')
  assert.equal(result.sites?.London,360)
  assert.equal(result.sites?.Mumbai,540)
  assert.equal(result.trend?.reduce((s,b)=>s+b.value,0),900)
  assert.ok(profile(result,rows).timed.includes('revenue'))
  assert.equal(result.forecast.revenue[0].period,'2025-07')
  assert.equal(result.forecast.revenue[0].value,220)
  assert.deepEqual(result.forecast.revenue.map(p=>p.value),[220,240,260])
  const answer=JSON.parse(py.runPython("json.dumps(ask(rows,'Compare quarters'))"))
  assert.deepEqual(answer.chart.map((p:{value:number})=>p.value),[360,540])
  const range=relativeRange('2025-06-30',3)
  const subset=filter(rows,{...initialFilters(),...range,by:'category',match:'Services'})
  assert.equal(subset.length,3)
  py.globals.set('raw',JSON.stringify(subset))
  const selected=JSON.parse(py.runPython("json.dumps(atlas(json.loads(raw),'month'))"))
  assert.deepEqual(selected.sites,{Mumbai:540})
  assert.equal(selected.forecast.revenue,undefined)
  const london=filter(rows,{...initialFilters(),by:'city',match:'London'})
  py.globals.set('raw',JSON.stringify(london))
  const first=JSON.parse(py.runPython("json.dumps(atlas(json.loads(raw),'month'))"))
  assert.equal(first.totals.profit,210)
  assert.equal(first.totals.revenue,360)
  assert.equal(first.totals.margin.toFixed(1),'58.3')
  assert.equal(first.forecast.revenue,undefined)
})
