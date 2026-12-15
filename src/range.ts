import {Route} from './route'
const smooth=(x:number)=>x<=0?0:x>=1?1:x*x*(3-2*x)
type Form = '林间雪场'|'山地峡谷'|'U 形谷'|'雪峰山脊'|'开阔雪原'
export const landforms:Form[]=['林间雪场','山地峡谷','U 形谷','雪峰山脊','开阔雪原']
const step=116
export function setting(route:Route,s:number){
  const n=Math.floor((s+26)/step)
  if(n<=0)return 0
  if(n<=3)return n
  // Each set visits all five landscapes, with a shuffled starting landscape and order.
  const group=Math.floor((n-4)/5)
  return (Math.floor(route.roll(group*451)*5)+(n-4)*(route.roll(group*809)>.5?2:3))%5
}

// Continuous ridges in world space. A lateral section is shared by all the mesh
// vertices on a row, so seams between adjacent terrain tiles stay watertight.
export function profile(route:Route,s:number,side:number){
  const n=Math.floor((s+26)/step)
  const mix=smooth(((s+26)-n*step)/46)
  const a=setting(route,s-step),b=setting(route,s)
  const weight=(k:number)=>(a===k?1-mix:0)+(b===k?mix:0)
  const canyon=weight(1),bowl=weight(2),peaks=weight(3),meadow=weight(4)
  const phase=route.roll(side*915)*25
  const t=s+side*138+phase
  const ridge=1+.16*Math.sin(t*.097)+.11*Math.sin(t*.317)+.055*Math.sin(t*.732)
  const tooth=1-Math.abs(Math.sin(.039*t+side*.95))
  const cut=side===-1?0:4
  return (distance:number)=>{
    if(distance<=-.35)return 0
    const u=Math.max(0,distance)
    const base=Math.max(0,u-.11)*(.208+.08*Math.sin(s*.1+side*u*.067))
    const foot=base*(1-meadow*.63)+.035*Math.max(0,distance+.35)
    if(!canyon&&!bowl&&!peaks)return foot
    const z=t+u*.33+3.3*Math.sin(t*.067+u*.262)+.65*Math.cos(t*.457-u*.2)
    const wall=Math.max(0,u-3-cut+1.4*Math.sin(z*.12))
    const ravine=11*smooth(wall/14)+6*smooth(wall/27)
    const valley=Math.min(25,.016*u*u)+5*smooth((u-29)/16)
    const peak=(12+24*tooth)*smooth((u-4)/42)+Math.min(14,u*.25)
    const erosion=Math.abs(Math.sin(z*.582+u*.6))+Math.abs(Math.sin(z*1.731-u*.42))*.47+
      Math.sin(z*3.3+u*3.5)*.22+Math.sin(z*.125+u*1.72)*.32
    const cliffs=canyon*ravine+bowl*valley+peaks*peak
    return foot+cliffs*ridge+Math.min(2.05,cliffs*.178)*(erosion-.88)
  }
}
