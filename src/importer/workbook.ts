import * as XLSX from '@e965/xlsx'
import { unit } from './cells.ts'
import type { Cell } from './cells.ts'
import type { Sheet } from './schema.ts'

export const maxBytes = 10 * 1024 * 1024
const maxRows = 50_001, maxColumns = 100, maxCells = 1_000_000
const tooLarge = 'Use at most 50,000 data rows per sheet, 100 columns and 1 million cells across the file.'
const invalid = 'Unable to read this file. Open it in a spreadsheet app and save a new, unprotected copy.'

export function validateFile(name:string, size:number) {
  if (!/\.(csv|xlsx|xls)$/i.test(name)) throw new Error('Choose a .csv, .xlsx or .xls file.')
  if (!size) throw new Error('This file is empty. Choose a file with headers and data.')
  if (size > maxBytes) throw new Error('This file exceeds 10 MB. Try a smaller export.')
}

function delimiter(text:string) {
  let inside = false
  const counts:Record<string, number> = { ',':0, ';':0, '\t':0, '|':0 }
  for (const c of text.slice(0,65536)) {
    if (c === '"') inside = !inside
    if (!inside && c in counts) counts[c]++
    if (!inside && (c === '\r' || c === '\n') && Object.values(counts).some(Boolean)) break
  }
  return Object.keys(counts).sort((a,b) => counts[b]-counts[a])[0]
}
function csv(bytes:ArrayBuffer):Sheet {
  const marker = new Uint8Array(bytes)
  const encoding = marker[0] === 255 && marker[1] === 254 ? 'utf-16le' :
    marker[0] === 254 && marker[1] === 255 ? 'utf-16be' : 'utf-8'
  let text:string
  try { text = new TextDecoder(encoding,{fatal:true}).decode(bytes) }
  catch { throw new Error('Save the CSV as UTF-8 and try again.') }
  if (/[\x00-\x08\x0b-\x0c\x0e-\x1f]/.test(text)) throw new Error(invalid)
  const directive = text.match(/^sep=(.)\r?\n/i)
  if (directive) text = text.slice(directive[0].length)
  const split = directive?.[1] || delimiter(text)
  const rows: Cell[][] = []
  let row:Cell[] = [], width = 0, field = '', quoted = false
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n'
    if (c === '"' && (quoted || !field)) {
      if (quoted && text[i+1] === '"') { field += '"'; i++ }
      else quoted = !quoted
    } else if (!quoted && (c === split || c === '\n' || c === '\r')) {
      row.push(field.trim() || null)
      field = ''
      if (row.length > maxColumns) throw new Error(tooLarge)
      if (c !== split) {
        if (row.some(v => v != null)) rows.push(row)
        width = Math.max(width, row.length)
        if (rows.length > maxRows || width * rows.length > maxCells) throw new Error(tooLarge)
        row = []
        if (c === '\r' && text[i+1] === '\n') i++
      }
    } else field += c
  }
  if (quoted) throw new Error('A quoted CSV field is missing its closing quote.')
  for (const cells of rows) while (cells.length < width) cells.push(null)
  return { name:'CSV', rows }
}

// Inspect central-directory sizes before handing compressed XLSX data to SheetJS.
function checkArchive(view:DataView) {
  let end = view.byteLength - 22
  const floor = Math.max(0,end - 65535)
  while (end >= floor && view.getUint32(end,true) !== 0x06054b50) end--
  if (end < floor) throw new Error(invalid)
  const entries = view.getUint16(end + 10,true)
  if (!entries || entries > 3000) throw new Error(invalid)
  let offset = view.getUint32(end+16,true), expanded = 0
  for (let i = 0; i < entries; i++) {
    if (offset+46 > end || view.getUint32(offset,true) !== 0x02014b50) throw new Error(invalid)
    expanded += view.getUint32(offset+24,true)
    if (expanded > 80 * 1024 * 1024) throw new Error('Expanded workbook exceeds 80 MB. Split the file and try again.')
    offset += 46 + view.getUint16(offset+28,true) + view.getUint16(offset+30,true) + view.getUint16(offset+32,true)
  }
}

function value(cell?: XLSX.CellObject): Cell {
  if (cell?.v == null || cell.t === 'z') return null
  if (cell.t === 'e') return '#ERROR'
  if (cell.v instanceof Date) return Number.isNaN(+cell.v) ? '#ERROR' : cell.v.toISOString().slice(0,10)
  if (typeof cell.v === 'number') {
    const format = String(cell.z || '').replace(/\[\$([^-]*)-[^\]]*\]/g, '$1')
    const code = unit(format)
    return code ? code+' '+cell.v : cell.v
  }
  return String(cell.v).trim() || null
}
function sheets(bytes:ArrayBuffer, modern:boolean):Sheet[] {
  const view = new DataView(bytes)
  if (view.byteLength < 8) throw new Error(invalid)
  if (modern) {
    if (view.getUint32(0) !== 0x504b0304) throw new Error(invalid)
    checkArchive(view)
  } else if (view.getUint32(0) !== 0xd0cf11e0) throw new Error(invalid)
  let book: XLSX.WorkBook
  try {
    book = XLSX.read(bytes,{type:'array',dense:true, cellDates:true, cellNF:true,
      cellFormula:false, cellHTML:false, cellText:false, sheetRows:maxRows+1})
  } catch { throw new Error(invalid) }
  const result:Sheet[] = []
  let cells = 0
  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name]
    if (!sheet?.['!ref']) continue
    const {s,e} = XLSX.utils.decode_range(sheet['!fullref'] || sheet['!ref'])
    const width = e.c-s.c+1, height = e.r-s.r+1
    cells += width * height
    if (width > maxColumns || e.r >= maxRows || cells > maxCells) throw new Error(tooLarge)
    const rows: Cell[][] = []
    for (let i = s.r; i <= e.r; i++) {
      const line = sheet['!data']?.[i]
      if (!line) continue
      const row = Array.from({length:width}, (_,n) => value(line[s.c+n]))
      if (row.some(v => v != null)) rows.push(row)
    }
    result.push({name,rows})
  }
  return result
}
export function parseFile(name:string, bytes:ArrayBuffer): Sheet[] {
  validateFile(name,bytes.byteLength)
  const results = /\.csv$/i.test(name) ? [csv(bytes)] : sheets(bytes,/\.xlsx$/i.test(name))
  const usable = results.filter(sheet => sheet.rows.length > 1)
  if (!usable.length) throw new Error('No data rows found. Include a header and at least one row of data.')
  return usable
}
