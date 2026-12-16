import atlas from '../engine/atlas.py?raw'
import code from '../engine/finance.py?raw'
import type { PyodideInterface } from 'pyodide'

async function load():Promise<PyodideInterface> {
  const indexURL = new URL('/runtime/', self.location.origin).href
  const {loadPyodide} = await import(/* @vite-ignore */ indexURL+'pyodide.mjs')
  const py = await loadPyodide({indexURL})
  py.runPython(code + '\n' + atlas)
  py.runPython(`
import json
def compute(payload):
    job = json.loads(payload)
    if job.get('question'):
        answer = ask(job['rows'], job['question'], job['grain'])
    else:
        answer = atlas(job['rows'], job['grain'])
    return json.dumps(answer, allow_nan=False)
`)
  return py
}
let ready:Promise<PyodideInterface>|undefined
self.onmessage = async ({data})=>{
  try {
    const py=await (ready??=load())
    // The ledger and user questions cross the runtime boundary as data, never as source.
    const compute=py.globals.get('compute')
    try {
      self.postMessage({id:data.id,value:JSON.parse(compute(data.payload))})
    } finally {compute.destroy()}
  } catch(e) {
    if(import.meta.env.DEV) console.error(e)
    ready=undefined
    self.postMessage({id:data.id,error:'Calculation failed. Check numeric columns and try again.'})
  }
}

