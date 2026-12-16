import { strict as assert } from 'node:assert'
import test from 'node:test'
import { WorkbookReview } from '../src/importer/review.ts'

test('sheet switching, date correction and manual roles update the import result', () => {
  const book = new WorkbookReview([
    {name:'Budget',rows:[['Budget'],[100]]},
    {name:'Sales',rows:[['Summary', null],['Day','EUR proceeds'],['03/12/2025','1,56'],['03/12/2025','1,56']]},
  ])
  assert.equal(book.select(0).counts.USD,undefined)
  assert.deepEqual(book.finish('USD'),[{budget:100}])
  const review = book.select(1,1)
  assert.equal(review.localDates,true)
  assert.equal(review.units[0],'EUR')
  assert.equal(review.issues.duplicates,1)
  const settings = review.settings
  settings.order = 'MDY'
  settings.dedup = true
  settings.columns[1].role = 'revenue'
  assert.equal(book.update(settings).counts.EUR,1)
  assert.deepEqual(book.finish('EUR'),[{date:'2025-03-12',revenue:1.56}])
  assert.throws(() => book.finish('USD'), /valid records/)
})
test('cannot commit two columns to the same financial metric', () => {
  const book = new WorkbookReview([{name:'Totals',rows:[['Revenue','Expense'],[50,30]]}])
  const {settings} = book.select(0)
  settings.columns[1].role = 'revenue'
  assert.equal(book.update(settings).repeated,'revenue')
  assert.throws(() => book.finish('USD'), /mapping/)
})
