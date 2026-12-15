import {profile,setting} from './range'
import {defaultRoute, Route, ZONE, colors, shapes} from './route'
import {snowAt} from './snow'
import {Piste,span} from './terrain'
import * as T from 'three'
import { snowpack } from './materials'
import { bearing, center, randomSource, rampY, RAMP_LENGTH, RAMP_WIDTH, type Run } from './game'
import { Parts, V, paint } from './models'
import { canvasTexture,bannerTexture, netTexture, rampTexture, snowTexture } from './textures'

const white=0xf4faff, support=0x435067, graphite=0x192230, orange=0xff4612
function bank(x:number,s:number,route:Route) {
  const d=Math.abs(x)-route.width(s)
  return route.level(s)+profile(route,s,Math.sign(x))(d)
}

function surface(pos:number[], uv:number[], indices:number[]){
  const geo=new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.computeVertexNormals()
  return geo
}

function rampGeom(){
  const points:number[]=[], uv:number[]=[], idx:number[]=[]
  const half=RAMP_WIDTH/2
  for(let i=0;i<=20;i++){
    const t=i/20
    for(const x of [-half,half]){
      points.push(x,rampY(t)+.024,(1-t)*RAMP_LENGTH)
      uv.push(x<0?0:1,t)
    }
    const p=i*2
    if(i)idx.push(p-2,p-1,p+1,p+1,p,p-2)
  }
  const sides=new Parts(false)
  for(const sign of [-1,1]){
    for(let i=0;i<20;i++){
      const t=(i+.5)/20
      const z=(1-t)*RAMP_LENGTH, h=rampY(t)
      sides.box(0xbbd5ed,sign*(half-.04),h/2-.052,z,.08,h+.12,RAMP_LENGTH/20+.005)
    }
    sides.rod(0x027de3,V(sign*(half+.022),0,0),V(sign*(half+.022),1.86,0),.032)
    sides.rod(orange,V(sign*(half+.022),1.77,0),V(sign*(half+.022),1.96,0),.037)
  }
  sides.box(0xd5e5fa,0,.68,0,RAMP_WIDTH,1.5,.09)
  return [surface(points,uv,idx),sides.build()]
}

function chalet() {
  const a=new Parts(false)
  a.box(0x683c2d,0,1.87,0,8.3,4.1,6)
  for(let j=0;j<17;j++) a.box(j%2?0x804532:0x724334,0, .2+j*.235,0,8.42,.222,6.1)
  for(const side of [-1,1]){
    a.box(0x452f31,2.39*side,4.56,0,5.32,.27,7.4,0,0,0,-side*.43)
    a.box(white,2.39*side,4.79,0,5.36,.34,7.51,0,0,0,-side*.43)
    for(let i=0;i<7;i++) a.box(0x754331,0,4+i*.236,0,7.55-i*1.014,.25,6)
    for(let j=0;j<2;j++){
      const x=side*(1.22+j*1.99)
      a.box(0x2d2029,x,2.76,3.12,1.35,1.39,.12)
      a.box(0xfac886,x,2.76,3.18,1.16,1.16,.08)
      a.box(0x583b32,x,2.76,3.26,.07,1.33,.1)
      a.box(0x583b32,x,2.82,3.26,1.33,.083,.1)
      a.box(white,x,2.08,3.21,1.43,.115,.3)
    }
    for (let j=0;j<10;j++) a.box(0x442d2b,side*(.23+j*.427),1.41,3.64,.114,1.04,.11)
  }
  a.box(0x462e27,0,1.9,3.64,8.37,.14,.16)
  a.box(white,0,2.02,3.64,8.42,.104,.18)
  // Eaves, carved timber, glass and frost.
  for(const side of [-1,1]){
    a.box(0x361f1c,side*2.39,4.44,3.78,5.31,.16,.14,0,0,0,-side*.43)
    a.box(0xa96a45,side*2.39,4.56,3.795,5.37,.12,.172,0,0,0,-side*.43)
    a.box(0x8b583c,side*3.98,1.88,3.274,.23,3.91,.34)
    a.box(0x482718,side*4.11,1.19,0,.128,3.88,6.45)
    for(let j=0;j<12;j++){
      const x=(.14+j*.4)*side,y=5.6-.45*Math.abs(x)
      a.rod(0xe2f0ff,V(x,y-.28+.09*Math.sin(j*6.63),3.85),V(x,y+.03,3.85),.006,.051)
    }
    for(let j=0;j<2;j++){
      const x=side*(1.22+j*1.99)
      a.box(0x406281,x,3.1,3.23,1.16,.43,.01)
      a.box(0xbad5e1,x,2.89,3.23,1.16,.09,.015)
      a.box(0xb98250,x,2.32,3.23,1.17,.2,.02)
      a.box(0x361b16,x,3.52,3.24,1.67,.17,.41)
      a.box(white,x,3.631,3.27,1.74,.14,.43)
    }
  }
  for(let j=0;j<4;j++){
    const z=-2.17+j*1.55
    a.box(0x351c1a,4.24,2.63,z,.09,1.45,1.14)
    a.box(0x6586a0,4.295,2.63,z,.039,1.26,.97)
    a.box(0x452319,4.343,2.63,z,.041,1.32,.073)
    a.box(0x452319,4.345,2.63,z,.04,.086,1.04)
    a.box(white,4.343,1.973,z,.24,.142,1.24)
  }
  a.box(0x443738,2.16,5.62,.38,.62,2.31,.68)
  a.box(white,2.16,6.77,.38,.8,.195,.78)
  return a.build()
}

function gondola(){
  const a=new Parts(true)
  a.box(graphite,0,.75,0,1.97,1.92,1.73,.4)
  a.box(0xe22516,0,.237,0,2,.78,1.78,.26)
  a.box(0x1d344d,0,1.055,0,2,1.05,1.78,.19)
  a.box(0xd62719,0,1.66,0,2.03,.201,1.788,.094)
  a.box(white,0,1.764,0,1.85,.065,1.67,.029)
  for (const x of [-.915,0,.915]) a.box(graphite,x,1.05,0,.064,1.18,1.798)
  a.box(0x415f76,0,1.41,.888,1.74,.175,.01)
  a.box(0xfbfaff,0,.386,.894,1.92,.061,.018)
  a.box(0x171f2b,0,-.137,0,1.63,.165,1.56)
  a.box(0x17212c,0,.54,.89,1.92,.055,.034)
  for(const i of [-1,1]){
    a.box(0x6e97ad,i*.447,1.419,.902,.82,.098,.027)
    a.box(0x203048,i*.465,.936,.896,.843,.45,.01)
    a.box(0xabb8c0,i*.144,.71,.913,.182,.043,.038,.013)
    a.box(0xa2b5c1,i*.62,.043,.896,.23,.076,.032,.012)
    a.box(0x0c182c,i*.934,.93,.76,.09,1.622,.106,.036)
    a.box(0x0c182c,i*.79,.031,0,.071,.146,1.61)
  }
  a.rod(graphite,V(0,1.74,0),V(.39,2.37,0),.063)
  a.rod(graphite,V(.39,2.37,0),V(0,3.15,0),.063)
  a.box(graphite,0,3.15,0,.25,.24,.6)
  return a.build()
}

function tower() {
  const a=new Parts(false)
  a.rod(support,V(0,-2.4,0),V(0,11,0),.338,.21,10)
  a.rod(orange,V(0,-.54,0),V(0,1.91,0),.48,.48,10)
  a.box(support,0,10.29,0,5.57,.31,.58)
  for(const sign of [-1,1]){
    a.rod(support,V(0,8.78,0),V(sign*1.69,10.21,0),.094)
    a.box(graphite,sign*2.36,10.51,0,.29,.41,2.7)
    for(let j=0;j<5;j++) a.rod(support,V(sign*2.15,10.72,j*.54-1.08),V(sign*2.54,10.72,j*.54-1.08),.246,.246,10)
  }
  for(let j=1;j<29;j++) a.box(graphite,0,j*.35,.336,.414,.06,.051)
  return a.build()
}

// Screen-space panorama, anchored to the camera's heading and pitch.
export function panorama(texture:T.Texture) {
  texture.colorSpace=T.SRGBColorSpace
  texture.wrapS=T.MirroredRepeatWrapping
  const shader=new T.ShaderMaterial({
    uniforms:{sky:{value:texture},view:{value:new T.Vector4()}},
    depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 v;void main(){ v=uv; gl_Position=vec4(position.xy,1.,1.); }`,
    fragmentShader:`uniform sampler2D sky; uniform vec4 view; varying vec2 v;
      void main(){
        float ar=view.x;
        float h=max(.785,ar/3.2)*view.w;
        float u=.317+(v.x-.5)*ar/(3.*h)+view.y*.43;
        float y=1.-(1.-v.y+.052+view.z)/h;
        vec3 c=texture2D(sky,vec2(u,clamp(y,.0,1.))).rgb;
        c=mix(c,vec3(.055,.21,.52),smoothstep(1.,1.28,y));
        c=mix(c,vec3(.54,.737,1.),smoothstep(.286,.458,1.-v.y+view.z)*.93);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),shader)
  mesh.frustumCulled=false
  mesh.renderOrder=-100
  return mesh
}

export class Course {
  root=new T.Group()
  private route=defaultRoute
  private markers=[0,1,2,3].map(i=>new T.MeshBasicMaterial({map:canvasTexture(256,128,c=>{
    c.fillStyle='#f4fcff'
    c.fillRect(0,0,256,128)
    c.fillStyle=colors[i]??'#e3440a'
    c.fillRect(7,7,242,114)
    c.fillStyle='white'
    c.textAlign='center'
    c.textBaseline='middle'
    c.font='900 76px sans-serif'
    c.fillText(i===3?'↖  ↗':shapes[i]+' 0'+(i+1),128,69)
  })}))
  private markerGeometry=new T.PlaneGeometry(2.14,1.07)
  private segments=new Map<number,{group:T.Group;piste:Piste}>()
  private snow:T.MeshLambertMaterial
  private banner=new T.MeshBasicMaterial({map:bannerTexture(),side:T.DoubleSide})
  private net=new T.MeshBasicMaterial({map:netTexture(),side:T.DoubleSide,transparent:true,depthWrite:false})
  private trees:T.MeshBasicMaterial[]=[]
  private cabin=chalet()
  private tower=tower()
  private gondolas:T.Mesh[]=[]
  private rampGeo=rampGeom()
  private lip=new T.MeshLambertMaterial({map:rampTexture()})
  private ramps:T.Group[]=[]
  private flags:T.BufferGeometry
  private treeGeo=new T.PlaneGeometry(1,1).translate(0,.5,0)
  constructor(fir:T.Texture,alps:T.Texture){
    this.snow=snowpack(snowTexture(),alps)
    const car=gondola()
    for(let i=0;i<12;i++){
      const m=new T.Mesh(car,paint)
      this.root.add(m)
      this.gondolas.push(m)
    }
    const pos:number[]=[],uv:number[]=[],idx:number[]=[]
    for(let i=0;i<=10;i++){
      const t=i/10
      pos.push(-.475,t*4.05,0,.475-.5*Math.pow(t,12),t*4.05,.102*Math.sin(t*6))
      uv.push(0,t,1,t)
      const p=i*2
      if(i)idx.push(p-2,p-1,p+1,p+1,p,p-2)
    }
    this.flags=surface(pos,uv,idx)
    fir.colorSpace=T.SRGBColorSpace
    for(let i=0;i<3;i++){
      const map=fir.clone()
      map.offset.x=i/3
      map.repeat.x=1/3
      map.needsUpdate=true
      this.trees.push(new T.MeshBasicMaterial({map, alphaTest:.62,side:T.DoubleSide}))
    }
  }

  private cable(s:number,sign:number) {
    const bank=(x:number,d:number)=>this.route.level(d)+1.3
    const start=Math.floor((s-26)/span)*span+26, f=(s-start)/span
    const x=15.65+center(start)*(1-f)+center(start+span)*f
    const y=bank(15.65,start)*(1-f)+bank(15.65,start+span)*f
    return V(x+sign*2.36,y+10.94-4*f*(1-f)*1.22,-s)
  }
  private make(index:number,playerS:number) {
    const route=this.route
    const {level,slope}=route
    const start=index*span, group=new T.Group()
    const rand=randomSource(7389283+index*16871+(index>0?route.seed:0))
    const piste=new Piste(start,route,playerS,this.snow)
    group.add(piste)
    const a=new Parts(false)
    // Loose clods in chopped sections catch the low sun at different angles.
    const crust=randomSource(index*613+241)
    for(let j=0;j<490;j++){
      const s=start+crust()*span,x=crust()*20-10
      const patch=Math.abs(x)>12?{height:0,loose:0,ice:0,cord:0}:snowAt(x,s,route)
      if(patch.loose<.29)continue
      const w=.05+crust()*.13
      a.add(new T.IcosahedronGeometry(w,0).scale(1,.25+crust()*.28,crust()+.62),
        0xf7fbff,center(s)+x,level(s)+patch.height-.016,start-s,slope(s),crust(),.21*crust())
    }
    const woods=[0,1,2].map(i=>new T.InstancedMesh(this.treeGeo,this.trees[i],56))
    const counts=[0,0,0]
    const dummy=new T.Object3D()
    const landscape=setting(route,start+22)
    const lodge=index%5===0 && (landscape===0 || landscape===4)
    const glade=index>0 && Math.sin(index*1.23)>.21

    for(let j=0;j<114;j++){
      const side=j%2===0?-1:1
      const u=rand()*span, s=start+u
      const x=side*(route.width(s)+2.5+rand()**1.4*32)
      if(side===1&&Math.abs(x-15.65)<3.3) continue
      if(landscape!==0 && (Math.abs(x)>route.width(s)+6 || rand()<.74))continue
      if(glade && side===-1 && (x>-25 || rand()<.68))continue
      if(lodge && side===-1 && x>-21.8 && u>10 && u<31)continue
      const h=3.6+rand()*7.6
      const i=Math.floor(rand()*3)
      if(counts[i]===56) continue
      dummy.position.set(center(s)+x,bank(x,s,route)-.21,-u)
      dummy.scale.set(h*(.52+rand()*.24),h,1)
      dummy.rotation.y=-side*.32+rand()*.29-.145
      dummy.updateMatrix()
      woods[i].setMatrixAt(counts[i],dummy.matrix)
      const lum=.62+rand()*.48
      woods[i].setColorAt(counts[i]++,new T.Color(lum*.94,lum,lum*1.08))
    }
    // Tree islands, snow banks and both sets of markers follow the same lane bounds as collisions.
    for(let k=0;k<span;k+=2){
      const s=start+k,inner=route.island(s)
      if(inner<.04)continue
      const x=center(s)
      for(const side of [-1,1]){
        const t=x+side*inner
        a.rod(orange,V(t,level(s)-.06,-k),V(t,level(s)+.94,-k),.048)
        a.rod(white,V(t,level(s)+.74,-k),V(t,level(s)+.91,-k),.052)
        if(route.island(s+2)>.04)a.rod(orange,V(t,level(s)+.7,-k),
          V(center(s+2)+side*route.island(s+2),level(s+2)+.7,-k-2),.038)
      }
      if(k%4 || inner<1.5)continue
      const i=k%3
      if(counts[i]===56)continue
      const h=4+rand()*3.7
      dummy.position.set(x+rand()-.5,level(s)+inner*.31,-k)
      dummy.scale.set(h*.49,h,1)
      dummy.rotation.y=rand()*.32-.16
      dummy.updateMatrix()
      woods[i].setMatrixAt(counts[i],dummy.matrix)
      woods[i].setColorAt(counts[i]++,new T.Color(.87,.92,1))
    }
    const sign=(s:number,x:number,type:number)=>{
      const marker=new T.Mesh(this.markerGeometry,this.markers[type])
      marker.position.set(center(s)+x,level(s)+2.17,start-s)
      marker.rotation.y=-Math.sign(x)*.29
      group.add(marker)
      a.rod(graphite,V(center(s)+x,level(s)-.24,start-s-.09),V(center(s)+x,level(s)+2.62,start-s-.09),.072)
    }
    if(index>=0 && index%3===0){
      const s=start+25
      sign(s,-route.width(s)-.32,route.difficulty(s))
      if(route.hasFork(start/ZONE))sign(start+30,0,3)
    }
    for(let i=0;i<3;i++){
      woods[i].count=counts[i]
      woods[i].castShadow=true
      group.add(woods[i])
    }
    if(lodge){
      const house=new T.Mesh(this.cabin,paint)
      house.position.set(center(start+24)-16.8,bank(-12.45,start+24,route),-24)
      house.rotation.y=.61
      house.castShadow=true
      group.add(house)
    }
    const pole=new T.Mesh(this.tower,paint)
    pole.position.set(15.65+center(start+26),level(start+26)+1.3,-26)
    pole.castShadow=true
    group.add(pole)
    for(const side of [-1,1]){
      for(let j=0;j<8;j++){
        const s=start+j*span/8
        a.rod(graphite,this.cable(s,side).add(V(0,0,start)),this.cable(s+span/8,side).add(V(0,0,start)),.029,.029,5)
      }
      const at=start+(side===-1?10.7:10.3)
      const x=center(at)+side*(route.width(at)+.09)
      const flag=new T.Mesh(this.flags,this.banner)
      flag.position.set(x,level(at)+.55,start-at)
      flag.rotation.y=-side*.37
      flag.castShadow=true
      if(index%2===0)a.rod(0x172336,V(x-.44,level(at),start-at-.17*side),V(x-.44,level(at)+4.48,start-at-.17*side),.033)
      flag.visible=index%2===0
      group.add(flag)
      const pos:number[]=[],uv:number[]=[],idx:number[]=[]
      for(let i=0;i<=11;i++){
        const s=start+i*4
        const distance=route.width(s)+.43
        const x=center(s)+side*distance
        const y=bank(distance*side,s,route)
        a.rod(orange,V(x,y-.133,start-s),V(x+side*.113,y+1.21,start-s),.038)
        a.rod(white,V(x+side*.11,y+1.13,start-s),V(x+side*.12,y+1.24,start-s),.042)
        pos.push(x,y+.02,start-s,x+.074*side,y+1.025,start-s)
        uv.push(i,0,i,1)
        const p=i*2
        if(i)idx.push(p-2,p-1,p+1,p+1,p,p-2)
      }
      const fence=new T.Mesh(surface(pos,uv,idx),this.net)
      fence.userData.unique=true
      group.add(fence)
    }
    const extra=new T.Mesh(a.build(),paint)
    extra.userData.unique=true
    extra.castShadow=true
    group.add(extra)
    const segment={group,piste}
    this.segments.set(index,segment)
    this.root.add(group)
    return segment
  }

  update(run:Run,clock:number) {
    const p=run.p
    const {level}=run.route
    const first=Math.floor((p.s-17)/span)
    for(const [i,{group,piste}] of this.segments) if(i<first || i>first+6 || this.route!==run.route){
      piste.dispose()
      for (const m of group.children){
        if(m instanceof T.InstancedMesh)m.dispose()
        if(m instanceof T.Mesh && m.userData.unique)m.geometry.dispose()
      }
      this.root.remove(group)
      this.segments.delete(i)
    }
    this.route=run.route
    for(let j=first;j<=first+6;j++){
      const {group,piste}=this.segments.get(j)??this.make(j,p.s)
      group.position.z=p.s-j*span
      piste.update(p.s)
    }
    for(let i=0;i<this.gondolas.length;i++){
      const side=i%2?1:-1
      const step=38
      const offset=side===1?28:16
      const n=Math.floor((p.s-16-offset-clock*3.2*side)/step)
      const s=(n+1+Math.floor(i/2))*step+offset+clock*3.2*side
      const car=this.gondolas[i]
      car.position.copy(this.cable(s,side)).add(V(0,-3.15,p.s))
      car.rotation.y=.19+Math.sin(i*2.8+clock)*.03
    }
    for(let i=0;i<run.ramps.length;i++){
      const {x,s}=run.ramps[i]
      if(!this.ramps[i]){
        const group=new T.Group()
        const top=new T.Mesh(this.rampGeo[0],this.lip)
        top.receiveShadow=true
        const sides=new T.Mesh(this.rampGeo[1],paint)
        sides.castShadow=true
        group.add(top,sides)
        this.ramps.push(group)
        this.root.add(group)
      }
      const g=this.ramps[i]
      g.position.set(x+center(s),level(s),p.s-s)
      const grade=(level(s)-level(s-RAMP_LENGTH))/RAMP_LENGTH
      g.rotation.set(Math.atan(grade),-bearing(s),0,'YXZ')
      g.scale.z=Math.hypot(1,grade,bearing(s))
    }
    this.ramps.forEach((r,i)=>r.visible=i<run.ramps.length)
  }
}
