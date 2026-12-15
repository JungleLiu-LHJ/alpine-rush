import {styleMotion,type Technique} from './disciplines'
import {contactPatch} from './snow'
import * as T from 'three'
import { Run, GRADE, clamp, bearing, center, slope, damp, SLIDE, type Impact, type Rider } from './game'
import { Course, panorama } from './course'
import { Skier } from './models'
import { ChildBoarder } from './child'
import { RescueSled } from './snowmobile'
import { canvasTexture, softSpot } from './textures'
import { Powder, Trail } from './effects'
import { Tumble } from './tumble'
import { RushLines } from './rush'

const shadowTex=softSpot()
const contact = new T.MeshBasicMaterial({map:shadowTex, color:0x183354,opacity:.49,transparent:true,depthWrite:false})
const shadowQuad=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
const blob=()=>new T.Mesh(shadowQuad,contact)
const warningTex=canvasTexture(96,96,c=>{
  c.fillStyle='#ff4b19';c.strokeStyle='white';c.lineWidth=5
  c.beginPath();c.moveTo(48,5);c.lineTo(91,48);c.lineTo(48,91);c.lineTo(5,48);c.closePath();c.fill();c.stroke()
  c.fillStyle='white';c.font='bold 55px sans-serif';c.textAlign='center';c.fillText('!',48,67)
})
const warningMaterial=new T.SpriteMaterial({map:warningTex,depthTest:false,depthWrite:false})
function tumbleView(body:Tumble, group:T.Group, shadow:T.Mesh, age:number, s:number, dust:Powder){
  const {slope,level}=body.route
  const hit=body.hit
  group.position.set(hit.x,level(hit.s),s-hit.s)
  const landed=body.advance(age)
  const c=body.centre
  shadow.position.set(c.x,body.floor(c)+.016,c.z)
  shadow.rotation.set(slope(hit.s-c.z),0,0)
  shadow.scale.set(2.26,1,2.61)
  if(landed){
    for(const side of [-1,1])dust.spray(hit.x+c.x,hit.s-c.z,0,side,2.6*hit.force,68)
  }
  return landed
}
class Guest {
  private fall?:Tumble
  movement?:Technique
  group=new T.Group()
  private person?:Skier
  private child?:ChildBoarder
  private far?:T.Mesh
  private active?:T.Object3D
  shadow=blob()
  icon=new T.Sprite(warningMaterial)
  constructor(){
    this.icon.renderOrder=5
    this.group.add(this.shadow,this.icon)
    this.shadow.scale.set(1.15,1,2.9)
  }
  update(run:Run,r:Rider,clock:number,dust:Powder){
    const {slope,level}=run.route
    if(this.fall)return tumbleView(this.fall,this.group,this.shadow,r.fall,run.p.s,dust)
    const hit=r.impact
    const s=hit?.s??r.s,d=s-run.p.s
    const surface=contactPatch(hit?hit.x-center(s):r.x,s,run.route)
    this.group.position.set(center(s)+r.x,level(s)+surface.height,-d)
    // Detach the unused model so Three doesn't update its world matrices.
    const child=r.child?(this.child??=new ChildBoarder(r.color)):undefined
    const person=!child && (hit||d<35)?(this.person??=new Skier(r.board,r.color,false,r.style)):undefined
    const model=child?.root??person?.root??(this.far??=Skier.distant(r.board,r.color,r.style))
    if(model!==this.active){
      this.active?.removeFromParent()
      this.group.add(model)
      this.active=model
    }
    const stop=r.behavior==='brake' && r.alert>.42
    const cut=r.behavior==='cut' && r.alert>.35
    const m=this.movement=hit?.technique??styleMotion(r)
    const yaw=m.yaw-bearing(s)+(child?Math.PI/2:stop?1.18:0)
    const pitch=slope(s)+surface.pitch
    model.position.y=m.lift
    model.rotation.set(pitch+m.pitch,yaw,surface.roll-(person||child?0:m.lean*.24+m.carve*.94),'ZXY')
    if(child){
      child.pose(r.phase,m.crouch)
      this.shadow.scale.set(1.55,1,.72)
    }
    if(person){
      person.pose({
        turn:cut?clamp(r.vx*.21,-1,1):m.lean,time:clock+r.id,slide:cut?.83:0,air:clamp(m.lift,0,1),technique:m,
        fall:0,spin:r.spin,crouch:stop?1:m.crouch+surface.loose*.34
      })
      if(hit){
        // Use the contact pose even if the rider fell between two rendered frames.
        this.icon.visible=false
        if(d>3)dust.impact(hit)
        this.fall=new Tumble(person,hit,m.lift+surface.height,run.route)
        model.position.set(0,0,0)
        return tumbleView(this.fall,this.group,this.shadow,r.fall,run.p.s,dust)
      }
    }
    this.shadow.rotation.set(pitch,yaw,surface.roll,'ZXY')
    this.shadow.position.y=.018
    if(r.style==='贴地刻滑'){
      const reach=Math.abs(m.carve)
      this.shadow.scale.set(1.15+1.48*reach,1,2.9-.81*reach)
      this.shadow.position.x=.66*m.carve*Math.cos(yaw)
      this.shadow.position.z=-.66*m.carve*Math.sin(yaw)
      this.shadow.position.y+=this.shadow.position.x*surface.roll-this.shadow.position.z*pitch
    }
    this.icon.visible=!run.boost && r.alert>0 && !r.fall && d>-.5
    if(this.icon.visible){
      this.icon.position.y=(cut?1.52:2.28-Math.abs(m.carve))+.085*Math.sin(clock*12)
      this.icon.scale.setScalar(.42+Math.max(0,d)*.033)
    }
  }
}

export class View {
  renderer:T.WebGLRenderer
  private scene=new T.Scene()
  private camera=new T.PerspectiveCamera(52,1,.075,330)
  private rush=new RushLines(this.camera)
  private rushZoom=0
  private key=new T.DirectionalLight(0xfff5e5,2.48)
  private hero=new Skier(false,7,true)
  private guests=new Map<number,Guest>()
  private rescue?:RescueSled
  private shadow=blob()
  private course:Course
  private sky:ReturnType<typeof panorama>
  private trail=new Trail()
  powder=new Powder()
  private clock=0
  private camX=0
  private camAir=0
  private warm=0
  private startTurn=1
  private pixelRatio=1
  private phone=false
  private slow=0
  private previousPhase=''
  private cameraPitch=0
  private recoil=0
  private side=1
  private playerGroup=new T.Group()
  private fall?:Tumble
  groundSound=()=>{}
  strike(hit:Impact){
    this.recoil=hit.force*(hit.boosted?.52:1)
    this.side=hit.side
    this.powder.impact(hit,true)
  }
  rebound(run:Run){
    const {x,s,h,speed}=run.p
    this.recoil=.6
    this.side=Math.sign(x)
    this.powder.spray(center(s)+x,s,h,-this.side,4.5,95,speed)
  }
  constructor(canvas:HTMLCanvasElement,alps:T.Texture,fir:T.Texture){
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.scene.fog=new T.FogExp2(0xc5dfff,.0087)
    this.course=new Course(fir,alps)
    this.sky=panorama(alps)
    this.key.castShadow=true
    const sm=this.key.shadow
    sm.mapSize.setScalar(matchMedia('(pointer:coarse)').matches?1024:2048)
    Object.assign(sm.camera,{left:-19,right:19,bottom:-19,top:19,near:1,far:82})
    sm.bias=-.00027
    sm.normalBias=.019
    sm.radius=1.65
    this.shadow.scale.set(1.36,1,3.2)
    this.playerGroup.add(this.hero.root,this.shadow)
    this.scene.add(this.camera,this.playerGroup,this.course.root,this.sky,this.trail.mesh,this.powder.mesh,
      new T.HemisphereLight(0xc8dcff,0xc5ddff,1.72), this.key,this.key.target)
    const rim=new T.DirectionalLight(0xfffcf7,.39)
    rim.position.set(-2,2,7)
    this.scene.add(rim)
    this.reset()
    this.resize()
  }
  reset(){
    if(this.rescue)this.rescue.root.visible=false
    this.camX=this.camAir=this.warm=0
    this.cameraPitch=slope(0)
    this.fall=undefined
    this.recoil=this.rushZoom=0
    this.playerGroup.position.set(0,0,0)
    this.shadow.scale.set(1.36,1,3.2)
    this.startTurn=1
    this.trail.reset()
    this.powder.reset()
    for(const g of this.guests.values())this.scene.remove(g.group)
    this.guests.clear()
  }
  resize(){
    const w=innerWidth,h=innerHeight
    this.phone=w/h<.9
    this.camera.aspect=w/h
    this.pixelRatio=Math.min(devicePixelRatio,2,Math.sqrt(2720000/(w*h)))
    this.renderer.setPixelRatio(this.pixelRatio)
    this.renderer.setSize(w,h,false)
    this.powder.resize(h*this.pixelRatio)
  }
  render(run:Run,dt:number){
    const {slope,level}=run.route
    const ready=run.phase==='ready'
    const p=run.p
    const live=ready || run.phase==='running' || run.phase==='falling'
    if(live && dt>.027) this.slow+=dt
    else this.slow=Math.max(0,this.slow-dt*.29)
    if(this.slow>2 && this.pixelRatio>.81){
      this.pixelRatio=Math.max(.8,this.pixelRatio*.8)
      this.renderer.setPixelRatio(this.pixelRatio)
      this.powder.resize(innerHeight*this.pixelRatio)
      this.slow=0
    }
    if(!live)dt=0
    this.clock+=dt
    if(!ready){
      this.startTurn=damp(this.startTurn,0,4.2,dt)
      this.warm=damp(this.warm,1,2.05,dt)
    }
    const t=this.startTurn, clock=this.clock
    const posX=center(p.s)+p.x
    const y=level(p.s)
    const turn=p.edge+(1-t)*(1-Math.abs(p.edge))*.105*Math.sin(clock*2.1)+t*(.81+.027*Math.sin(clock*2.6))
    const slide=Math.min(1,(SLIDE-p.slide)*7,p.slide*7)
    const air=p.flight?clamp(Math.min(p.flight*5,(p.h-p.ground)*2),0,1):0
    if(p.fall) {
      if(!this.fall){
        if(run.rescueImpact)this.recoil=1.7
        this.fall=new Tumble(this.hero,run.rescueImpact??{
          kind:'crash',x:posX,s:p.s,vx:p.vx*.22,forward:p.speed*.37,
          force:clamp(p.speed/14,.65,1.55),side:Math.sign(p.edge)||-1,
        },p.h,run.route)
        this.hero.root.position.set(0,0,0)
      }
      if(tumbleView(this.fall,this.playerGroup,this.shadow,p.fall,p.s,this.powder))this.groundSound()
    }else{
      this.hero.root.position.set(posX,y+p.h,0)
      this.hero.root.rotation.set(slope(p.s)+(p.flight?p.vy*.041:p.pitch),-p.yaw-run.spin.angle-bearing(p.s)-t*.39,p.flight?0:p.roll,'ZXY')
      this.hero.pose({turn,time:clock,slide,air,fall:p.fall,spin:Math.sign(p.edge)||-1,trick:run.spin.pose,
        crouch:p.flex+.17+.09*Math.sin(clock*3.5)+p.landing*2.7+clamp((p.speed-15)*.036,0,.42)+t*.13})
      this.shadow.position.set(posX,y+p.ground+.02,0)
      this.shadow.rotation.set(slope(p.s)+p.pitch,this.hero.root.rotation.y,p.roll,'ZXY')
    }
    contact.opacity=.44
    this.trail.update(run)
    this.course.update(run,clock)
    const vehicle=run.snowmobile
    if(vehicle){
      if(!this.rescue){
        this.rescue=new RescueSled(shadowTex)
        const shadow=blob()
        shadow.scale.set(1.95,1,4.1)
        shadow.position.y=.026
        this.rescue.root.add(shadow)
        this.scene.add(this.rescue.root)
      }
      const {x,s,speed}=vehicle
      const surface=contactPatch(x,s,run.route)
      const model=this.rescue.root
      model.visible=true
      model.position.set(center(s)+x,level(s)+surface.height,p.s-s)
      model.rotation.set(Math.atan(slope(s))+surface.pitch,-bearing(s),surface.roll,'ZXY')
      this.rescue.update(clock)
      if(dt && speed>1 && s-p.s<48){
        for(const side of [-1,1])this.powder.spray(model.position.x,s+1.46,surface.height,side,3,dt*210,-speed)
      }
    }else if(this.rescue)this.rescue.root.visible=false
    for(const r of run.riders){
      let g=this.guests.get(r.id)
      if(!g) {
        g=new Guest()
        this.guests.set(r.id,g)
        this.scene.add(g.group)
      }
      if(g.update(run,r,clock,this.powder))this.groundSound()
      if(dt>0 && !r.fall && r.s-p.s<24 && r.s>p.s-3 && r.speed>1){
        const m=g.movement!
        const side=r.vx>.2?-1:1, x=center(r.s)+r.x,h=g.group.position.y-level(r.s)
        if(m.lift<.05){
          if(m.trail==='fan'){
            for(const leg of [-1,1])this.powder.spray(x+leg*.25,r.s,h,leg,r.child?.78:1.36,dt*(r.child?36:74),r.speed)
          }else{
            const strength=m.trail==='pivot'?2.5:m.trail==='edge'?1+1.42*Math.abs(m.lean):1.33
            this.powder.spray(x,r.s,h,side,strength+Math.abs(r.vx)*.13,dt*97,r.speed)
          }
        }
      }
    }
    if(this.guests.size>run.riders.length){
      const current=new Set(run.riders.map(r=>r.id))
      for(const [id,g] of this.guests)if(!current.has(id)){
        this.scene.remove(g.group)
        this.guests.delete(id)
      }
    }
    if(ready && this.previousPhase!=='ready') for(let i=0;i<25;i++)this.powder.update(run,.017,true)
    this.previousPhase=run.phase
    this.powder.update(run,dt,ready)
    // The camera trails the centre of mass. It follows only a fraction of a jump's vertical travel.
    const cam=this.camera
    const speed=clamp(p.speed/24,0,1.3)
    const follow=this.warm
    this.camX=damp(this.camX,posX,8.8,dt)
    this.camAir=damp(this.camAir,p.h,9,dt)
    const yaw=bearing(p.s)+p.vx*.013
    const zoom=this.phone?.72:0
    this.recoil*=Math.exp(-6.7*dt)
    const jolt=this.recoil*Math.sin(clock*74)
    const dz=.42*this.recoil+4.93+follow*.94+speed*.28+zoom+this.camAir*.3
    const height=1.99+follow*1.12+zoom*.41
    const shake=jolt*.088+Math.sin(p.s*2.6)*.133*p.landing + Math.sin(p.fall*37)*Math.exp(-p.fall*4)*.24
    cam.position.set(this.camX-yaw*dz*.54+t*.205+shake,y+height-slope(p.s)*dz+this.camAir*.8+shake,dz)
    if(run.rescueImpact && this.fall){
      // Follow the skier back uphill, keeping the stationary crash point for scoring.
      const c=this.fall.centre
      cam.position.x+=c.x*.83
      cam.position.z+=c.z
      cam.position.y+=(c.y-1-p.h)*.76
    }
    this.cameraPitch=damp(this.cameraPitch,slope(p.s),7.5,dt)
    const tilt=.133+.086*follow+(innerHeight<525?.041:0)+this.camAir*.01-Math.atan(this.cameraPitch)
    cam.rotation.set(-tilt+jolt*.009,-yaw*.74-this.side*this.recoil*.046,-this.side*jolt*.018+t*.012-.032*p.edge+Math.min(.18,p.fall*.37),'YXZ')
    this.rushZoom=damp(this.rushZoom,run.boost?6:0,8,dt)
    cam.fov=48+this.recoil*3.7+speed*8+zoom*6+this.camAir*1.1+this.rushZoom
    this.rush.update(cam,run.boost)
    cam.updateProjectionMatrix()
    this.sky.material.uniforms.view.value.set(cam.aspect,yaw+.62*(1-Math.cos(p.s*.0032)),.64*(tilt-.15-GRADE),1-speed*.075)
    this.key.position.set(posX-28,y+26,-22)
    this.key.target.position.set(posX,y,-7)
    this.renderer.render(this.scene,cam)
  }
}
