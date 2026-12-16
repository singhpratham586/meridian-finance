import type { Cell, DateOrder } from './cells.ts'
import { usesLocalOrder } from './cells.ts'
import { headerIndex, infer } from './schema.ts'
import type { Column, Sheet } from './schema.ts'
import { normalize, selectRows } from './normalize.ts'
import type { Row } from '../types'

export type Settings = {
  sheet:number; header:number; columns:Column[]; order:DateOrder; dedup:boolean
}
export type Request =
  | {type:'open'; file:File}
  | {type:'sheet'; index:number; header?:number}
  | {type:'profile'; settings:Settings}
  | {type:'finish'; currency:string}
export type Review = {
  sheets:string[]; total:number; sample:Cell[][]; settings:Settings
  counts:Record<string,number>; unlabelled:number; localDates:boolean
} & Omit<ReturnType<typeof normalize>,'records'>
export type Response =
  | {type:'review'; review:Review}
  | {type:'rows'; rows:Row[]}
  | {type:'error'; message:string}

export class WorkbookReview {
  private sheets:Sheet[]
  private profile?: ReturnType<typeof normalize>
  constructor(sheets:Sheet[]) { this.sheets = sheets }
  select(sheet:number, header?:number):Review {
    const {rows} = this.sheets[sheet]
    const index = header ?? Math.min(headerIndex(rows), rows.length - 2)
    const detected = infer(rows[index], rows.slice(index+1, index+151))
    return this.update({sheet,header:index,dedup:false,...detected})
  }
  update(settings:Settings):Review {
    const {sheet,header,columns,order,dedup} = settings
    const {rows} = this.sheets[sheet]
    const data = rows.slice(header+1)
    const dateIndex = columns.findIndex(c => c.role === 'date')
    const localDates = dateIndex !== -1 && data.some(row => usesLocalOrder(row[dateIndex]))
    const profile = this.profile = normalize(data,columns,order,dedup)
    const {records,...meta} = profile
    const counts: Record<string,number> = {}
    let unlabelled = 0
    for (const r of records) {
      if (r.currency) counts[r.currency] = (counts[r.currency] || 0) + 1
      else unlabelled++
    }
    return {
      ...meta, settings, localDates, total:rows.length, sample:data.slice(0,5),
      sheets:this.sheets.map(s => s.name), counts, unlabelled
    }
  }
  finish(currency:string):Row[] {
    if (!this.profile || this.profile.repeated) throw new Error('Review your column mapping first.')
    const rows = selectRows(this.profile,currency)
    if (!rows.length) throw new Error('No valid records found for this currency.')
    return rows
  }
}
