import {defaultRoute} from './route'
import {snowAt} from './snow'
import {center} from './game'
import * as T from 'three'
import { clamp, level, slope, type Impact } from './game'
import { Skier, V, attach } from './models'

// Position-based ragdoll. Points are in an inertial frame fixed to the contact point,
// independent of camera travel. The snow plane moves under each limb as it slides.
type Pin = { p:T.Vector3; last:T.Vector3; weight:number; radius:number }
type Link = { a:Pin; b:Pin; low:number; high:number }
type Limb = {hip:Pin;knee:Pin;ankle:Pin;shoulder:Pin;elbow:Pin;hand:Pin;pole?:Pin}
type Blade = {nose:Pin;tail:Pin}
const step=1/120
const vec=V(), dir=V(), right=V(), front=V(), up=V(), basis=new T.Matrix4()

function orient(target:T.Object3D,x:T.Vector3,y:T.Vector3) {
  up.copy(y).normalize()
  front.crossVectors(x,up).normalize()
  right.crossVectors(up,front).normalize()
  target.quaternion.setFromRotationMatrix(basis.makeBasis(right,up,front))
}

export class Tumble {
  private pins:Pin[]=[]
  private links:Link[]=[]
  private limbs:Limb[]=[]
  private boards:Blade[]=[]
  private helmet:Pin
  private chest:Pin
  private age=0
  private struck=false
  private rebound=false
  readonly pelvis:Pin
  readonly centre=V()
  private readonly origin=V()
  constructor(private rig:Skier,readonly hit:Impact,altitude=0,readonly route=defaultRoute){
    const {side,kind,force,forward,vx}=hit
    altitude=Math.max(altitude,snowAt(hit.x-center(hit.s),hit.s,route).height)
    const m=hit.technique
    const sweep=kind==='sweep', stomp=kind==='stomp'
    // Sample the exact animated pose, including the skier's edge angle, on the contact frame.
    const pin=(local:T.Vector3,weight:number,radius:number,factor=0)=>{
      const p=local.clone().applyQuaternion(rig.root.quaternion)
      p.y+=altitude
      const kick=sweep?-factor:factor
      const y=stomp?(-1.35-1.62*factor):sweep?.52-factor*1.42:.58+.75*factor
      const impulse=V(
        vx+side*force*(kick*1.75+p.x*.68),
        route.slope(hit.s)*forward + y*force+(hit.launch??0)-(hit.slam??0)*(1+factor),
        -forward-(kick*(stomp?1.58:3.74)+p.x*side*2.3)*force,
      )
      if(m){
        // Transfer angular momentum from the move in progress. Ski tips split
        // apart during a wedge, while the binding constraints lock a snowboard.
        const angular=Math.abs(m.spin)>.01 && Math.abs(m.spin)<6.27 ? 5.6*Math.sign(m.spin) : 0
        impulse.x+=angular*p.z+1.82*m.lean*factor
        impulse.z-=angular*p.x
        if(factor<0)impulse.x+=Math.sign(p.x)*m.wedge*force*1.65*-factor
        if(m.trail==='pivot')impulse.z+=p.x*side*2.4
        if(m.trail==='edge')impulse.y-=Math.abs(m.lean)*Math.max(0,factor)*1.5
      }
      const point={p,last:p.clone().addScaledVector(impulse,-step),weight,radius}
      this.pins.push(point)
      return point
    }
    const link=(a:Pin,b:Pin,low=a.p.distanceTo(b.p),high=low)=>this.links.push({a,b,low,high})
    this.pelvis=pin(rig.chest.position,.26,.189)
    this.chest=pin(V(0,.48,0).applyQuaternion(rig.chest.quaternion).add(rig.chest.position),.17,.174,.66)
    this.helmet=pin(rig.head.position,.65,.175,1)
    this.origin.lerpVectors(this.chest.p,this.pelvis.p,.5)
    const core=[this.pelvis,this.chest]
    for(let i=0;i<2;i++){
      const hip=pin(rig.thighs[i].position,.39,.129)
      const knee=pin(rig.shins[i].position,.87,.106,-.5)
      const ankle=pin(rig.feet[i].position.clone().add(V(0,.13,0)),.65,.145,-1)
      const shoulder=pin(rig.arms[i].position,.38,.112,.67)
      const elbow=pin(rig.forearms[i].position,1.38,.086,.38)
      const hand=pin(rig.hands[i].position,1.95,.068,.06)
      core.push(hip,shoulder)
      link(hip,knee);link(knee,ankle)
      link(hip,ankle,.343,.87)
      link(knee,this.chest,.57,1.14)
      link(ankle,this.chest,.73,1.48)
      link(shoulder,elbow);link(elbow,hand)
      link(shoulder,hand,.19,.677)
      link(elbow,this.pelvis,.281,.86)
      link(hand,this.chest,.26,.89)
      link(elbow,this.helmet,.253,.83)
      link(hand,this.helmet,.24,1.1)
      link(this.helmet,shoulder)
      const limb:Limb={hip,knee,ankle,shoulder,elbow,hand}
      if(!rig.board){
        const pole=rig.poles[i]
        limb.pole=pin(V(0,pole.scale.y,0).applyQuaternion(pole.quaternion).add(pole.position),4,.026,-.3)
        link(limb.pole,hand)
      }
      this.limbs.push(limb)
    }
    // Rigid torso and neck, paired long bones, collision limits between the legs.
    for(let i=0;i<core.length;i++)for(let j=0;j<i;j++)link(core[i],core[j])
    link(this.helmet,this.chest);link(this.helmet,this.pelvis,.713,.808)
    link(this.limbs[0].knee,this.limbs[1].knee,.165,.84)
    link(this.limbs[0].ankle,this.limbs[1].ankle,.16,1.38)
    if(rig.board)link(this.limbs[0].ankle,this.limbs[1].ankle)
    rig.blades.forEach((ski,i)=>{
      const half=rig.board?.79:.911
      const end=(z:number)=>pin(V(0,.034,z).applyQuaternion(ski.quaternion).add(ski.position),1.62,.028,-1)
      const nose=end(-half),tail=end(half)
      link(nose,tail)
      for(const leg of rig.board?this.limbs:[this.limbs[i]]){
        link(leg.ankle,nose);link(leg.ankle,tail)
        link(leg.knee,nose);link(leg.knee,tail)
      }
      this.boards.push({nose,tail})
    })
    rig.root.rotation.set(0,0,0)
    rig.rig.rotation.set(0,0,0)
    rig.rig.position.set(0,0,0)
  }
  floor(p:T.Vector3){
    const s=this.hit.s-p.z
    return this.route.level(s)-this.route.level(this.hit.s)+snowAt(this.hit.x+p.x-center(s),s,this.route).height
  }
  private simulate(){
    for(const {p,last} of this.pins){
      vec.subVectors(p,last).multiplyScalar(.997)
      last.copy(p)
      p.add(vec)
      p.y-=9.81*step*step
    }
    for(let pass=0;pass<9;pass++){
      for(const {a,b,low,high} of this.links){
        vec.subVectors(b.p,a.p)
        const d=vec.length()
        if(!d||d>=low && d<=high)continue
        vec.multiplyScalar((d-clamp(d,low,high))/(d*(a.weight+b.weight)))
        a.p.addScaledVector(vec,a.weight)
        b.p.addScaledVector(vec,-b.weight)
      }
      for(const pin of this.pins){
        const {p,last,radius}=pin
        const floor=this.floor(p)+radius
        if(p.y>=floor)continue
        // Remove inward normal velocity, damp the tangential slide, allow a small rebound.
        const drop=floor-p.y
        p.y=floor
        const grade=this.route.slope(this.hit.s-p.z)
        const impact=Math.max(0,last.y-p.y-grade*(p.z-last.z)+drop)
        const drag=Math.min(.13,drop*1.36+.0021)
        last.x+=(p.x-last.x)*drag
        last.z+=(p.z-last.z)*drag
        last.y=p.y+grade*(p.z-last.z)-impact*.118
      }
    }
    // A heavy landing first compresses the torso. As it meets the snow,
    // redirect some of that downward momentum outwards into a rolling rebound.
    if(!this.rebound && this.hit.slam && this.chest.p.y-this.floor(this.chest.p)<.29){
      this.rebound=true
      for(const pin of this.pins){
        const side=Math.sign(pin.p.x-this.pelvis.p.x)
        const strength=this.hit.slam
        pin.last.y-=step*strength*(1.59+.65*side*this.hit.side)
        pin.last.x-=step*strength*this.hit.side*.86
        pin.last.z+=step*strength*.64
      }
    }
    // Measure the torso in the fixed impact frame, before the landing slide.
    const flight=this.hit.flight
    if(flight && !flight.landed){
      this.centre.lerpVectors(this.chest.p,this.pelvis.p,.5)
      flight.distance=Math.hypot(this.centre.x-this.origin.x,this.centre.z-this.origin.z)
      flight.landed=this.centre.y-this.floor(this.centre)<.31
    }
    this.age+=step
  }
  advance(time:number){
    while(this.age+step<=time)this.simulate()
    const rig=this.rig
    const [l,r]=this.limbs
    const x=vec.subVectors(r.shoulder.p,l.shoulder.p)
    const y=dir.subVectors(this.chest.p,this.pelvis.p)
    rig.chest.position.copy(this.pelvis.p)
    orient(rig.chest,x,y)
    rig.head.position.copy(this.helmet.p)
    orient(rig.head,x,dir.subVectors(this.helmet.p,this.chest.p))
    this.limbs.forEach(({hip,knee,ankle,shoulder,elbow,hand,pole},i)=>{
      attach(rig.thighs[i],hip.p,knee.p)
      attach(rig.shins[i],knee.p,ankle.p)
      attach(rig.arms[i],shoulder.p,elbow.p)
      attach(rig.forearms[i],elbow.p,hand.p)
      rig.hands[i].position.copy(hand.p)
      if(pole)attach(rig.poles[i],hand.p,pole.p)
      const {nose,tail}=this.boards[rig.board?0:i]
      const ski=rig.blades[rig.board?0:i]
      const z=vec.subVectors(tail.p,nose.p).normalize()
      const side=dir.subVectors(knee.p,ankle.p).cross(z).normalize()
      up.crossVectors(z,side)
      ski.quaternion.setFromRotationMatrix(basis.makeBasis(side,up,z))
      ski.position.lerpVectors(nose.p,tail.p,.5).addScaledVector(up,-.031)
      rig.feet[i].position.copy(ankle.p).addScaledVector(up,-.13)
      rig.feet[i].quaternion.copy(ski.quaternion)
      if(rig.board)rig.feet[i].rotateY(1.25)
    })
    this.centre.lerpVectors(this.chest.p,this.pelvis.p,.5)
    const contact=!this.struck && this.centre.y-this.floor(this.centre)<.31
    if(contact)this.struck=true
    return contact
  }
}
