import * as T from 'three'
import { bearing, clamp, center, SLIDE, type Run, type Impact } from './game'
import { snowAt } from './snow'
import { softSpot } from './textures'

// Two dynamic ribbons describe the actual trajectory of the skis.
export class Trail {
  private path:{x:number;s:number;h:number;turn:number;gap:boolean}[]=[]
  private pos=new T.BufferAttribute(new Float32Array(96*4*3),3)
  private geometry=new T.BufferGeometry()
  mesh:T.Mesh
  constructor(){
    const idx:number[]=[]
    const colors:number[]=[]
    for(let i=0;i<96;i++){
      for(let side=0;side<=1;side++){
        const k=i*4+side*2
        if(i>0) idx.push(k-4,k-3,k,k,k-3,k+1)
        colors.push(.26,.39,.59,1,1,1)
      }
    }
    this.geometry.setAttribute('position',this.pos)
    this.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    this.geometry.setIndex(idx)
    this.mesh=new T.Mesh(this.geometry,new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.56,depthWrite:false,side:T.DoubleSide}))
    this.mesh.frustumCulled=false
  }
  reset(){
    this.path.length=0
    for(let i=56;i>=0;i--){
      const d=i*.15
      this.path.push({x:-.36*d+.041*d*d,s:-d,h:0,turn:.36-.082*d,gap:false})
    }
  }
  update(run:Run){
    const p=run.p
    if(p.s-(this.path.at(-1)?.s??-5)>.124){
      this.path.push({x:p.x+center(p.s),s:p.s,h:p.ground,turn:p.yaw,gap:!!p.flight})
      if(this.path.length>96)this.path.shift()
    }
    this.path.forEach(({x,s,h,turn,gap},i)=>{
      const y=run.route.level(s)+.014+h-(gap?1:0)
      for(let k=0;k<4;k++){
        const lateral=(k<2?-.22:.22)+(k%2?.041:-.041)
        this.pos.setXYZ(i*4+k,x+lateral*Math.cos(turn),y,p.s-s+lateral*Math.sin(turn))
      }
    })
    this.geometry.setDrawRange(0,Math.max(0,(this.path.length-1)*12))
    this.pos.needsUpdate=true
  }
}

// A few tapered ice splinters, with the shaded facet facing away from the sun.
// Keep the centre open so the collision and the rider's pose remain legible.
function splinters(){
  const geometry=new T.BufferGeometry()
  const positions:number[]=[],colors:number[]=[]
  for(let i=0;i<15;i++){
    const a=i*2*Math.PI/15+.08*Math.sin(i*7)
    const x=Math.cos(a),y=Math.sin(a),z=.22*Math.sin(i*5)
    const tip=.93+.16*Math.sin(i*2),w=i%3?.021:.034
    const point=(r:number,d:number)=>positions.push(x*r-y*d,y*r+x*d,z*r)
    for(const side of [-1,1]){
      point(tip-.45,0);point(tip-.16,side*w);point(tip,0)
      colors.push(.75,.93,1,...(side<0?[.1,.46,.95]:[1,1,1]),1,1,1)
    }
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return geometry
}

export class Powder {
  private readonly count=1670
  private live=0
  private recycle=0
  // Position, size and opacity change together. Upload one dense range per frame.
  private stream=new T.InterleavedBuffer(new Float32Array(this.count*6),6).setUsage(T.DynamicDrawUsage)
  private positions=new T.InterleavedBufferAttribute(this.stream,3,0)
  private sizes=new T.InterleavedBufferAttribute(this.stream,1,3)
  private alphas=new T.InterleavedBufferAttribute(this.stream,1,4)
  private shades=new T.InterleavedBufferAttribute(this.stream,1,5)
  private motes=Array.from({length:this.count},()=>({x:0,y:0,s:0,vx:0,vy:0,vz:0,life:0,max:1,r:0,mist:false,shade:0}))
  private shards=splinters()
  private flashes=Array.from({length:3},()=>{
    const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false})
    mat.forceSinglePass=true
    const mesh=new T.Mesh(this.shards,mat)
    mesh.visible=false
    mesh.renderOrder=5
    return {mesh,hit:undefined as Impact|undefined,age:0}
  })
  private nextFlash=0
  private material=new T.ShaderMaterial({
    uniforms:{image:{value:null},resolution:{value:800}},
    transparent:true, depthWrite:false,
    vertexShader:`attribute float size;attribute float alpha;attribute float shade;varying float a;varying vec3 tint;uniform float resolution;
      void main(){vec4 eye=modelViewMatrix*vec4(position,1.);a=alpha;
      tint=mix(vec3(.99,.997,1.),vec3(.37,.58,.84),shade);
      gl_PointSize=clamp(size*resolution/-eye.z,1.,212.);gl_Position=projectionMatrix*eye;}`,
    fragmentShader:`uniform sampler2D image;varying float a;varying vec3 tint;
      void main(){float q=texture2D(image,gl_PointCoord).a;
      gl_FragColor=vec4(tint,(a>.36?smoothstep(.16,.61,q):q)*a);}`,
  })
  mesh:T.Points
  constructor(image:T.Texture=softSpot(true)){
    this.material.uniforms.image.value=image
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',this.positions);geo.setAttribute('size',this.sizes);geo.setAttribute('alpha',this.alphas)
    geo.setAttribute('shade',this.shades)
    geo.setDrawRange(0,0)
    this.mesh=new T.Points(geo,this.material)
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=4
    for(const f of this.flashes)this.mesh.add(f.mesh)
  }
  resize(h:number){this.material.uniforms.resolution.value=h}
  reset(){
    this.live=this.recycle=0
    this.nextFlash=0
    for(const f of this.flashes){
      f.mesh.visible=false
      f.hit=undefined
    }
    this.stream.clearUpdateRanges()
    this.mesh.geometry.setDrawRange(0,0)
  }
  private particle(){
    return this.motes[this.live<this.count?this.live++:this.recycle++%this.count]
  }
  spray(x:number,s:number,h:number,side:number,force:number,number:number,speed=0){
    for(let i=0;i<number;i++){
      const m=this.particle()
      m.shade=0
      m.mist=Math.random()<.29
      m.x=x+side*(Math.random()*.18+.14);m.s=s-Math.random()*.52
      m.y=h+.05
      m.vx=side*(Math.random()*force+.6);m.vy=(.22+Math.random()*.85)*force
      m.vz=.3+Math.random()*2.4-speed*(m.mist?.18:.45)*Math.random()
      m.life=m.max=.24+Math.random()*.34
      m.r=m.mist?.24+Math.random()*.56:.012+Math.random()*.043
    }
  }
  // Carry sheared snow downhill with the skis. The blue, heavy base spreads
  // wide while the white crest curls up close to the edge.
  private snowWall(p:Run['p'],side:number,power:number,count:number){
    const x=center(p.s)+p.x
    const drift=bearing(p.s)*p.speed+p.vx*.83
    const lift=(5+5.2*power)*(1-.14*side*p.edge)
    for(let i=0;i<count;i++){
      const m=this.particle()
      const crest=1-Math.random()**2
      m.mist=Math.random()<.54
      m.shade=m.mist?(1-crest)*power:0
      m.x=x+side*(.27+Math.random()*.21)
      m.y=p.h+.05
      m.s=p.s-Math.random()*.48
      m.vx=drift+side*(4.3-1.2*crest+Math.random()*1.7)
      m.vy=lift*(.27+.72*crest)*(m.mist?1:1.16)
      m.vz=4+Math.random()*2.8-p.speed
      m.life=m.max=.29+Math.random()*.16
      m.r=m.mist?.28+Math.random()*.43:.018+Math.random()*.056
    }
  }
  impact(hit:Impact,player=false){
    if(player){
      const f=this.flashes[this.nextFlash++%this.flashes.length]
      f.hit=hit
      f.age=0
      f.mesh.visible=true
      f.mesh.rotation.set(-.35,0,hit.side*.12)
      f.mesh.material.color.setHex(hit.boosted?0xe1ff46:0xffffff)
    }
    const {x,s,side,forward,force,technique:m}=hit
    const h=snowAt(x-center(s),s).height
    const shot=(dx:number,ds:number,k:number,gain:number,count:number)=>{
      this.spray(x+dx,s+ds,h,k,gain*Math.min(1.75,force),Math.ceil(count*Math.min(1.6,force)),forward)
    }
    if(m?.trail==='spin' && m.lift>.01){
      // Rotating plume follows the direction of a butter or an airborne spin.
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8+m.spin
        shot(Math.cos(a)*.62,Math.sin(a)*.62,Math.sign(Math.cos(a)),4.6,15)
      }
    }else if(m?.trail==='fan'){
      for(const k of [-1,1])shot(.32*k,-.28,k,4.8,116)
    }else if(m?.trail==='edge'){
      const k=Math.sign(m.lean)||side
      for(let i=0;i<12;i++)shot(k*(i*i*.005),-i*.145,-k,3.6+i*.23,18)
    }else if(m?.trail==='pivot'){
      for(let i=0;i<9;i++)shot((i-4)*.17,0,side,5.4,25)
    }else{
      for(const k of [-1,1])shot(0,0,k,4.4,87)
    }
  }
  burst(run:Run){
    const {x,s,h}=run.p
    for(const side of [-1,1])this.spray(x+center(s),s,h,side,6.2,135)
  }
  update(run:Run,dt:number,showcase:boolean){
    const p=run.p
    for(const f of this.flashes){
      const {hit,mesh}=f
      if(!hit)continue
      f.age+=dt
      const u=f.age/.21
      if(u>=1){
        f.hit=undefined
        mesh.visible=false
        continue
      }
      const s=hit.s+hit.forward*.65*f.age
      const h=snowAt(hit.x-center(hit.s),hit.s,run.route).height+(hit.technique?.lift??0)
      const contact=hit.kind==='sweep'?.6:hit.kind==='stomp'?1.38:1
      mesh.position.set(hit.x+hit.vx*f.age*.32,run.route.level(s)+h+contact,p.s-s)
      mesh.scale.setScalar((1.55-(1-u)**3)*(.8+hit.force*.16)*(hit.boosted?1.25:1))
      mesh.material.opacity=Math.min(1,(1-u)*1.55)
    }
    if(dt>0 && (showcase || (p.speed>0 && !p.flight && !p.fall))) {
      const turn=showcase?.92:p.edge
      const flow=showcase?1:Math.min(1,p.speed/8)
      const pressure=showcase?0:Math.min(1,(SLIDE-p.slide)*9,p.slide*9)*clamp((p.speed*3.6-55)/15,0,1)
      for(const side of [-1,1]){
        const force=(showcase?.65:1.38+p.speed*.023)+Math.abs(turn)*(turn*side>0?2.5:4.9)+(p.slide>0?2:0)+p.landing*6+p.loose*2.5+p.flex
        const s=p.s-(showcase?Math.random()*2:0)
        const amount=Math.round(dt*(205+force*153)*(1-.91*p.ice)*flow*(1-.55*pressure))
        this.spray(center(p.s)+p.x+(s-p.s)*.35,s,p.h,side,force,amount,p.speed)
        if(pressure)this.snowWall(p,side,pressure,Math.round(dt*760*pressure*(1-.53*p.ice)))
      }
    }
    for(let i=0;i<this.live;){
      const m=this.motes[i]
      m.life-=dt
      if(m.life<=0||p.s-m.s>6.7){
        // The tail hasn't been advanced yet. Revisit this slot after swapping.
        this.motes[i]=this.motes[--this.live]
        this.motes[this.live]=m
        continue
      }
      m.x+=m.vx*dt
      m.y+=m.vy*dt
      m.vy-=dt*(m.mist?4.4:10.5)
      m.s-=dt*m.vz
      const a=clamp(m.life/m.max,0,1)
      const base=snowAt(m.x-center(m.s),m.s,run.route).height
      this.positions.setXYZ(i,m.x,run.route.level(m.s)+Math.max(m.y,base+.018),p.s-m.s)
      this.sizes.setX(i,m.r*(m.mist?2.1-a:1))
      this.alphas.setX(i,m.shade?.73*Math.sqrt(a):m.mist?a*.34:Math.sqrt(a))
      this.shades.setX(i,m.shade)
      i++
    }
    this.mesh.geometry.setDrawRange(0,this.live)
    this.stream.clearUpdateRanges()
    if(this.live){
      this.stream.addUpdateRange(0,this.live*this.stream.stride)
      this.stream.needsUpdate=true
    }
  }
}
