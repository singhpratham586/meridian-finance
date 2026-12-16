import { useEffect, useRef, useState } from 'react'
import { FileUp, LoaderCircle, MonitorCheck, ShieldAlert, X } from 'lucide-react'
import type { Dataset } from '../types'
import type { Request, Response, Review } from './review.ts'
import { Mapping } from './Mapping'
import './import.css'

function Ledger() {
  return <svg className="imp-ledger" viewBox="0 0 116 96" fill="currentColor" aria-hidden="true">
    {[2,1,0].map(z => <g key={z} transform={'translate(58 '+(z*14+5)+')'} opacity={1-z*.28}>
      {Array.from({length:49}, (_,i) => {
        const x = i%7, y = Math.floor(i/7)
        const active = z === 0 && (x === 3 && y > 0 && y < 6 || y === 3 && x > 0 && x < 6)
        return <g key={i} transform={'translate('+((x-y)*8)+' '+((x+y)*4)+')'} fill={active ? 'var(--accent)' : 'currentColor'}>
          <path d="M0 0 7 3.5 0 7 -7 3.5Z"/>
          {x === 6 && <path d="M7 4.5V12L0 15.5V8Z" opacity={.35}/>}
          {y === 6 && <path d="M-7 4.5V12L0 15.5V8Z" opacity={.65}/>}
        </g>
      })}
    </g>)}
  </svg>
}

export function Upload({onImport,onCancel}:{onImport:(data:Dataset)=>void; onCancel:()=>void}) {
  const [review,setReview] = useState<Review>()
  const [file,setFile] = useState('')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [drag,setDrag] = useState(false)
  const [unit,setUnit] = useState('USD')
  const worker = useRef<Worker|null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const timeout = useRef(0)
  const currency = review?.units.length && !review.units.includes(unit) ? review.units[0] : unit
  function stop() {
    window.clearTimeout(timeout.current)
    worker.current?.terminate()
    worker.current = null
  }
  useEffect(() => () => stop(), [])
  function reset(message = '') {
    stop()
    setError(message)
    setReview(undefined)
    setBusy(false)
    setFile('')
    setUnit('USD')
    setDrag(false)
  }
  function send(request:Request) {
    const job = worker.current
    if (!job) return
    setBusy(true)
    window.clearTimeout(timeout.current)
    timeout.current = window.setTimeout(() => reset('The file took too long to read. Try a smaller dataset.'),45000)
    job.onmessage = ({data}:MessageEvent<Response>) => {
      if (worker.current !== job) return
      window.clearTimeout(timeout.current)
      setBusy(false)
      if (data.type === 'error') { reset(data.message); return }
      if (data.type === 'review') { setReview(data.review); return }
      stop()
      const sheet = review && review.sheets.length > 1 ? ' · '+review.sheets[review.settings.sheet] : ''
      const name = file.replace(/\.[^.]+$/,'') + sheet
      onImport({name, currency, rows:data.rows, id:crypto.randomUUID()})
    }
    job.postMessage(request)
  }
  function open(files:FileList|null) {
    if (!files?.length || busy) return
    if (files.length > 1) { reset('Choose one file at a time.'); return }
    const selected = files[0]
    reset()
    setFile(selected.name)
    try {
      const job = new Worker(new URL('./import.worker.ts', import.meta.url),{type:'module'})
      worker.current = job
      job.onerror = () => { if (worker.current === job) reset('The workbook could not be read. Try a smaller file or a CSV export.') }
      send({type:'open',file:selected})
    } catch { reset('This browser could not start the file reader. Reload and try again.') }
  }
  return <div className="imp">
    {review ? <Mapping file={file} review={review} busy={busy} currency={currency}
        onCurrency={setUnit} onReset={()=>reset()} send={send}/> :
      <div className="imp-landing">
        <input type="file" hidden accept=".csv,.xls,.xlsx" ref={picker}
          onChange={e => { open(e.target.files); e.target.value = '' }} />
        <button type="button" className={'imp-drop panel'+(drag ? ' imp-over' : '')}
          onClick={() => picker.current?.click()}
          onDragOver={e=>{ e.preventDefault(); setDrag(true) }}
          onDragLeave={()=>setDrag(false)}
          onDrop={e=>{e.preventDefault();setDrag(false);open(e.dataTransfer.files)}} disabled={busy}>
          {busy ? <><LoaderCircle className="imp-spin" size={34}/><strong role="status">Reading {file}…</strong>
            <span>Checking sheets, formats and column types</span></> :
          <><Ledger/>
            <strong>{drag ? 'Release to preview' : 'Drop a spreadsheet here'}</strong>
            <span>CSV, XLSX or XLS · Up to 10 MB</span>
            <span className="btn primary"><FileUp size={16}/> Choose file</span>
          </>}
        </button>
        {error && <div className="imp-error panel" role="alert"><ShieldAlert size={19}/>{error}</div>}
        <div className="imp-row">
          <p><MonitorCheck size={18}/> Files stay on this device. Review the data before importing.</p>
          <button className="btn" onClick={busy ? ()=>reset() : onCancel}><X size={15}/> Cancel</button>
        </div>
      </div>}
  </div>
}
