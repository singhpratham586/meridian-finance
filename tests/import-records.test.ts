import assert from 'node:assert/strict'
import test from 'node:test'
import { allColumns, findRows, reorder } from '../src/importer/records.ts'

const records = [
  {city:'Tokyo',amount:null},{city:'Osaka',amount:5},
  {city:'Tokyo',amount:34,category:'Travel'}, {city:'Tokyo',amount:8,category:'Travel'},
]

test('explorer finds sparse fields and supports multi-term case-insensitive search', () => {
  assert.deepEqual(allColumns(records),['city','amount','category'])
  assert.deepEqual(findRows(records,'TOKYO travel 8').map(r=>r.index),[3])
  assert.deepEqual(findRows(records,'null'),[])
})
test('three-stage sort preserves source order and places missing cells last both ways', () => {
  const copy = structuredClone(records)
  const asc = reorder(undefined,'amount')
  const desc = reorder(asc,'amount')
  assert.deepEqual(findRows(records,'',asc).map(r=>r.index),[1,3,2,0])
  assert.deepEqual(findRows(records,'',desc).map(r=>r.index),[2,3,1,0])
  assert.deepEqual(findRows(records,'',reorder(desc,'amount')).map(r=>r.index),[0,1,2,3])
  assert.deepEqual(records,copy)
})
