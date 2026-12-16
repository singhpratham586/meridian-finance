import {camera,continents,meridian,parallel,route,type V,type Hub} from './geometry'
const grid=[...Array.from({length:11},(_,i)=>parallel(15*i-75)),...Array.from({length:24},(_,i)=>meridian(i*15))]
const tones=Array.from({length:32},(_,i)=>'rgb('+[i*8,i*8.1,i*8.2].join(',')+')')
const tau=Math.PI*2
type Hit={x:number;y:number;name:string;width?:number}
export function renderer(ctx:CanvasRenderingContext2D,hubs:Hub[]){
  const pixels=continents()
  const paths=hubs.length<2?[]:hubs.slice(1,10).map((hub,i)=>{
    const hubIndex=i>2 && i%2 ? 2:0
    return route(hubs[hubIndex].point,hub.point)
  })
  if(hubs.length>4){
    paths.push(route(hubs[3].point,hubs[4].point))
    if(hubs.length>7)paths.push(route(hubs[0].point,hubs[7].point))
  }
  const star=(n:number)=>Math.abs((Math.sin(n*457.34)*47939.123)%1)
  return (w:number,h:number,lon:number,lat:number,zoom:number,time:number,active?:string,light=false)=>{
    const R=Math.min(w*.428,h*.435)*zoom, ox=w/2,oy=h*.514
    const view=camera(lon,lat)
    const hits:Hit[]=[]
    ctx.clearRect(0,0,w,h)
    ctx.save();ctx.translate(ox,oy)
    const circle=(x:number,y:number,r:number,fill?:string,stroke?:string,width=1)=>{
      ctx.beginPath();ctx.arc(x,y,r,0,tau)
      if(fill){ctx.fillStyle=fill;ctx.fill()}
      if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()}
    }
    const haze=ctx.createRadialGradient(0,0,R*.96,0,0,R*1.255)
    haze.addColorStop(0,'rgba(202,219,245,.16)');haze.addColorStop(.36,'rgba(172,197,222,.035)');haze.addColorStop(1,'rgba(170,200,228,0)')
    ctx.fillStyle=haze;ctx.fillRect(-R*1.26,-R*1.26,R*2.52,R*2.52)
    for(let i=0;i<610;i++){
      const a=star(i)*tau,d=R*(1.01+Math.pow(star(i+89),1.8)*.49)
      ctx.fillStyle=light?'rgba(0,0,0,.24)':'rgba(224,231,237,'+(.12+.48*star(i+21))+')'
      ctx.fillRect(d*Math.cos(a),d*Math.sin(a),i%10?1:1.7,i%10?1:1.7)
    }
    const sea=ctx.createRadialGradient(-.19*R,-.31*R,.07*R,0,0,R)
    sea.addColorStop(0,'#15191c');sea.addColorStop(.52,'#090b0d');sea.addColorStop(.91,'#060709');sea.addColorStop(1,'#22272b')
    ctx.fillStyle=sea;ctx.beginPath();ctx.arc(0,0,R,0,tau);ctx.fill()
    circle(0,0,R,undefined,'rgba(227,236,246,.41)',.9)
    const tmp:V=[0,0,0]
    function curve(path:V[],raised:boolean,color:string,width:number,highlight=-1){
      ctx.beginPath()
      let drawing=false,point:V|undefined
      for(let i=0;i<path.length;i++){
        const p=path[i]
        const [x,y,z]=view(p[0],p[1],p[2],tmp)
        if(z<0 && (!raised||x*x+y*y<1)){drawing=false;continue}
        if(drawing)ctx.lineTo(x*R,y*R)
        else ctx.moveTo(x*R,y*R)
        drawing=true
        if(highlight===i)point=[x*R,y*R,z]
      }
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
      if(point){
        ctx.shadowBlur=8;ctx.shadowColor='#ff6821';circle(point[0],point[1],1.85,'#ffe1bd')
        ctx.shadowBlur=0
      }
    }
    grid.forEach((path,i)=>curve(path,false,i===5?'#43484b':'rgba(166,184,203,.27)',.65))
    const pitch=R*.015
    for(let i=0;i<pixels.length;i+=4) {
      const p=view(pixels[i],pixels[i+1],pixels[i+2],tmp)
      if(p[2]<=0)continue
      const size=Math.max(1.05,pitch*(.43+.22*p[2]))
      const brightness=(.42+.54*Math.sqrt(p[2])-.19*p[1]-.13*p[0])*pixels[i+3]
      ctx.fillStyle=tones[Math.min(31,Math.round(31*brightness))]
      ctx.fillRect(R*p[0]-size/2,R*p[1]-size/2,size,size)
    }
    for(let i=0;i<paths.length;i++){
      curve(paths[i],true,'rgba(255,105,31,.90)',1.15,Math.floor((time/(31+4*i)+35*i)%101))
    }
    const positions=hubs.map(hub=>({hub,p:view(...hub.point)})).filter(({p})=>p[2]>.005)
    const boxes:number[][]=[]
    for(const {hub,p} of positions){
      const x=p[0]*R,y=p[1]*R
      hits.push({x:x+ox,y:y+oy,name:hub.name})
      const isActive=active===hub.name
      const phase=(time/1700+Math.abs(x/133))%1
      circle(x,y,8+phase*8,undefined,'rgba(255,113,49,'+(.7-.7*phase)+')')
      ctx.shadowColor='#ff6419';ctx.shadowBlur=13;circle(x,y,isActive?8:5.4,'#ff6214','#ffac70')
      ctx.shadowBlur=0;circle(x,y,2.15,'#fff3d9')
      if((p[2]<.08||w<400&&boxes.length>=2)&&!isActive)continue
      ctx.font='500 12px "IBM Plex Mono", monospace'
      const length=ctx.measureText(hub.name).width+16
      const left=x+length+25>ox || x<-.62*R && x-length-25>-ox
      const tx=left?x-length-14:x+13,ty=y-33
      if(!isActive&&(boxes.some(([a,b,l])=>a<tx+length+4 && tx<a+l+4 && Math.abs(ty-b)<25) || ty<-oy+21 || tx+length>ox-1||tx<-ox+1))continue
      boxes.push([tx,ty,length])
      ctx.beginPath();ctx.moveTo(x,y-4);ctx.lineTo(left?tx+length:tx,y-16)
      ctx.strokeStyle='#b6b8b9';ctx.stroke()
      ctx.beginPath();ctx.roundRect(tx,ty,length,23,3);ctx.fillStyle=isActive?'#ff782d':'rgba(6,7,9,.92)';ctx.fill()
      ctx.strokeStyle=isActive?'#ff9a5b':'#444649';ctx.stroke()
      ctx.fillStyle=isActive?'black':'#f4f5f8';ctx.fillText(hub.name,tx+8,ty+15.5)
      hits.push({x:ox+tx+length/2,y:oy+ty+12,name:hub.name,width:length} as Hit)
    }
    ctx.restore()
    return hits
  }
}
