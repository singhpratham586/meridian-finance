import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown, ChevronLeft, ChevronRight, FilePlus2, ScanSearch, Search, X } from 'lucide-react'
import type { Dataset, Row } from '../types'
import { names, numeric } from './schema.ts'
import type { Role } from './schema.ts'
import { allColumns, findRows, reorder } from './records.ts'
import type { Ordering } from './records.ts'
import './import.css'
import './explorer.css'

type Props = {data:Dataset; rows:Row[]; onUpload:()=>void}
function label(field:string) {
  return Object.hasOwn(names,field) ? names[field as Role] : field
}
const exact = new Intl.NumberFormat(undefined,{maximumSignificantDigits:17})
function cell(value: Row[string]) {
  return typeof value === 'number' ? exact.format(value) : value ?? '—'
}

export function Explorer(props:Props) {
  return <RecordTable key={props.data.id} {...props}/>
}

function RecordTable({data,rows,onUpload}:Props) {
  const [query,setQuery] = useState('')
  const [size,setSize] = useState(20)
  const [page,setPage] = useState(0)
  const [order,setOrder] = useState<Ordering>()
  const [detail,setDetail] = useState<{row:Row;index:number}>()
  const dialog = useRef<HTMLDialogElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const search = useDeferredValue(query)
  const fields = useMemo(() => allColumns(data.rows),[data.rows])
  const results = useMemo(() => findRows(rows, search, order),[rows,search,order])
  const pages = Math.max(1,Math.ceil(results.length / size))
  const current = Math.min(page,pages-1)
  const start = current*size
  useEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0
  },[current,order,search,size])
  const changeQuery = (text:string) => {setPage(0);setQuery(text)}
  return <section className="imp imp-explorer panel" aria-label="Dataset records">
    <div className="imp-row">
      <div className="imp-name">
        <strong title={data.name}>{data.name}</strong>
        <span>{data.currency}</span>
      </div>
      <div className="imp-actions">
        <label className="imp-search"><Search size={16}/>
          <input type="search" placeholder="Search all fields" aria-label="Search all fields"
            value={query} onChange={e=>changeQuery(e.target.value)}/>
        </label>
        <button className="btn" onClick={onUpload}><FilePlus2 size={16}/> Import file</button>
      </div>
    </div>
    {results.length ? <div className="imp-grid" tabIndex={0} aria-label="Scrollable records" ref={viewport}>
      <table aria-label={data.name}>
        <thead>
          <tr><th scope="col">Row</th>
            {fields.map(field=>{
              const active = order?.field === field
              const Icon = !active ? ChevronsUpDown : order.descending ? ArrowDown : ArrowUp
              return <th key={field} scope="col" aria-sort={active ? order.descending ? 'descending' : 'ascending' : undefined}>
                <button type="button" title={'Sort by '+label(field)} onClick={()=>{setOrder(reorder(order,field));setPage(0)}}>
                  <span>{label(field)}</span><Icon size={14}/>
                </button>
              </th>
            })}
          </tr>
        </thead>
        <tbody>
          {results.slice(start,start+size).map(({row,index})=>{
            const inspect = () => {setDetail({row,index});dialog.current?.showModal()}
            return <tr key={index} onClick={inspect}>
              <th scope="row">
                <button type="button" aria-label={'Inspect row '+(index+1)} onClick={e=>{e.stopPropagation();inspect()}}>
                  <ScanSearch size={15}/>{(index+1).toLocaleString()}
                </button>
              </th>
              {fields.map(field=>{
                const value = row[field]
                const amount = numeric.has(field as Role) && typeof value === 'number'
                return <td key={field} title={String(value ?? '')}
                  className={value == null ? 'imp-quiet' : amount && value<0 ? 'imp-negative' : undefined}>
                  {cell(value)}
                </td>
              })}
            </tr>
          })}
        </tbody>
      </table>
    </div> : <div className="imp-empty">
      <Search size={23}/>
      {rows.length ? <>No records match this search.<button className="btn" onClick={()=>changeQuery('')}>Clear search</button></>
        : 'No records match the active filters.'}
    </div>}
    <div className="imp-row">
      <span role="status" className="imp-quiet">{results.length ? (start+1).toLocaleString()+'–'+Math.min(start+size,results.length).toLocaleString()+' of ' : ''}
        {results.length.toLocaleString()} rows · {fields.length} fields</span>
      <div className="imp-actions">
        <select aria-label="Rows per page" value={size} onChange={e=>{setPage(0);setSize(Number(e.target.value))}}>
          {[10,20,50,100].map(n=><option key={n} value={n}>{n} rows</option>)}
        </select>
        <button className="btn" aria-label="Previous page" disabled={!current} onClick={()=>setPage(current-1)}><ChevronLeft size={15}/></button>
        <span>{current+1} / {pages}</span>
        <button className="btn" aria-label="Next page" disabled={current+1 >= pages} onClick={()=>setPage(current+1)}><ChevronRight size={15}/></button>
      </div>
    </div>
    <dialog ref={dialog} aria-labelledby="imp-detail-title" onClose={()=>setDetail(undefined)}>
      <div className="imp-row">
        <h2 id="imp-detail-title">Row {detail && (detail.index+1).toLocaleString()} · {data.currency}</h2>
        <button className="btn" aria-label="Close row" onClick={()=>dialog.current?.close()}><X size={16}/></button>
      </div>
      <dl>{detail && fields.map(field=><div key={field}><dt>{label(field)}</dt><dd>{cell(detail.row[field])}</dd></div>)}</dl>
    </dialog>
  </section>
}
