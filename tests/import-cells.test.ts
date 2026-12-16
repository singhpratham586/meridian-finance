import assert from 'node:assert/strict'
import test from 'node:test'
import { money, unit, day, detectOrder } from '../src/importer/cells.ts'

test('money parses accounting notation, symbols, grouping and decimal separators', () => {
  for (const input of ['USD 1250.50', '1.250,50 €', '1 250,5', '₹1,250.50', 'Rs. 1250.5']) {
    assert.equal(money(input), 1250.5, input)
  }
  assert.equal(money('₹1,23,456.78'), 123456.78)
  assert.equal(money('($45.20)'), -45.2)
  assert.equal(money(0), 0)
  assert.equal(unit('profit (CAD)'), 'CAD')
  assert.equal(unit('HK$50'), 'HKD')
  for (const input of [null, Infinity, '', '-', '13%', 'hello', '=1+1', '1.00.2']) assert.equal(money(input), null)
})
test('dates respect order, leap years and calendar day regardless of timezone', () => {
  assert.equal(detectOrder(['11/14/2025']), 'MDY')
  assert.equal(detectOrder(['11/14/2025 3:46 PM']), 'MDY')
  assert.equal(day('05/02/2024','MDY'), '2024-05-02')
  assert.equal(day('05/02/2024','DMY'), '2024-02-05')
  assert.equal(day('Feb 29, 2024','DMY'), '2024-02-29')
  assert.equal(day('29-Feb-23','DMY'), null)
  assert.equal(day('2026-02-03T00:00:00+05:30','DMY'), '2026-02-03')
  assert.equal(day('2026-03','DMY'), '2026-03-01')
  assert.equal(day('2026-13-02','DMY'), null)
  assert.equal(day('2026-03-08 12:00 AM','MDY'), '2026-03-08')
  assert.equal(day('7-Market-2026','MDY'), null)
})
