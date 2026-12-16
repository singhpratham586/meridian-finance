import {format,label} from './format'
import type {Dataset,Result,Row} from './types'
export type ExportKind='xlsx'|'csv'|'pptx'|'summary'|'report'
function download(blob:Blob,name:string) {
  const url=URL.createObjectURL(blob),a=document.createElement('a')
  a.href=url;a.download=name;a.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),30000)
}
const safe=(v:Row[string])=>typeof v==='string'&&/^[\s\uFEFF]*[=+@\-\t\r]/.test(v)?"'"+v:v
export async function exportFile(kind:ExportKind,data:Dataset,rows:Row[],r:Result){
 const name=(data.name.replace(/[^\p{L}\p{N}_-]/gu,'_').slice(0,64)||'Meridian')+'-'+data.currency
 const scope=data.name+'   /   '+rows.length.toLocaleString()+' records   /   '+data.currency+(data.demo?'   /   Example data':'')
 const facts=Object.entries(r.totals).map(([k,v])=>[label(k),format(v,k,data.currency)])
 if(kind==='summary'){
   const summary=[scope,r.summary,...facts.map(f=>f.join('   ')),...r.insights.map(i=>[i.title,i.detail,i.evidence].join('\n')),...r.warnings]
   download(new Blob([summary.join('\n\n')],{type:'text/plain;charset=utf-8'}),name+'-summary.txt')
 }else if(kind==='pptx'){
   const {default:Pptx}=await import('pptxgenjs')
   const ppt=new Pptx()
   ppt.layout='LAYOUT_WIDE';ppt.author='Meridian';ppt.title=data.name
   function slide(title:string){
     const s=ppt.addSlide()
     s.background={color:'0D0F11'}
     s.addText('MERIDIAN     /     '+scope,{x:.68,y:.44,w:12,h:.36,color:'FF883D',fontFace:'Consolas',fontSize:13,fit:'shrink'})
     s.addText(title,{x:.65,y:1.08,w:12,h:.65,fontSize:32,bold:true,color:'F0F2F4',fit:'shrink'})
     return s
   }
   const start=slide('Financial performance')
   start.addText(r.summary,{x:.7,y:1.95,w:11.8,h:1.4,fontSize:19,color:'B9C1C5',fit:'shrink'})
   facts.slice(0,6).forEach(([title,value],i)=>{
     const x=.7+4*(i%3),y=3.7+1.45*Math.floor(i/3)
     start.addText(title,{x,y,w:3.75,h:.44,fontSize:16,color:'B6B9BD'})
     start.addText(value,{x,y:y+.44,w:3.75,h:.7,fontSize:24,color:'FFFFFF',fontFace:'Consolas',fit:'shrink'})
   })
   const metric=Object.keys(r.totals)[0]
   const history=r.periods.filter(p=>typeof p[metric]==='number').slice(-12)
   if(history.length>1){
     const s=slide(label(metric)+' over time')
     s.addChart(ppt.ChartType.bar,[{name:label(metric),labels:history.map(p=>p.period),values:history.map(p=>Number(p[metric]))}],{
       x:.66,y:2,w:12,h:4.85,barDir:'col',chartColors:['FF782D'],catAxisLabelColor:'CDD1D7',valAxisLabelColor:'CDD1D7'
     })
   }
   for(let n=0;n<Math.min(r.insights.length,6);n+=3){
     const s=slide('Key findings')
     r.insights.slice(n,n+3).forEach((item,i)=>{
        const y=2.02+1.67*i
        s.addText(item.title,{x:.7,y,w:12,h:.45,fontSize:17,color:'FF8B4B',fit:'shrink'})
        s.addText(item.detail+' '+item.evidence,{x:.7,y:y+.45,w:11.8,h:1.1,fontSize:14,color:'EBEDF0',fit:'shrink'})
     })
   }
   await ppt.writeFile({fileName:name+'.pptx'})
 }else{
   const XLSX=await import('@e965/xlsx')
   const book=XLSX.utils.book_new()
   const add=(sheet:string,matrix:Row[string][][])=>XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(matrix),sheet)
   if(kind==='report'){
     add('Summary',[[scope],[r.summary],...facts,...r.warnings.map(x=>[x])])
     const keys=['period',...Object.keys(r.totals)]
     add('Performance',[keys,...r.periods.map(p=>keys.map(k=>p[k]??null))])
     add('Insights',[['Finding','Explanation','Evidence'],...r.insights.map(i=>[i.title,i.detail,i.evidence])])
     add('Forecast',[[r.assumptions],['Metric','Period','Expected','Low','High'],...Object.entries(r.forecast).flatMap(([k,series])=>series.map(p=>[k,p.period,p.value,p.low,p.high]))])
   }else{
     const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))]
     const clean=kind==='csv'?safe:(v:Row[string])=>v
     add('Ledger',[keys.map(clean),...rows.map(r=>keys.map(k=>clean(r[k]??null)))])
   }
   if(kind==='csv') download(new Blob(['\uFEFF'+XLSX.utils.sheet_to_csv(book.Sheets.Ledger,{forceQuotes:true})],{type:'text/csv;charset=utf-8'}),name+'.csv')
   else XLSX.writeFile(book,name+(kind==='report'?'-performance':'')+'.xlsx')
 }
}
