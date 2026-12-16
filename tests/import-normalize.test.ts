import { strict as assert } from 'node:assert'
import test from 'node:test'
import { infer, headerIndex } from '../src/importer/schema.ts'
import { normalize, selectRows } from '../src/importer/normalize.ts'
import type { Cell } from '../src/importer/cells.ts'

function parse([header,...data]:Cell[][], dedup = false) {
  const {columns,order} = infer(header,data)
  return normalize(data,columns,order,dedup)
}
test('header inference skips title rows and handles blank and duplicate fields', () => {
  const sheet = [['Statement'],['Posting date','Amount','Description','Description',''], ['2026-05-06','-42','a','b','c']]
  assert.equal(headerIndex(sheet), 1)
  const [row] = selectRows(parse(sheet.slice(1)), 'USD')
  assert.deepEqual(row,{date:'2026-05-06', amount:-42, outflow:42, Description:'a','Description (2)':'b','Column 5':'c'})
})
test('does not combine differently denominated amounts or silently convert them', () => {
  const p = parse([['Currency','Revenue','Expense'],['USD','$54',20],['EUR','15 €',10],['USD','€10',30],['INR','foo','x'],['',100,100]])
  assert.deepEqual(p.units,['EUR','USD'])
  assert.equal(p.issues.conflicts,1)
  assert.equal(p.issues.empty,1)
  assert.deepEqual(selectRows(p,'EUR'),[{revenue:15,expense:10}])
  assert.deepEqual(selectRows(p,'USD'),[{revenue:54,expense:20}])
})
test('retains duplicate rows unless removal is requested, and preserves genuine zeros', () => {
  const rows = [['Date','Debit','Credit'],['31/03/2026',-2,0],['31/03/2026',-2,0],['31/02/2026',null,10]]
  assert.equal(parse(rows).records.length,3)
  const p = parse(rows,true)
  assert.equal(p.issues.duplicates,1)
  assert.equal(p.issues.missing,1)
  assert.equal(p.issues.invalid,1)
  assert.deepEqual(selectRows(p,'USD'), [{date:'2026-03-31',outflow:2,inflow:0},{date:null,outflow:null,inflow:10}])
})
test('transaction direction uses explicit business labels before sign', () => {
  const rows = [['Transaction type','Amount','Department'],['Expense',300,' Sales '],['Income',350,'Retail']]
  assert.deepEqual(selectRows(parse(rows),'USD'),[
    {type:'Expense',amount:300,expense:300,department:'Sales'},
    {type:'Income',amount:350,revenue:350,department:'Retail'},
  ])
})
test('city remains distinct from region, and labels in headers are applied', () => {
  const p = parse([['Region','Office City','Revenue in INR'],['South','Chennai','₹5,00,000']])
  assert.deepEqual(p.units,['INR'])
  assert.deepEqual(selectRows(p,'INR'),[{region:'South',city:'Chennai',revenue:500000}])
})
test('invalid and conflicting money tags cannot create mixed totals', () => {
  const p = parse([['Currency','Revenue'],['USD','EUR 100 USD'],['USD/EUR','20'],['USD',1e300],['USD','- 4']])
  assert.equal(p.issues.conflicts,2)
  assert.equal(p.issues.invalid,1)
  assert.deepEqual(selectRows(p,'USD'),[{revenue:-4}])
})
