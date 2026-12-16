import type {Row} from './types'
export type Filters = {from:string;to:string;by:string;match:string}
export function bounds(rows:Row[]) {
  let min='',max=''
  for (const row of rows) {
    if(typeof row.date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(row.date))continue
    if(!min||row.date<min)min=row.date
    if(!max||row.date>max)max=row.date
  }
  return {min,max}
}
export function initialFilters(demo=false):Filters{
  return {from:demo?'2025-01-01':'',to:demo?'2025-12-31':'',by:'',match:''}
}
export function filter(rows:Row[],f:Filters){
  return rows.filter(r=>(!f.match||r[f.by]===f.match) &&
    ((!f.from&&!f.to)||(typeof r.date==='string'&&r.date>=f.from&&(!f.to||r.date<=f.to))))
}
export function dimensions(rows:Row[]){
  return ['region','department','category','source','city'].filter(k=>rows.some(r=>typeof r[k]==='string'&&!!r[k]))
}
export const unique=(rows:Row[],key:string)=>Array.from(new Set(rows.map(r=>r[key]).filter((s):s is string=>typeof s==='string'&&s!==''))).sort()
export function relativeRange(end:string,months:number){
  const d=new Date(end+'T00:00:00Z')
  d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-months+1)
  return {from:d.toISOString().slice(0,10),to:end}
}
