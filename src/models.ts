import { outfit } from './wardrobe'
import type {Style, Technique} from './disciplines'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { gloss, shell } from './materials'
import { clamp } from './game'

export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const axis = V(0, 1, 0)
const graphite = 0x182134, ink = 0x0d1320, cloud = 0xf3faff, metal = 0x899caf
const fabric = new T.MeshStandardMaterial({ vertexColors: true, roughness: .78 })
export const paint = new T.MeshPhongMaterial({vertexColors: true, shininess: 32, specular: 0x202936})
const cache = new Map<string, T.BufferGeometry>()

// Pack the rigid pieces into one draw call per articulated joint, using vertex colours.
export class Parts {
  parts: T.BufferGeometry[] = []
  constructor(public fine = true) {}
  add(geometry: T.BufferGeometry, color: number, x=0, y=0, z=0, rx=0, ry=0, rz=0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    g.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z)
    const c = new T.Color(color)
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i=0;i<colors.length;i+=3) c.toArray(colors,i)
    g.setAttribute('color', new T.BufferAttribute(colors,3))
    this.parts.push(g)
  }
  box(c:number,x:number,y:number,z:number,w:number,h:number,d:number,round=0,rx=0,ry=0,rz=0) {
    this.add(round && this.fine ? new RoundedBoxGeometry(w,h,d,2,round) : new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz)
  }
  oval(c:number,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0) {
    const g = new T.SphereGeometry(1,this.fine?28:12,this.fine?18:8).scale(w,h,d)
    this.add(g,c,x,y,z,rx,ry,rz)
  }
  rod(c:number,start:T.Vector3,end:T.Vector3,r:number,top=r,n=this.fine?10:5) {
    const dir = end.clone().sub(start)
    const middle = start.clone().lerp(end,.5)
    const g = new T.CylinderGeometry(top,r,dir.length(),n)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(axis,dir.normalize()))
    this.add(g,c,middle.x,middle.y,middle.z)
  }
  // Elliptical cross sections with narrow diagonal folds near cuffs and seams.
  cloth(c:number, rings:number[][], folds=0) {
    const n = this.fine ? 32 : 10, verts:number[]=[], indices:number[]=[]
    for(let i=0;i<rings.length;i++){
      const [y,rx,rz=rx,oz=0] = rings[i]
      for(let j=0;j<n;j++){
        const a = j*2*Math.PI/n
        const crinkle = (this.fine?1:.61)*folds*Math.sin(4*a+i*2.43)*Math.cos(3*a-i*.68)
        const dy = this.fine ? folds*Math.sin(a*2+i*.82)*.016 : 0
        verts.push(rx*Math.cos(a)*(1+crinkle),y+dy,oz+rz*Math.sin(a)*(1+crinkle))
        if (i) {
          const k=i*n+j, l=i*n+(j+1)%n
          indices.push(k-n,k,l,l,l-n,k-n)
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setIndex(indices)
    g.setAttribute('position', new T.Float32BufferAttribute(verts,3))
    g.computeVertexNormals()
    this.add(g,c)
  }
  build(key?:string) {
    const g = mergeGeometries(this.parts)
    this.parts.length = 0
    if(key) cache.set(key,g)
    return g
  }
}

export function ski(a:Parts, board:boolean, accent:number) {
  const half = board?.148:.056
  const len = board ? .82 : .94
  // Curved tips, sidecut and steel edges.
  const profile = [[-1,.028,.19],[-.98,.7,.144],[-.94,1.05,.091],[-.86,1.14,.038],[-.71,1.09,.017],
    [-.32,.94,.016],[.15,.84,.018],[.68,1.04,.015],[.88,1.12,.024],[.98,board?.8:1,.075],[1,.2,.097]]
  for (let j=0;j<profile.length - 1;j++) {
    const [z, w, y] = profile[j], [zz,ww,yy] = profile[j+1]
    const points:number[]=[]
    for (const [dz,dw,dy] of [[z,w,y],[zz,ww,yy]]) {
      for (const [side,h] of [[-1,0],[1,0],[1,-.022],[-1,-.022]]) points.push(side*half*dw,dy+.012+h,dz*len)
    }
    const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3))
    g.setIndex([0,4,1,1,4,5,1,5,2,2,5,6,2,6,3,3,6,7,3,7,0,0,7,4])
    const flat = g.toNonIndexed()
    flat.computeVertexNormals()
    a.add(flat,j===3 || j===7 || j===8 ? accent : graphite)
  }
  if(!a.fine){
    for(const sign of [-1,1]){
      const z=sign*(board?.526:.58)
      a.box(cloud,0,.035,z,board?.25:.1,.008,.037,0,0,.25)
      a.box(accent,0,.036,z-sign*.058,board?.25:.1,.009,.04,0,0,.25)
      if(board)a.box(0x303a4d,0,.085,sign*.29,.282,.092,.143,0,0,.089*sign)
    }
  }
  if(a.fine){
    for(const i of [-1,1]){
      a.box(metal,i*.049,.019,0,.004,.008,1.29)
      for (let j=0;j<4;j++) a.box(j===3?cloud:accent,0,.033,i*(.47+.046*j),.082,.003,.025,0,0,.32)
      a.box(ink,0,.067,i*.146,.105,.07,.091,.012)
      a.box(metal,0,.098,i*.146,.09,.014,.052)
    }
  }
}

type Kit=ReturnType<typeof outfit>

// Keep the boxers and print on the same rigid panel as the jacket. This gives
// the waistband a continuous silhouette as the two knees move independently.
function floralBoxers(a:Parts,color:number){
  const width=.247,depth=.174
  const contour=[[0,-.194],[.53,-.19],[.89,-.168],[1,-.141],[1,-.036],[.98,-.013],[0,-.013]]
  const body=new T.LatheGeometry(contour.map(([r,y])=>new T.Vector2(r,y)),32).scale(width,1,depth)
  a.add(body,color)
  a.cloth(ink,[[-.214,0],[-.21,.203,.142],[-.175,.246,.174],[-.15,.249,.178]],.024)
  a.cloth(cloud,[[-.021,.25,.179],[.012,.24,.175]])
  a.cloth(ink,[[-.019,.251,.18],[-.011,.249,.179]])
  // Wrap the five-petal prints around the elliptical fabric instead of placing
  // flat patches on it. Both colours are merged into the existing torso draw.
  for(const centre of [false,true]){
    const vertices:number[]=[],indices:number[]=[]
    const count=centre?10:30,offset=centre?.006:.004
    for(let i=0;i<10;i++){
      const angle=i*Math.PI/5
      const y=i%2?-.092:-.098
      const arc=Math.hypot(width*Math.sin(angle),depth*Math.cos(angle))*1.25
      const vertex=(u:number,v:number)=>vertices.push((width+offset)*Math.cos(u),v,(depth+offset)*Math.sin(u))
      const start=vertices.length/3
      vertex(angle,y)
      for(let j=0;j<count;j++){
        const t=j*2*Math.PI/count
        const r=centre?.017:.043+.021*Math.cos(5*t+i)
        vertex(angle+r*Math.cos(t)/arc,y+r*Math.sin(t))
        indices.push(start,start+1+(j+1)%count,start+1+j)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.setIndex(indices)
    g.computeVertexNormals()
    a.add(g,centre?0xffae13:cloud)
  }
}

function guestJacket(a:Parts, kit:Kit, street:boolean){
  const {base,panel,accent,cut,pack}=kit.jacket
  const edge=street?.01:cut==='parka'?-.166:-.11
  const puff=cut==='quilt'
  const yoke=cut==='race'||cut==='yoke'
  const hem=cut==='anorak'||street?panel:base
  a.cloth(hem,[[edge-.009,0],[edge,.237,.166],[edge+.024,.245,.178],[.055,.214,.16]],.05)
  a.cloth(ink,[[edge,.242,.175],[edge+.012,.245,.18]])
  const band=puff?[[.124,.237,.188],[.193,.217,.159],[.269,.241,.182],[.33,.225,.158]]:
    [[.114,.207,.148],[.217,.208,.151],[.322,.224,.16]]
  a.cloth(base,[[.04,.219,.162],...band,[.397,.242,.165],[.449,.246,.159]],.067)
  a.cloth(yoke?panel:base,[[.407,.247,.168],[.493,.257,.16],[.545,.225,.147],[.59,.135,.13],[.605,0]],.04)
  a.cloth(yoke?accent:panel,[[.39,.246,.167],[.411,.25,.169]])
  a.oval(base,0,.509,.117,.188,.118,.122,.39)
  a.oval(panel,0,.574,.117,.155,.066,.099,.38)
  a.oval(ink,0,.562,0,.143,.084,.134)
  a.rod(ink,V(0,.543,0),V(0,.72,0),.108,.104)
  a.rod(graphite,V(0,edge,-.174),V(0,.113,-.148),.008)
  a.rod(graphite,V(0,.113,-.148),V(0,.49,-.169),.008)
  for(const side of [-1,1]){
    a.rod(panel,V(.191*side,.068,-.081),V(.135*side,.228,-.132),.009)
    a.rod(accent,V(.135*side,.228,-.132),V(.137*side,.189,-.134),.005)
  }
  if(street){
    floralBoxers(a,kit.boxers)
    a.cloth(cloud,[[.032,.22,.163],[.049,.225,.164]])
    a.box(metal,.134,edge,.144,.029,.024,.017)
    a.rod(accent,V(-.096,.209,.156),V(-.01,.342,.169),.016)
    a.rod(accent,V(-.01,.342,.169),V(.087,.209,.156),.016)
    a.box(cloud,0,.183,.165,.193,.017,.014)
    for(const side of [-1,1])a.rod(ink,V(.078*side,.523,-.167),V(.093*side,.311,-.18),.007)
  }else if(pack){
    for(const side of [-1,1]){
      a.rod(graphite,V(.165*side,.532,.07),V(.103*side,.209,.201),.03)
      a.rod(ink,V(.197*side,.096,.057),V(.086*side,.173,.207),.021)
      a.rod(ink,V(.162*side,.52,-.073),V(.185*side,.13,-.078),.024)
      a.box(accent,.087*side,.217,.285,.013,.054,.014)
    }
    a.oval(0x192030,0,.32,.184,.166,.219,.09)
    a.oval(0x344960,0,.313,.227,.144,.181,.062)
    a.box(0x091929,0,.291,.29,.203,.018,.012)
    a.box(accent,0,.373,.286,.061,.024,.012)
  }else{
    a.box(accent,-.085,.423,.168,.058,.019,.011)
    a.box(cloud,-.085,.401,.168,.048,.006,.008)
  }
}

// A strapped plush turtle: the same silhouette is sized down for the knee pads.
function turtle(a:Parts,knee=false){
  const green=0x7ad04a,rim=0xf7dd86,leaf=0x22945e
  a.oval(rim,0,0,0,.188,.22,.08)
  a.oval(leaf,0,0,.061,.17,.199,.091)
  a.oval(0x6dc640,0,0,.143,.086,.096,.022)
  a.oval(green,0,.235,0,.089,.084,.09)
  for(const side of [-1,1]){
    a.oval(ink,side*.039,.249,.076,.013,.016,.012)
    a.oval(green,side*.183,.103,-.015,.058,.096,.041,0,0,-side*.9)
    a.oval(green,side*.15,-.147,-.01,.056,.09,.042,0,0,side*.78)
    if(!knee){
      a.oval(0xf19683,.062*side,.217,.069,.014,.01,.006)
      for(const y of [-.068,.068])a.oval(0x6fc536,.111*side,y,.119,.033,.054,.014)
    }
  }
  a.oval(green,0,-.199,0,.027,.048,.033)
  if(knee){
    for(const g of a.parts)g.scale(.55,.54,.5)
  }else{
    for(const side of [-1,1]) a.rod(graphite,V(.12*side,.092,-.04),V(.259*side,.176,-.211),.026)
  }
}

function streetHelmet(a:Parts){
  // Origin at the buckle, hanging below the side seam rather than on the head.
  a.box(metal,0,0,0,.04,.039,.028)
  a.rod(graphite,V(0,0,0),V(-.045,.014,-.076),.012)
  for(const sign of [-1,1]){
    a.rod(ink,V(0,0,0),V(.052,-.164,.109*sign),.011)
    a.oval(graphite,.054,-.201,.11*sign,.054,.056,.026)
  }
  a.oval(0x182539,.08,-.224,0,.141,.123,.147)
  a.oval(0x344864,.086,-.239,0,.141,.114,.149)
  a.rod(ink,V(.085,-.212,0),V(.085,-.184,0),.148,.135,14)
  a.box(cloud,.234,-.204,0,.012,.021,.077)
  for(const sign of [-1,1])a.oval(ink,.195,-.276,.046*sign,.015,.018,.027)
}

function guestHead(a:Parts,kit:Kit,street:boolean) {
  const {helmet,helmetId}=kit
  const face=[0xc78257,0xefbc96,0x995537,0xe3a07c][helmetId%4]
  const rim=helmetId%2?0x334c78:0xdee9f4
  a.oval(0x191f2e,0,-.028,-.012,.138,.18,.133)
  a.oval(face,0,-.04,-.087,.127,.133,.087)
  a.oval(0x1e3041,0,-.113,-.059,.132,.095,.123)
  a.oval(face,0,-.054,-.176,.024,.032,.022)
  if(street) {
    a.oval(0x34251d,0,.012,.029,.151,.16,.146)
    a.cloth(helmet,[[.02,.157,.174],[.109,.162,.174],[.182,.162,.176],[.237,.15,.148],[.271,.079,.09],[.284,0]],.127)
    a.cloth(helmet,[[.041,.168,.174],[.091,.176,.181],[.136,.165,.182]],.08)
    for(let j=0;j<18;j++){
      const x=Math.sin(j*Math.PI/9)*.164,z=Math.cos(j*Math.PI/9)*.179
      a.rod(helmet,V(x,.051,z),V(x*.984,.159,z*.982),.009)
    }
    a.cloth(rim,[[.039,.169,.186],[.061,.17,.188]])
    a.box(ink,0,.08,.182,.063,.044,.011)
    for(const side of [-1,1])a.oval(0x402c26,.139*side,-.038,.025,.024,.106,.071)
  }else{
    a.oval(helmet,0,.058,0,.165,.168,.19,-.126)
    a.cloth(rim,[[.016,.169,.197],[.066,.172,.2]])
    a.box(graphite,0,.041,.197,.052,.086,.012)
    a.box(metal,0,.053,.206,.042,.009,.005)
    for(const side of [-1,1]){
      a.oval(graphite,.14*side,-.047,.002,.033,.073,.074)
      a.box(cloud,.075*side,.038,.174,.032,.014,.009,0,0,.43*side)
      a.oval(ink,.064*side,.208,.024,.016,.014,.063)
    }
  }
  a.oval(ink,0,.015,-.144,.163,.084,.091,.2)
  a.oval(helmetId%2?0x00acfa:0xff8327,0,.021,-.157,.159,.072,.088,.2)
  a.oval(helmetId%2?0x98eefc:0xffec68,0,.047,-.18,.148,.024,.063,.25)
}

const farCache=new Map<string,T.BufferGeometry>()

export type Pose = {
  technique?:Technique; turn:number; time:number; slide:number; air:number; fall:number; spin:number; crouch:number; trick?:number
}
export function attach(m:T.Mesh, a:T.Vector3, b:T.Vector3) {
  m.position.copy(a)
  const dir = b.clone().sub(a)
  m.scale.y = dir.length()
  m.quaternion.setFromUnitVectors(axis,dir.normalize())
}
// Two-link inverse kinematics. Project the preferred knee or elbow direction
// onto the circle where both limb segments can meet at their resting lengths.
function hinge(a:T.Vector3,b:T.Vector3,upper:number,lower:number,bend:T.Vector3){
  const line=b.clone().sub(a)
  const length=Math.max(line.length(),1e-6)
  line.divideScalar(length)
  const along=(length*length+upper*upper-lower*lower)/(2*length)
  const radius=Math.sqrt(Math.max(0,upper*upper-along*along))
  bend.addScaledVector(line,-bend.dot(line)).setLength(radius)
  return bend.addScaledVector(line,along).add(a)
}
export class Skier {
  root = new T.Group()
  rig = new T.Group()
  readonly chest:T.Mesh
  readonly head:T.Mesh
  readonly feet:T.Mesh[]=[]
  readonly thighs:T.Mesh[]=[]
  readonly shins:T.Mesh[]=[]
  readonly forearms:T.Mesh[]=[]
  readonly arms:T.Mesh[]=[]
  readonly hands:T.Mesh[]=[]
  readonly poles:T.Mesh[]=[]
  readonly blades:T.Mesh[]=[]
  readonly clothing:Kit
  readonly street:boolean
  readonly waistHelmet?:T.Mesh
  readonly protector?:T.Mesh
  readonly kneePads:T.Mesh[]=[]
  private rise:number
  private shoulders:number
  constructor(public board:boolean, kit:number, public hero=false, style?:Style) {
    const outfitData=this.clothing=outfit(kit)
    const street=this.street=board&&style==='平花'
    const pads=board&&(style==='新手推坡'||style==='落叶飘')&&outfitData.pads
    const jacket=outfitData.jacket
    const coat=hero?0xff4812:jacket.base
    const pants=hero?0x242d40:outfitData.pants.base
    const helmet=hero?0x151e2c:outfitData.helmet
    const accent=hero?0xff4808:coat
    this.rise=hero?0:outfitData.rise
    this.shoulders=hero?1:outfitData.frame*(street?1.29:jacket.width)
    const piece = (name:string, draw:(a:Parts)=>void, material:T.Material=shell) => {
      // Shared rigid parts are keyed by their actual garment, never the complete outfit.
      let key=name
      if(hero)key='hero-'+name
      else if(name==='helmet')key+=outfitData.helmetId+'-'+street
      else if(name==='thigh'||name==='shin')key+=outfitData.pantId+'-'+street
      else if(name==='board')key+=outfitData.jacketId+'-'+board
      else if(name==='chest')key+=outfitData.jacketId+'-'+street
      else if(name==='upper'||name==='lower'||name==='pole')key+=outfitData.jacketId
      let g=cache.get(key)
      if(!g) {
        const a=new Parts(hero)
        draw(a)
        g=a.build(key)
      }
      const m=new T.Mesh(g,material)
      m.name=name
      m.castShadow = true
      m.receiveShadow = hero
      if(!hero){
        if(name==='chest')m.scale.set(this.shoulders,1,street?1.21:1)
        if(name==='upper'||name==='lower')m.scale.x=m.scale.z=street?1.4:.917*jacket.width
        if(name==='thigh'||name==='shin')m.scale.x=m.scale.z=street?1.62:outfitData.pants.width
        if(name==='helmet')m.scale.setScalar(.832)
      }
      this.rig.add(m)
      return m
    }
    this.root.add(this.rig)
    this.chest=piece('chest',a=>{
      if(!hero)return guestJacket(a,outfitData,street)
      a.cloth(coat,[[-.139,0],[-.129,.234,.168,.012],[-.1,.247,.19,.012],[-.056,.237,.174,.013],[.013,.239,.179,.008],
        [.044,.213,.157],[.082,.216,.152],[.12,.197,.15],[.22,.204,.154],[.36,.241,.164],
        [.48,.256,.151],[.53,.233,.143],[.584,.16,.125],[.593,.04]],.062)
      a.oval(coat,0,.551,.057,.206,.104,.147,.24)
      a.oval(ink,0,.568,0,.159,.08,.142)
      a.rod(ink,V(0,.56,0),V(0,.705,0),.114,.11)
      // Yoke, two shoulder straps and a structured avalanche pack.
      a.cloth(0xcd2709,[[-.133,.232,.173,.014],[-.124,.243,.186,.013],[-.108,.249,.191,.012]],.04)
      for (const s of [-1,1]) {
        a.oval(0xe63309,.15*s,.5,.028,.137,.101,.14)
        a.box(ink,.174*s,.407,.103,.058,.355,.065,.023,-.17,0,.08*s)
        a.rod(graphite,V(.21*s,.143,.038),V(.097*s,.208,.22),.027)
        a.box(0x35415a,.204*s,.158,.042,.032,.061,.071,.008)
      }
      a.box(0x111724,0,.32,.165,.339,.448,.151,.065)
      a.box(0x374359,0,.337,.199,.313,.427,.134,.061)
      a.box(0x212b3e,0,.31,.23,.279,.342,.101,.045)
      a.box(0x283649,0,.385,.248,.255,.156,.079,.033)
      for (const s of [-1,1]) {
        a.box(ink,.115*s,.266,.273,.021,.233,.016,.005)
        a.box(0x617184,.117*s,.223,.283,.029,.032,.014,.003)
        a.box(0xf76220,.116*s,.182,.284,.013,.036,.013)
        a.box(metal,.133*s,.408,.273,.012,.047,.009,.004)
      }
      for(const s of [-1,1]){
        a.box(0x0c1723,.147*s,.347,.251,.012,.277,.012,.005)
        a.box(0xa5b7c5,.148*s,.381,.267,.014,.022,.013,.003)
        a.box(0xff571c,.147*s,.353,.27,.01,.046,.008,.002)
        a.box(0x0e1724,.075*s,.217,.287,.009,.177,.012,.002,0,0,s*.77)
        a.box(0x707c88,.117*s,.221,.297,.037,.008,.006)
        a.box(0xb4c1c9,.114*s,.439,.275,.014,.038,.015,.004,0,0,-s*.47)
        for(let j=0;j<7;j++)a.box(0x58677c,s*.093,.304+j*.018,.29,.004,.008,.005)
      }
      a.box(0x131c2c,0,.304,.285,.221,.009,.009,.003)
      a.box(0x637687,0,.301,.288,.07,.009,.008,.002)
      a.box(0x0d1621,0,.186,.286,.049,.03,.02,.004)
      a.box(0xe85a22,0,.188,.298,.028,.012,.007)
      a.box(ink,0,.537,.177,.122,.065,.035,.012)
      a.box(0x080f1c,0,.275,.278,.21,.016,.008)
      a.box(cloud,-.024,.389,.29,.012,.071,.004,0,0,0,-.56)
      a.box(cloud,.015,.389,.29,.012,.071,.004,0,0,0,.56)
      a.box(cloud,.047,.38,.29,.01,.05,.004,0,0,0,.56)
      a.oval(0xff5014,0,.56,.074,.204,.085,.144)
      a.oval(0x9b200c,0,.602,.079,.167,.056,.112)
    })
    this.head=piece('helmet',a=>{
      if(!hero)return guestHead(a,outfitData,street)
      a.oval(ink,0,-.036,-.016,.14,.172,.144)
      a.oval(helmet,0,.055,0,.168,.166,.193,-.13)
      a.oval(ink,0,.015,-.144,.163,.084,.091,.2)
      a.oval(kit%2?0x00acfa:0xff8327,0,.021,-.157,.159,.072,.088,.2)
      a.oval(kit%2?0x98eefc:0xffec68,0,.047,-.18,.148,.024,.063,.25)
      a.oval(0x080e1b,0,.04,-.18,.158,.078,.054,.15)
      a.oval(0xff5721,0,.043,-.182,.151,.063,.059,.14)
      a.oval(0xffc34a,0,.065,-.197,.142,.034,.041)
      a.cloth(0x080f1a,[[.003,.166,.197],[.076,.17,.198]])
      a.cloth(0x8a9bab,[[.017,.169,.199],[.022,.17,.2]])
      a.cloth(0x364660,[[.059,.171,.199],[.065,.172,.2]])
      a.cloth(0x202e42,[[.073,.168,.198],[.082,.166,.197]])
      a.box(0xe4edf2,0,.119,.171,.058,.014,.008,.003,-.42)
      a.box(graphite,0,.05,.198,.053,.095,.014,.007,-.14)
      a.box(metal,0,.066,.21,.04,.011,.004)
      for (const s of [-1,1]) {
        a.oval(ink,.135*s,-.037,.005,.031,.076,.086)
        a.box(0xf1f6ff,.167*s,.043,0,.009,.04,.091,.004,.28)
        for(let j=0;j<3;j++) a.oval(0x050912,s*(.036+j*.031),.207-j*.012,.016,.01,.013,.066,.01)
        a.oval(0x0b1324,s*.085,.144,.129,.024,.011,.023)
        a.oval(0x3a4a63,s*.099,.134,.124,.026,.006,.024)
        a.box(cloud,s*.067,.044,.184,.016,.024,.006,.001,0,s*.37,-.31)
        a.box(cloud,s*.089,.044,.172,.009,.024,.006,.001,0,s*.55,-.31)
      }
    },street?shell:gloss)

    if(street){
      this.waistHelmet=piece('waist-helmet',streetHelmet,gloss)
      this.chest.add(this.waistHelmet)
      this.waistHelmet.position.set(.192,.012,.132)
      this.waistHelmet.scale.set(.84,1,.87)
    }
    if(pads){
      this.protector=piece('turtle',a=>turtle(a),paint)
      this.chest.add(this.protector)
      this.protector.position.set(0,-.088,.216)
      this.protector.rotation.x=.31
    }
    for(const side of [-1,1]){
      if (!board || side===-1) this.blades.push(piece('board',a=>ski(a,board,accent),paint))
      this.feet.push(piece('boot',a=>{
        a.box(ink,0,.11,-.024,.134,.127,.321,.033)
        a.box(graphite,0,.19,.012,.142,.205,.158,.024,-.18)
        a.box(metal,0,.066,-.012,.142,.026,.33)
        if(hero){
          for(let j=0;j<3;j++){
            a.box(j===2?accent:0x4b5d73,0,.126+j*.05,-.022,.153,.027,.15,.008,-.26)
            a.box(cloud,.066,.13+j*.05,-.067,.035,.016,.061)
          }
        }
      },paint))
      this.thighs.push(piece('thigh',a=>{
        const leg=outfitData.pants
        if(street){
          // Local y runs from hip (0) to knee (1). Tuck the top under the
          // continuous shorts to keep the joint covered when the rider tumbles.
          a.cloth(ink,[[.04,0],[.24,.077],[.29,.108],[.35,.12],[.39,.123]])
          a.cloth(leg.trim,[[.31,.117],[.356,.124]])
          a.cloth(pants,[[.365,.119],[.47,.133],[.59,.126],[.65,.14],[.74,.129],[.85,.149],[.98,.131],[1.08,.13],[1.17,0]],.13)
          return
        }
        a.cloth(pants,[[-.18,0],[-.125,.092,.104],[0,.104,.128],[.22,.11,.12],[.43,.124,.137],
          [.66,.109,.124],[.76,.115,.123],[.88,.104,.117],[1,.108,.104],[1.1,.092],[1.15,0]],.08)
        if(!hero&&(leg.cut==='cargo'||leg.cut==='bib')){
          for(const sign of [-1,1]){
            a.box(leg.trim,sign*.114,.506,0,.036,.28,.156)
            a.box(pants,sign*.128,.547,0,.029,.206,.143)
          }
        }
      }))
      this.shins.push(piece('shin',a=>{
        if(street){
          // Alternating folds stack the wide cuffs over the boot tops.
          a.cloth(pants,[[-.18,0],[-.11,.116],[.04,.133],[.24,.122],[.44,.143],[.59,.123],
            [.71,.146],[.78,.127],[.86,.153],[.94,.128],[1.03,.149],[1.09,.128],[1.11,0]],.15)
          a.cloth(outfitData.pants.trim,[[1.06,.145],[1.108,.136],[1.114,.106]])
          return
        }
        a.cloth(pants,[[-.156,0],[-.084,.094,.098],[.02,.107,.116],[.15,.111,.121],[.27,.104,.114],
          [.46,.092,.109],[.57,.104,.116],[.64,.1,.103],[.74,.098,.103],[.79,.107,.104],[.83,.094,.093],[.875,.095,.096],[.886,0]],.115)
        if(hero){
          a.rod(0x111c2a,V(0,.71,0),V(0,.88,0),.11,.103)
          a.rod(0x586376,V(0,.74,0),V(0,.752,0),.111,.111)
          a.rod(0xf85419,V(0,.79,0),V(0,.803,0),.109,.109)
        }
        if(!hero){
          const leg=outfitData.pants
          if(leg.cut==='reinforced'||leg.cut==='race')a.rod(leg.trim,V(0,.087,0),V(0,.29,0),.117,.114,9)
          a.rod(leg.trim,V(0,.74,0),V(0,.86,0),.111,.108,9)
        }
        a.rod(ink,V(0,.81,0),V(0,.89,0),.096,.093)
      }))
      if(pads){
        const pad=piece('knee-turtle',a=>{
          turtle(a,true)
          for(const g of a.parts)g.rotateZ(Math.PI).translate(0,.018,.114)
          for(const y of [.035,.213])a.rod(ink,V(0,y,0),V(0,y+.06,0),.125,.124,10)
        },paint)
        this.kneePads.push(pad)
        this.shins.at(-1)!.add(pad)
      }
      this.arms.push(piece('upper',a=>{
        a.cloth(coat,[[-.24,0],[-.2,.08],[-.07,.108],[.105,.121],[.22,.116],[.46,.1],[.65,.099],[.79,.091],[.9,.104],[.97,.091],[1.1,.087],[1.18,0]],.086)
        if(!hero) {
          a.rod(jacket.panel,V(0,.399,0),V(0,.608,0),.11,.106,10)
          a.rod(jacket.accent,V(0,.608,0),V(0,.657,0),.108,.106,10)
        }
        if(hero) {
          a.rod(ink,V(0,.45,0),V(0,.596,0),.108,.108,24)
          a.rod(0xf5feff,V(0,.611,0),V(0,.645,0),.107,.107,24)

        }
      }))
      this.forearms.push(piece('lower',a=>{
        a.cloth(coat,[[-.216,0],[-.15,.069],[0,.1],[.19,.104],[.32,.091],[.54,.086],[.67,.092],[.73,.084],[.85,.082],[.91,.075],[.936,0]],.092)
        if(hero){
          a.rod(0xbd290d,V(0,.728,0),V(0,.781,0),.091,.089)
          a.rod(0xf77538,V(0,.753,0),V(0,.766,0),.092,.092)
        }
        a.rod(graphite,V(0,.785,0),V(0,.964,0),.087,.077)
      }))
      this.hands.push(piece('hand',a=>{
        a.oval(ink,0,0,0,.072,.096,.073)
        if(hero) {
          a.oval(graphite,.024,0,.042,.057,.077,.054)
          a.box(0xb5c3cc,0,.017,.082,.058,.018,.013)
        }
      }))
      if(!board) this.poles.push(piece('pole',a=>{
        a.rod(graphite,V(0,-.093,0),V(0,.12,0),.021,.019)
        a.rod(metal,V(0,.115,0),V(0,1,0),.011,.006)
        a.rod(ink,V(0,.14,0),V(0,.486,0),.0125,.01)
        a.rod(accent,V(0,.4,0),V(0,.466,0),.013,.012)
        a.rod(ink,V(0,.916,0),V(0,.928,0),.048,.044)
        a.rod(ink,V(0,.955,0),V(0,1,0),.009,.006)
      },paint))
    }
  }
  pose({turn,time,slide,air,fall,spin,crouch,technique,trick=0}:Pose) {
    const wedge=technique?.wedge??0
    const stance=technique?.stance??1.05
    const spread=technique?.spread??.18
    const reach=technique?.arms??0
    const counter=technique?.counter??0
    const board=this.board, lift=clamp(air,0,1)
    const twist=this.hero&&!board?trick*lift:0,coil=Math.abs(twist)
    turn*=1-coil
    const f = clamp(fall*2.25,0,1)
    const tuck = crouch*.132 + lift*.236
    const wave = .021*Math.sin(time*6.4)
    const hip = V(turn*.302 + slide*.21+(board?.055:0), .887+this.rise-tuck-.08*Math.abs(turn)-slide*.44+wave, (board?.018:.127)+.21*slide+.085*tuck)
    const shoulder = V(0,.457,0)
    this.rig.rotation.set(f*1.57, f*spin*2.25, Math.sin(f*Math.PI)*spin*.9, 'YXZ')
    this.rig.position.set(0,f*.21,f*.59)
    this.chest.position.copy(hip)
    // Spot the landing with the head leading the shoulders and skis.
    this.chest.rotation.set((board?-.244:-.505)-.22*crouch+.52*slide+.08*lift,(board?stance:.19*turn-twist*.38)+counter,-turn*.32-slide*.56,board?'ZYX':'ZXY')
    if(this.waistHelmet){
      const swing=Math.sin(time*4.6)
      this.waistHelmet.rotation.set(.21*swing+.48*lift,.4*swing,.34+.23*turn+.32*lift)
    }
    const onBody=(local:T.Vector3) => local.applyQuaternion(this.chest.quaternion).add(hip)
    this.head.position.copy(onBody(V(0,.748,-.041)))
    this.head.rotation.set(-.105-.11*crouch,board?stance*.35+counter*.35:.32*turn+counter*.29-twist*.72,-turn*.24-slide*.27,'ZXY')
    if(board) {
      this.blades[0].position.y=.003+.05*Math.abs(turn)
      this.blades[0].rotation.z=-turn*.397
    }
    for(let i=0;i<2;i++){
      const sign=i*2-1
      const stride = turn*sign
      const foot = V(board?0:sign*(.204+lift*.058+.06*slide+.122*wedge), board?this.blades[0].position.y:f*(i*.45+.035)+lift*(.08+i*.14),board?-sign*.283:stride*.135+sign*.092*slide)
      this.feet[i].position.copy(foot)
      this.feet[i].rotation.set(0,board ? stance+spread*sign : (.032+wedge*.251)*sign,0,'ZXY')
      if(!board){
        this.blades[i].position.copy(foot)
        this.blades[i].rotation.set(lift*.15+f*(sign*.68+.41),(.04+wedge*.251)*sign+f*sign*.55+slide*.69+lift*.31*sign,-turn*.29-lift*.27*sign)
      }
      const thigh=hip.clone().add(board?V(.035*sign,0,-.114*sign):V(.101*sign,0,0))
      const knee = V(foot.x*.82+turn*.205-(board?.224:0)+.115*slide ,.505+this.rise*.56-.12*lift-.075*stride-.225*slide-.068*crouch+wave*.6,
        (board?foot.z*.82-.053:foot.z*.48-.155)-.114*lift-.06*crouch+.023*slide)
      const ankle=V(0,.16,0)
      if(coil){
        // Lift the inside ski above the other as the tips cross.
        const inside=sign*Math.sign(twist),blade=this.blades[i]
        foot.lerp(V(sign*.17,.14+inside*.085,.11+inside*.063),coil)
        blade.position.copy(foot)
        blade.quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(.19+inside*.06,.53*sign,-.13*sign)),coil)
        this.feet[i].position.copy(foot)
        this.feet[i].quaternion.slerp(blade.quaternion,coil)
        ankle.applyQuaternion(this.feet[i].quaternion)
        knee.lerp(hinge(thigh,ankle.clone().add(foot),.412,.36,V(sign*.36,0,-1)),coil)
      }
      attach(this.thighs[i],thigh,knee)
      attach(this.shins[i],knee,ankle.add(foot))
      if(this.kneePads[i]){
        const shin=this.shins[i],pad=this.kneePads[i]
        const forward=V(-1,0,0).applyQuaternion(shin.quaternion.clone().invert())
        pad.rotation.y=Math.atan2(forward.x,forward.z)
        pad.scale.y=.94/shin.scale.y
      }
      const top=onBody(shoulder.clone().add(V(sign*.216*this.shoulders,.01,0)))
      const swing=Math.sin(time*3.1+sign)*.034
      const elbow=top.clone().add(V(sign*(.209+.12*lift+.08*slide+.061*reach),-.264+.15*lift+.17*reach+stride*.084+f*.23,swing+.034*sign+.084))
      const hand=elbow.clone().add(V(sign*(.138+.21*lift+.12*slide+Math.max(0,-stride)*.137),-.132+.21*lift+.093*reach+stride*.07+.14*f,-.215+.127*lift+.21*slide))
      if(coil){
        const offset=V(sign*.1,-.1,-.41).applyQuaternion(this.chest.quaternion)
        hand.lerp(offset.add(top),coil)
        elbow.lerp(hinge(top,hand,.325,.31,V(sign,-.75,.25)),coil)
      }else if(board) {
        elbow.x-=sign*.077
        elbow.z-=sign*.122
        hand.x-=sign*.178
        hand.x+=turn*.122
        hand.y-=Math.abs(turn)*Math.max(0,Math.abs(turn)-.65)*.54
        hand.z-=sign*.214
        hand.y+=.12
      }
      attach(this.arms[i],top,elbow)
      attach(this.forearms[i],elbow,hand)
      this.hands[i].position.copy(hand)
      if(!board){
        const end=hand.clone().add(V(sign*(.48+.27*lift),-.73+.25*lift+slide*.44,1.085-.131*stride))
        end.y=Math.max(.024,end.y)
        attach(this.poles[i],hand,end)
      }
    }
    if(board && technique?.carve)this.carvePose(technique.carve)
  }
  private carvePose(carve:number){
    const depth=Math.abs(carve),side=Math.sign(carve)
    // The toes point towards local -X. On the heel edge sit behind the
    // bindings, flex the knees and fold the upper body towards the nose.
    const heel=side>0
    const blend=T.MathUtils.smoothstep(depth,0,.35)
    const mix=(a:number,b:number)=>T.MathUtils.lerp(a,b,depth)
    // Roll around the lower edge. The bindings and boot soles share that plane.
    const blade=this.blades[0],hip=this.chest.position
    const height=hip.y-blade.position.y-.16
    blade.rotation.z=mix(blade.rotation.z,-side*1.24)
    blade.position.y=T.MathUtils.lerp(blade.position.y,.16*Math.abs(Math.sin(blade.rotation.z)),blend)
    const bootAngle=blade.rotation.z*blend
    const ankle=V(-.16*Math.sin(bootAngle),blade.position.y+.16*Math.cos(bootAngle),0)
    // Sweep the pelvis around the ankles instead of shrinking the legs in the turn.
    const angle=mix(Math.atan2(hip.x,height),side*(heel?1.45:1.34))
    const reach=mix(Math.hypot(hip.x,height),(heel?.61:.68)+this.rise*.85)
    hip.set(ankle.x+reach*Math.sin(angle),ankle.y+reach*Math.cos(angle),mix(hip.z,heel?.12:.055))
    const target=new T.Quaternion().setFromEuler(heel
      ? new T.Euler(-.73,.83,-1.03,'ZXY')
      : new T.Euler(-.46,.94,1.29,'ZXY'))
    this.chest.quaternion.slerp(target,depth)
    this.head.position.set(0,.748,-.041).applyQuaternion(this.chest.quaternion).add(hip)
    this.head.quaternion.slerp(target.setFromEuler(new T.Euler(heel?-.22:-.12,.27,-side*(heel?.6:.83),'ZXY')),depth)
    for(let i=0;i<2;i++){
      const sign=i*2-1
      const foot=this.feet[i]
      foot.position.y=blade.position.y
      foot.rotation.z=bootAngle
      const boot=ankle.clone().setZ(foot.position.z)
      const thigh=V(.035*sign,0,-.114*sign).applyQuaternion(blade.quaternion).add(hip)
      const bend=V(-1,0,-sign*.92).applyQuaternion(blade.quaternion)
      const knee=this.shins[i].position
      knee.addScaledVector(thigh,.5).addScaledVector(this.thighs[i].position,-.5)
      knee.lerp(hinge(thigh,boot,.417+this.rise*.5,.361+this.rise*.4,bend),blend)
      attach(this.thighs[i],thigh,knee)
      attach(this.shins[i],knee,boot)

      // Drag just the inside glove on the snow. Spread the free arm for balance.
      const top=V(sign*.216*this.shoulders,.467,0).applyQuaternion(this.chest.quaternion).add(hip)
      const offset=sign===side ? V(side*.338,Math.max(.094-top.y,-.34),-sign*.377)
        : V(-side*.265,.368,-sign*.39)
      const hand=this.hands[i].position.sub(this.arms[i].position).lerp(offset,depth).add(top)
      // Bend the outside elbow away from the wrist's path as the arm rises.
      const pole=sign===side?V(-side*.76,-.47,-sign*.63):V(-side*.65,-.9,.95)
      const elbow=this.forearms[i].position.sub(this.arms[i].position).add(top)
      elbow.lerp(hinge(top,hand,.32,.30,pole),blend)
      attach(this.arms[i],top,elbow)
      attach(this.forearms[i],elbow,hand)
    }
  }
  // A distant rider needs only a single mesh, without building the articulated rig.
  static distant(board:boolean,kit:number,style:Style) {
    const {jacket,boxers,pants,helmet,rise}=outfit(kit)
    const street=board&&style==='平花'
    const key=[jacket.base,pants.base,helmet,board,street].join('-')
    let g=farCache.get(key)
    if(!g){
      const a=new Parts(false)
      a.rod(jacket.base,V(0,street?.84:.76,.09),V(.04,1.34,-.14),.226,.245,7)
      if(street)a.rod(boxers,V(0,.694,.041),V(0,.85,.08),.245,.23,8)
      a.rod(helmet,V(.04,1.337,-.17),V(.04,1.636,-.184),.14,.128,7)
      if(board)a.box(graphite,0,.034,0,.298,.041,1.64)
      const width=street?1.7:1
      for(const sign of [-1,1]){
        const ankle=board?V(0,.078,sign*.29):V(sign*.208,.078,0)
        if(!board)a.box(graphite,ankle.x,.026,0,.101,.036,1.84)
        const knee=V(ankle.x-.038,.452,ankle.z-.114)
        a.rod(pants.base,ankle,knee,.106*width,.121*width,6)
        const hip=V(sign*.112,.829,.041)
        if(street){
          const waist=hip.clone().lerp(knee,.3)
          a.rod(pants.base,knee,waist,.121*width,.132*width,6)
        }else a.rod(pants.base,knee,hip,.121,.116,6)
        const hand=V(sign*.471,.855,-.177)
        a.rod(jacket.base,V(sign*.169,1.253,-.107),hand,.102,.081,6)
        if(!board)a.rod(ink,hand,V(sign*.69,.074,.64),.011)
      }
      g=a.build()
      if(farCache.size>=64){
        const id=farCache.keys().next().value!
        farCache.get(id)!.dispose()
        farCache.delete(id)
      }
      farCache.set(key,g)
    }
    const mesh=new T.Mesh(g,fabric)
    mesh.scale.y=1+rise*.58
    return mesh
  }
}
