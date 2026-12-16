import { geoEquirectangular, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import world from 'world-atlas/land-50m.json'

export const rad=Math.PI/180
export type V=[number,number,number]
export type Hub={name:string;point:V;value:number}
export function sphere(lon:number,lat:number):V {
  const c=Math.cos(lat*rad)
  return [Math.sin(lon*rad)*c,Math.sin(lat*rad),Math.cos(lon*rad)*c]
}
let mesh:Float32Array|undefined
// Sample the land mask at constant arc length to give every pixel a physical location.
export function continents(){
  if(mesh)return mesh
  const mask=document.createElement('canvas')
  mask.width=2160;mask.height=1080
  const ctx=mask.getContext('2d',{willReadFrequently:true})!
  const projection=geoEquirectangular().scale(mask.width/(2*Math.PI)).translate([1080,540])
  const draw=geoPath(projection,ctx)
  ctx.beginPath()
  draw(feature(world as any,world.objects.land as any))
  ctx.fill()
  const pixels=ctx.getImageData(0,0,2160,1080).data
  const points=[]
  for(let j=1;j<209;j++){
    const lat=j*180/209-90
    const cols=Math.round(418*Math.cos(lat*rad))
    for(let k=0;k<cols;k++){
      const lon=360*(k+.5*(j%2))/cols-180
      const offset=Math.floor(6*(90-lat))*2160+Math.floor(6*(lon+180))
      if(pixels[4*offset+3]>75) points.push(...sphere(lon,lat),.70+.3*Math.abs(Math.sin(k*227.32+j*12.32)))
    }
  }
  return mesh=Float32Array.from(points)
}
export function camera(longitude:number,latitude:number){
  const c=Math.cos(longitude*rad),s=Math.sin(longitude*rad),t=Math.cos(latitude*rad),u=Math.sin(latitude*rad)
  return (x:number,y:number,z:number,out:V=[0,0,0])=>{
    const a=x*c-z*s,b=x*s+z*c,h=b*u-y*t
    out[0]=a;out[1]=h;out[2]=b*t+y*u
    return out
  }
}
export function route(from:V,to:V){
  const theta=Math.acos(Math.min(1,Math.max(-1,from.reduce((a,n,i)=>a+n*to[i],0))))
  const path:V[]=[]
  if(theta<.001 || theta>Math.PI-.001)return path
  for(let i=0;i<=100;i++){
    const u=i/100, lift=(1+Math.sin(u*Math.PI)*(.065+.146*theta))/Math.sin(theta)
    const a=lift*Math.sin(theta*(1-u)),b=lift*Math.sin(theta*u)
    path.push([a*from[0]+b*to[0],a*from[1]+b*to[1],a*from[2]+b*to[2]])
  }
  return path
}
export const parallel=(lat:number)=>Array.from({length:181},(_,i)=>sphere(i*2-180,lat))
export const meridian=(lon:number)=>Array.from({length:91},(_,i)=>sphere(lon,i*2-90))
