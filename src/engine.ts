import type {Answer,Grain,Result,Row} from './types'

let worker:Worker|undefined
let id=0
const jobs=new Map<number,{resolve:(data:any)=>void,reject:(error:Error)=>void,timer:number}>()
export function stopEngine(){
  worker?.terminate()
  worker=undefined
  jobs.forEach(j=>{clearTimeout(j.timer);j.reject(new Error('The calculation stopped. Please retry or use a smaller selection.'))})
  jobs.clear()
}
function run<T>(rows:Row[],grain:Grain,question?:string):Promise<T>{
  if(!worker) {
    worker=new Worker(new URL('./engine.worker.ts',import.meta.url),{type:'module'})
    worker.onerror=stopEngine
    worker.onmessage=({data})=>{
      const job=jobs.get(data.id)
      if(job){
        clearTimeout(job.timer)
        jobs.delete(data.id)
        if(data.error) job.reject(new Error(data.error))
        else job.resolve(data.value)
      }
    }
  }
  return new Promise((resolve,reject)=>{
    jobs.set(++id,{resolve,reject,timer:window.setTimeout(stopEngine,90000)})
    worker!.postMessage({id,payload:JSON.stringify({rows,grain,question})})
  })
}
export const calculate=(rows:Row[],grain:Grain)=>run<Result>(rows,grain)
export const query=(rows:Row[],grain:Grain,q:string)=>run<Answer>(rows,grain,q)
