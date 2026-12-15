// A random-access course. A section can be rebuilt from distance and the run seed
// without remembering any of the sections already traversed.
export const ZONE=132
export const GRADE=.165
export const names=['绿道','蓝道','黑道']
export const colors=['#12a569','#0975df','#121a2b']
export const shapes=['●','■','◆']
const ease=(t:number)=> t<0?0:t>1?1:t*t*(3-2*t)
const extra=[-.041,.039,.166]
export class Route {
  constructor(readonly seed:number){}
  roll(i:number){
    let n=(i^(this.seed|0))>>>0
    n=Math.imul(n^(n>>>16),0x7feb352d)
    n=Math.imul(n^(n>>>15),0x846ca68b)
    return ((n^(n>>>16))>>>0)/4294967296
  }
  // One of each difficulty per set. The initial route teaches them in order.
  private rank(i:number){
    if(i<3)return Math.max(0,i)
    const set=Math.floor(i/3)
    return (Math.floor(this.roll(set*81)*3)+i*(this.roll(set*73)>.5?1:2))%3
  }
  difficulty(s:number){return this.rank(Math.floor(s/ZONE))}
  // Integrate a smooth grade change analytically so adjacent chunks meet at the
  // same altitude and slope. Every three sections have the same total drop.
  private drop(s:number,derivative:boolean){
    if(s<ZONE)return 0
    const i=Math.floor(s/ZONE),t=(s-i*ZONE)/ZONE
    const amount=extra[this.rank(i)]
    if(derivative)return amount*(1-Math.cos(2*Math.PI*t))
    const set=Math.floor(i/3)
    let previous=set*(extra[0]+extra[1]+extra[2])-extra[0]
    for(let j=set*3;j<i;j++)previous+=extra[this.rank(j)]
    return ZONE*(previous+amount*(t-Math.sin(2*Math.PI*t)/(2*Math.PI)))
  }
  level=(s:number)=>-GRADE*s+1.56*Math.sin(s*.034)-.7*Math.sin(s*.067)+2*(Math.cos(s*.018)-1)-this.drop(s,false)
  slope=(s:number)=>-GRADE+.05304*Math.cos(s*.034)-.0469*Math.cos(s*.067)-.036*Math.sin(s*.018)-this.drop(s,true)
  hasFork(i:number){
    if(i<1)return false
    if(i===1)return true
    if(i===2)return false
    const block=Math.floor((i-2)/3)
    return i-2-block*3===Math.floor(this.roll(block*13+31)*3)
  }
  // A forested island separates two playable lines. Each lane has its own surface.
  island(s:number){
    const i=Math.floor(s/ZONE)
    if(!this.hasFork(i))return 0
    const d=s-i*ZONE
    return 2.7*ease((d-28)/16)*ease((107-d)/16)
  }
  private size(i:number){
    if(i<=0)return 10.6
    if(this.hasFork(i))return 12.1
    return [10.2,8.35,6.05][this.rank(i)]+this.roll(i*17)*1.86
  }
  width(s:number){
    if(s<60)return 10.6
    const i=Math.floor((s+17)/ZONE)
    const t=ease((s-i*ZONE+17)/34)
    const base=this.size(i-1)*(1-t)+this.size(i)*t
    const pinch=ease((s-60)/32)*Math.sin(s*.036)**2
    return Math.max(5.6,base-pinch*(this.hasFork(i)?.4:2.16))
  }
  surface(x:number,s:number){
    if(s<50)return {ice:0,cord:0,rough:1}
    const j=Math.floor(s/44),d=s-j*44
    const fork=this.island(s)>0
    // A partially frozen run and a groomed run are guaranteed early on.
    const type=fork?(x<0?1:2):j===1?1:j===2?2:Math.floor(this.roll(j*47)*4)
    const blend=fork?ease(this.island(s)*2):ease((d-(j===1?6:0))/5)*ease((44-d)/5)
    const side=(this.roll(j*101)>.5?-1:1)
    const mask=fork?1:ease((side*x+4.8+1.8*Math.sin(s*.38+x*.21))/3.6)
    const ice=type===2?blend*mask:0
    const cord=type===1?blend:0
    return {ice,cord,rough:(1-ice)*(1-cord)*(type===3?1.26:1)}
  }
  // Guide traffic into a lane before reaching a fork, without teleporting across the island.
  lane(x:number,s:number,side:number){
    const edge=this.width(s)-.96
    const inside=this.island(s+8)
    const split=Math.max(inside,this.island(s))
    const bounded=Math.max(-edge,Math.min(edge,x))
    return split?bounded+(side*Math.max(Math.abs(bounded),split+.95)-bounded)*ease(split/1.5):bounded
  }
}
export const defaultRoute=new Route(0)
