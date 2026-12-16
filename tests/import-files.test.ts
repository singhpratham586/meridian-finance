import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as XLSX from '@e965/xlsx'
import { parseFile, validateFile, maxBytes } from '../src/importer/workbook.ts'
import { infer } from '../src/importer/schema.ts'
import { selectRows, normalize } from '../src/importer/normalize.ts'

const encode = (text:string) => new TextEncoder().encode(text).buffer

test('CSV handles escaped quotes, quoted newlines, trailing blanks and inert formulas', () => {
  const data = '\ufeffDate,Revenue,Comments,\r\n2025-01-12,"$1,000.80","wow, ""neat""\nnote",\n2025-01-13,0,=2+2,'
  const [sheet] = parseFile('income.CSV',encode(data))
  assert.deepEqual(sheet.rows,[
    ['Date','Revenue','Comments',null], ['2025-01-12','$1,000.80','wow, "neat"\nnote',null],
    ['2025-01-13','0','=2+2',null],
  ])
})
test('CSV infers European separators, supports manually specified delimiters', () => {
  for (const separator of [';', '\t', '|']) {
    for (const prelude of ['', 'sep=' + separator + '\n']) {
      const source = prelude + 'Amount' + separator + 'Segment\n125,45' + separator + 'East'
      const [{rows}] = parseFile('sales.csv', encode(source))
      assert.deepEqual(rows,[['Amount','Segment'],['125,45','East']])
    }
  }
})
for (const bookType of ['xls','xlsx'] as const) {
  test('Excel ' + bookType + ' reads multiple worksheets, exact values and formatted dates', () => {
    const book = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([[]]),'Empty')
    const cash = XLSX.utils.aoa_to_sheet([['Date','Amount'],[45658,12.3456]])
    cash.A2.z = 'yyyy-mm-dd'
    cash.B2.z = '$#,##0.00'
    XLSX.utils.book_append_sheet(book,cash,'Cash flow')
    XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Amount'],[0]]),'Flat')
    const bytes:ArrayBuffer = XLSX.write(book,{bookType,type:'array'})
    const before = bytes.slice()
    const sheets = parseFile('data.' + bookType,bytes)
    assert.deepEqual(bytes,before)
    assert.deepEqual(sheets.map(s => s.name),['Cash flow','Flat'])
    const [headers,...data] = sheets[0].rows
    const {columns,order} = infer(headers,data)
    const profile = normalize(data,columns,order,false)
    assert.deepEqual(profile.units,['USD'])
    assert.deepEqual(selectRows(profile,'USD'),[{date:'2025-01-01', amount:12.3456}])
    assert.deepEqual(sheets[1].rows,[['Amount'],[0]])
  })
}
test('invalid, empty, oversized and disguised files are refused', () => {
  assert.throws(() => validateFile('ok.csv',maxBytes+1), /10 MB/)
  assert.throws(() => validateFile('bad.zip',3), /Choose/)
  assert.throws(() => parseFile('bad.csv',encode('')), /empty/)
  assert.throws(() => parseFile('bad.csv',encode('a,b')), /No data/)
  assert.throws(() => parseFile('bad.csv',encode('a,b\n1,"hello')), /quote/)
  assert.throws(() => parseFile('bad.csv',encode('a,b\n1,\x00')), /Unable/)
  assert.throws(() => parseFile('bad.xlsx',encode('fake workbook')), /Unable/)
  assert.throws(() => parseFile('bad.xls',encode('fake workbook')), /Unable/)
  assert.throws(() => parseFile('bad.xlsx',encode('PK\x03\x04'+'a'.repeat(64))), /Unable/)
  assert.throws(() => parseFile('wide.csv',encode('a,'.repeat(100)+'a\nx')), /columns/)
})
