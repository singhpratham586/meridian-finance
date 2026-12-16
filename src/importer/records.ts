import type { Row } from '../types'

export type Ordering = {field:string; descending:boolean}
export const allColumns = (rows:Row[]) => {
  const fields = new Set<string>()
  for (const row of rows) for (const name of Object.keys(row)) fields.add(name)
  return Array.from(fields)
}
const collator = new Intl.Collator(undefined,{numeric:true,sensitivity:'base'})
export function findRows(rows:Row[], query:string, ordering?:Ordering) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = rows.map((row,index) => ({row,index})).filter(({row}) => {
    if (!terms.length) return true
    const haystack = Object.values(row).join(' ').toLowerCase()
    return terms.every(term => haystack.includes(term))
  })
  if (!ordering) return matches
  const {field,descending} = ordering
  return matches.sort((a,b) => {
    const x = a.row[field], y = b.row[field]
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1
    const delta = typeof x === 'number' && typeof y === 'number' ? x-y : collator.compare(String(x),String(y))
    return descending ? -delta : delta
  })
}
export function reorder(order:Ordering|undefined, field:string):Ordering|undefined {
  if (order?.field !== field) return {field,descending:false}
  return order.descending ? undefined : {field,descending:true}
}
