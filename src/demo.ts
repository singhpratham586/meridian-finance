import type { Dataset, Row } from './types'
const offices:[string,string,number][]=[
  ['New York','North America',25],['London','Europe',22],['Singapore','Asia Pacific',11],
  ['São Paulo','Latin America',9],['Dubai','Middle East',7],['Tokyo','Asia Pacific',6],
  ['Sydney','Asia Pacific',4],['San Francisco','North America',10],['Cape Town','Africa',6]
]
// An explicitly synthetic, repeatable example. User sheets never inherit these values.
export function example():Dataset {
  let seed=4192
  function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
  const rows:Row[]=[]
  for(let m=0;m<36;m++) for(let w=0;w<6;w++) {
    const i=m*6+w
    const trend=840+2.4*i+94*Math.sin(i*.31)+48*Math.cos(i*.87)+120*random()
    offices.forEach(([city,region,weight],index)=>{
      const revenue=Math.round(weight*trend*(.81+random()*.38)*1.84)
      const expense=Math.round(revenue*(.44+random()*.42))
      const day=1+w*4+Math.floor(random()*4)
      const date=new Date(Date.UTC(2023,m,day)).toISOString().slice(0,10)
      rows.push({date,city,region,revenue,expense,
        inflow:Math.round(revenue*(.9+random()*.15)),outflow:Math.round(expense*(.9+random()*.15)),
        budget:Math.round(revenue*.7),cogs:Math.round(expense*.49),
        source:['Subscriptions','Licenses','Advisory','Partnerships'][index%4],
        category:['Operations','Technology','Payroll','Marketing','Travel'][Math.floor(random()*5)],
        department:['Sales','Growth','Engineering','Support'][Math.floor(random()*4)]})
    })
  }
  return {id:'demo',demo:true,name:'Global operations',currency:'USD',rows:rows.sort((a,b)=>String(a.date).localeCompare(String(b.date)))}
}
