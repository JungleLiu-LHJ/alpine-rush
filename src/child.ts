import * as T from 'three'
import {Parts, V, paint, ski} from './models'
import {gloss} from './materials'

const cream=0xfff5df, ink=0x201932, blush=0xff6881
const suits=[
  {animal:'rabbit',coat:0xff3976,pants:0x8848e4,trim:0xffb1cd,fur:cream,ear:cream},
  {animal:'panda',coat:0x00c5ab,pants:0x1658af,trim:0xcaff38,fur:0xffffff,ear:ink},
  {animal:'bear',coat:0xffaa0b,pants:0xec4235,trim:0xffed79,fur:0xc66a28,ear:0xb65621},
]
type Suit=typeof suits[number]
const cache=new Map<string,T.BufferGeometry>()
const fleece=new T.MeshStandardMaterial({vertexColors:true,roughness:1})

// Short tufts share the rounded surface normals. Their lighter tips soften
// the silhouette without transparent layers or a separate draw per tuft.
function plush(a:Parts,color:number,x:number,y:number,z:number,w:number,h:number,d:number,pile=.014,tilt=0){
  const detail=Math.max(2,Math.round((w+h+d)*14))
  const base=new T.IcosahedronGeometry(1,detail).scale(w,h,d)
  const {position,normal}=base.attributes
  const tips=new T.BufferGeometry()
  const vertices=position.clone(),normals=normal.clone()
  const point=V(),edge=V(),out=V()
  for(let i=0;i<position.count;i+=3){
    // Turn a copy of each triangle into a tapered tuft rooted on one edge.
    const k=i+(i/3)%3
    out.fromBufferAttribute(normal,k)
    point.fromBufferAttribute(position,k)
    point.lerp(edge.fromBufferAttribute(position,i+(k+1)%3),.34)
    point.addScaledVector(out,pile*(.72+.31*Math.sin(i*18.71)))
    point.y-=pile*.27
    vertices.setXYZ(k,point.x,point.y,point.z)
  }
  tips.setAttribute('position',vertices)
  tips.setAttribute('normal',normals)
  a.add(base,color,x,y,z,0,0,tilt)
  a.add(tips,color,x,y,z,0,0,tilt)
  const tint=tips.attributes.color
  for(let i=0;i<tint.count;i++){
    const scale=i%3===Math.floor(i/3)%3?1.35:.86
    tint.setXYZ(i,tint.getX(i)*scale,tint.getY(i)*scale,tint.getZ(i)*scale)
  }
}

function ears(a:Parts,suit:Suit,y:number,z:number,size:number){
  const bunny=suit.animal==='rabbit'
  for(const side of [-1,1]){
    const x=side*(bunny?.53:.79)*size
    const h=y+(bunny?1.23:.81)*size
    const tilt=-side*(bunny?.23:.48)
    plush(a,suit.ear,x,h,z,size*.35,size*(bunny?.74:.4),size*.26,.009,tilt)
    if(suit.animal!=='panda'){
      a.oval(bunny?blush:0xffb46b,x,h,z+size*.236,size*.21,size*(bunny?.56:.23),size*.14,0,0,tilt)
    }
  }
}

// The chase camera sees the back of the suit most of the time.
function backpack(a:Parts,suit:Suit){
  const y=.145
  a.oval(suit.pants,0,y,.134,.162,.157,.082)
  ears(a,suit,y,.17,.127)
  a.oval(suit.fur,0,y,.18,.146,.129,.072)
  for(const side of [-1,1]){
    if(suit.animal==='panda')a.oval(ink,side*.063,y+.011,.24,.041,.052,.011,0,0,side*.47)
    a.oval(ink,side*.058,y+.022,.25,.021,.024,.01)
    a.oval(cream,side*.058-.005,y+.03,.259,.008,.008,.004)
    a.oval(blush,side*.087,y-.023,.239,.028,.016,.008)
  }
  a.oval(cream,0,y-.03,.247,.052,.039,.014)
  a.oval(ink,0,y-.018,.261,.016,.011,.007)
  for(const side of [-1,1]){
    a.rod(ink,V(0,y-.025,.262),V(side*.01,y-.038,.261),.0035)
    a.rod(ink,V(side*.01,y-.038,.261),V(side*.023,y-.032,.26),.0035)
  }
}

function helmet(a:Parts,suit:Suit){
  a.oval(0xffc69d,0,-.032,-.025,.142,.136,.145)
  a.oval(suit.fur,0,.022,0,.177,.163,.18)
  ears(a,suit,.022,.01,.158)
  a.cloth(suit.pants,[[-.023,.169,.172],[-.021,.186,.189],[.042,.19,.193],[.045,.17,.173]])
  a.cloth(suit.trim,[[.015,.192,.195],[.029,.193,.196]])
  for(const side of [-1,1]){
    a.oval(suit.ear,.143*side,-.054,0,.044,.079,.084)
    a.oval(blush,.084*side,-.079,-.133,.025,.014,.013)
  }
  a.oval(cream,0,.001,-.135,.171,.089,.089)
  a.oval(ink,0,.001,-.15,.161,.08,.084)
  a.oval(0x2643a0,0,.001,-.159,.154,.071,.083)
  a.oval(0x52e4ff,0,.03,-.169,.142,.035,.073)
  a.oval(cream,-.067,.041,-.23,.038,.01,.006,0,-.27,.13)
}

// Local -Z faces downhill. Keep the uphill heel edge planted as the
// torso bobs and the arms seesaw to balance across the slope.
export class ChildBoarder {
  root=new T.Group()
  private body:T.Mesh
  private head:T.Mesh
  private arms:T.Mesh[]=[]
  constructor(kit:number){
    const suit=suits[kit%suits.length]
    const {coat,trim,pants}=suit
    function part(name:string,draw:(a:Parts)=>void,material:T.Material=fleece){
      const key=suit.animal+name
      let geometry=cache.get(key)
      if(!geometry){
        const a=new Parts(false)
        draw(a)
        geometry=a.build()
        cache.set(key,geometry)
      }
      const mesh=new T.Mesh(geometry,material)
      mesh.name=name
      mesh.castShadow=true
      return mesh
    }
    const board=part('board',a=>{
      ski(a,true,coat)
      for(const g of a.parts)g.scale(.73,.72,.64).rotateY(-Math.PI/2).rotateX(.18).translate(0,.021,0)
      for(const side of [-1,1]){
        const x=side*.178
        a.box(ink,x,.092,0,.12,.09,.189,0,.18,-side*.13)
        a.box(trim,x,.078,.086,.125,.032,.043,0,.18,-side*.13)
      }
    },paint)
    const legs=part('legs',a=>{
      for(const side of [-1,1]){
        plush(a,pants,side*.156,.292,-.013,.109,.141,.127,.012,-side*.35)
        plush(a,cream,side*.178,.157,-.01,.092,.046,.094,.012)
      }
    })
    this.body=part('body',a=>{
      plush(a,coat,0,.095,.004,.235,.198,.177,.021)
      plush(a,trim,0,.266,0,.215,.083,.17)
      // A scalloped sherpa collar and a little pompom below the backpack.
      for(let i=0;i<10;i++){
        const angle=i*Math.PI/5
        plush(a,cream,.17*Math.cos(angle),.303,.13*Math.sin(angle),.069,.058,.066)
      }
      plush(a,suit.fur,0,-.053,.147,.068,.065,.072,.017)
      backpack(a,suit)
    })
    this.head=part('head',a=>helmet(a,suit),gloss)
    this.body.add(this.head)
    this.head.position.set(0,.481,-.022)
    this.head.scale.setScalar(1.13)
    this.root.add(board,legs,this.body)
    for(const side of [-1,1]){
      const arm=part('arm',a=>{
        plush(a,coat,.064,0,0,.116,.094,.095,.018)
        plush(a,cream,.148,0,-.012,.045,.078,.079,.012)
        plush(a,pants,.21,.007,-.032,.072,.068,.066,.008)
        a.oval(pants,.202,.048,-.073,.036,.042,.037)
        a.oval(trim,.206,.007,.04,.018,.024,.007)
        for(const i of [-1,0,1])a.oval(cream,.244-.008*i*i,.007+.023*i,.035,.009,.009,.006)
      })
      arm.position.set(side*.161,.221,0)
      arm.scale.x=side
      this.arms.push(arm)
      this.body.add(arm)
    }
  }
  pose(phase:number,crouch:number){
    const sway=Math.sin(phase)
    this.body.position.set(.017*sway,.372-.06*crouch,.061)
    this.body.rotation.set(-.16-.09*crouch,.06*sway,.077*sway)
    this.head.rotation.set(.078,.39*Math.sin(phase*.78),-.12*sway)
    for(const arm of this.arms)arm.rotation.z=.23*sway-arm.scale.x*(.25+.105*Math.cos(phase*2))
  }
}
