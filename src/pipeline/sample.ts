import type { Request,Response,Review } from '../importer/review'
import type { Row } from '../types'

export type Ledger = { review:Review; rows:Row[] }

// Exercise the dashboard importer, including its real file and worksheet checks.
export async function readExample(signal:AbortSignal):Promise<Ledger> {
  const response=await fetch('/sample-ledger.csv',{signal})
  if(!response.ok) throw new Error('The example CSV could not be loaded.')
  const csv=await response.blob()
  signal.throwIfAborted()
  const worker=new Worker(new URL('../importer/import.worker.ts',import.meta.url),{type:'module'})
  const send=(message:Request)=>worker.postMessage(message)
  let timer:number|undefined
  try{
    return await new Promise<Ledger>((resolve,reject)=>{
      let review:Review|undefined
      const failed=()=>reject(new Error('The example file could not be read.'))
      worker.onerror=failed
      signal.addEventListener('abort',failed,{once:true})
      timer=window.setTimeout(failed,30000)
      worker.onmessage=({data}:MessageEvent<Response>)=>{
        if(data.type==='error') return reject(new Error(data.message))
        if(data.type==='review') {
          review=data.review
          send({type:'finish',currency:'USD'})
        } else if(review) resolve({review,rows:data.rows})
        else failed()
      }
      send({type:'open',file:new File([csv],'sample-ledger.csv',{type:'text/csv'})})
    })
  } finally {
    window.clearTimeout(timer)
    worker.terminate()
  }
}
