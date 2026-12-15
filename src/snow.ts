import {defaultRoute} from './route'
// Localised soft drifts with a rough, tracked-out apron. The same height field
// is sampled by the mesh, ski contacts, airborne landings and fallen riders.
type Drift={x:number;s:number;w:number;l:number;h:number;chop:number}
const fields=new Map<number,Drift[]>()
function drifts(tile:number){
  let features=fields.get(tile)
  if(features)return features
  let seed=(tile*7919+1543)>>>0
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  features=[]
  if(tile===0)features.push(
    {x:-3.6,s:3.4,w:2.46,l:2.84,h:.52,chop:.63},
    {x:3.45,s:2.4,w:2.13,l:3.4,h:.38,chop:.93},
    {x:1.1,s:7.3,w:2.72,l:3.54,h:.102,chop:1},
    {x:-1.8,s:12.4,w:1.96,l:2.9,h:.47,chop:.62},
    {x:7,s:10,w:2.45,l:2.8,h:.56,chop:.75},
  )
  const count=tile===0?7:11+Math.floor(random()*6)
  for(let i=0;i<count;i++){
    const r=random()
    features.push({
      s:tile*44+(tile===0?17+random()*27:random()*44),
      x:(random()-.5)*21,w:1.61+random()*1.64,l:2.54+random()*2.1,
      h:r>.37?.23+random()*.365:.08,chop:r>.37?.37+random()*.52:1,
    })
  }
  fields.set(tile,features)
  if(fields.size>16)fields.delete(fields.keys().next().value!)
  return features
}
export function snowAt(x:number,s:number,route=defaultRoute) {
  let height=0, loose=0
  const tile=Math.floor(s/44)
  // Even the longest drift extends less than five metres beyond its centre.
  const local=s-tile*44
  const first=local<5?tile-1:tile,last=local>39?tile+1:tile
  for(let k=first;k<=last;k++){
    const fields=drifts(k)
    for(const patch of fields){
      const dz=s-patch.s
      if(Math.abs(dz)>=patch.l)continue
      const dx=x-patch.x+dz*.152
      if(Math.abs(dx)>=patch.w)continue
      const d=dx*dx/(patch.w*patch.w)+dz*dz/(patch.l*patch.l)
      if(d>=1)continue
      const mask=(1-d)*(1-d)
      loose=Math.max(loose,patch.chop*(1-d))
      height=Math.max(height,patch.h*mask*(1+.068*Math.sin(5.3*dx+dz*2.8)))
    }
  }
  if(loose>0){
    const churn=Math.sin(x*8.64+s*.87)*Math.sin(s*6.1-x*3.8)+.53*Math.cos(s*12.2+x*4.1)
    height+=loose*(.046*churn+.028)
  }
  const {ice,cord,rough}=route.surface(x,s)
  return {height:Math.max(0,height)*rough,loose:Math.min(1,loose*rough),ice,cord}
}
export function contactPatch(x:number,s:number,route=defaultRoute) {
  const f=snowAt(x,s,route)
  const nose=snowAt(x,s+.67,route).height,tail=snowAt(x,s-.67,route).height
  const left=snowAt(x-.39,s,route).height,right=snowAt(x+.39,s,route).height
  return {
    height:Math.max(f.height,(nose+tail)*.5,(left+right)*.5),
    loose:f.loose,ice:f.ice,cord:f.cord,pitch:Math.atan((nose-tail)/1.34),roll:Math.atan((right-left)/.78),
  }
}
