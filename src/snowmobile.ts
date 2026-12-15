import * as T from 'three'
import { Parts, V, paint } from './models'

const red=0xe30c24, white=0xf8fcff, dark=0x12192a, rubber=0x090f1b
const steel=0x8792a2, yellow=0xffdc16, glass=0x225070

// +Z points up the slope. The two skis sit ahead of the driven rear track.
function chassis(a:Parts){
  a.box(rubber,0,.192,-.61,.54,.365,1.73,.15)
  for(let i=0;i<14;i++)a.box(dark,0,.042,-1.36+i*.112,.59,.066,.055)
  a.box(dark,0,.414,-.23,.81,.18,2.53,.065)
  a.box(red,0,.534,-.94,.88,.12,1.05,.035)
  a.box(rubber,0,.66,-.49,.57,.232,1.32,.092)
  a.box(dark,0,.813,-1.16,.91,.47,.54,.055)
  a.box(red,0,1.03,-1.16,.95,.108,.59,.035)
  for(const side of [-1,1]){
    for(const z of [-1.26,-.99,-.72,-.45,-.18]){
      a.rod(steel,V(side*.258,.194,z),V(side*.283,.194,z),.112)
      a.rod(rubber,V(side*.283,.194,z),V(side*.29,.194,z),.073)
    }
    a.box(steel,side*.39,.367,-.18,.19,.069,1.32,.017)
    a.box(yellow,side*.459,.815,-1.16,.018,.076,.54)
    const x=side*.59
    a.box(rubber,x,.052,.89,.18,.081,1.32,.036)
    a.box(rubber,x,.13,1.635,.175,.075,.31,.028,-.58)
    a.rod(red,V(x,.085,1.24),V(x,.226,1.72),.033)
    a.rod(red,V(x,.226,1.72),V(x,.254,1.59),.032)
    a.rod(red,V(x,.254,1.59),V(x,.082,1.3),.029)
    const axle=V(x,.156,.877)
    a.rod(steel,V(x,.073,.88),axle,.052)
    for(const z of [.38,1.09])a.rod(dark,V(side*.22,.405,z),axle,.039)
    const top=V(side*.34,.695,.75)
    a.rod(steel,axle,top,.027)
    for(let j=2;j<9;j++)a.rod(j%2?rubber:yellow,axle.clone().lerp(top,j/10),axle.clone().lerp(top,(j+1)/10),.048)
  }
  // Angular hood with white shoulders, paired headlights and a tubular bumper.
  a.cloth(red,[[.391,0,0,.687],[.4,.385,.593,.687],[.64,.557,.67,.69],
    [.85,.505,.61,.658],[1.055,.348,.39,.475],[1.06,0,0,.475]])
  a.box(dark,0,.557,1.292,.656,.235,.141,.054)
  for(let j=-2;j<=2;j++)a.box(steel,j*.106,.556,1.364,.022,.148,.018)
  a.rod(dark,V(-.38,.427,1.389),V(.38,.427,1.389),.038)
  for(const side of [-1,1]){
    a.rod(dark,V(side*.38,.427,1.389),V(side*.475,.5,.85),.038)
    a.box(white,side*.466,.771,.656,.179,.199,.895,.049,.14,side*-.055)
    a.box(dark,side*.313,.762,1.184,.333,.178,.107,.032,0,side*.46,side*.19)
    a.box(yellow,side*.313,.708,1.218,.298,.035,.104,.015,0,side*.46,side*.19)
    a.box(dark,side*.486,.635,.618,.169,.138,.711,.032,.1)
    a.box(yellow,side*.548,.782,.68,.033,.035,.59,.008,.14,side*-.055)
  }
  a.box(red,0,.882,1.185,.354,.353,.112,.035,-.51)
  a.box(white,0,.908,1.245,.235,.079,.016,0,-.51)
  a.box(white,0,.908,1.245,.079,.235,.016,0,-.51)
  a.box(dark,0,1.133,.46,.786,.433,.093,.045,-.53)
  a.box(glass,0,1.151,.504,.744,.375,.055,.026,-.53)
  a.box(0x8edfff,0,1.298,.446,.665,.021,.016,0,-.53)
  a.rod(dark,V(.389,.96,-1.175),V(.389,2.153,-1.175),.024)
  a.rod(dark,V(.389,2.12,-1.175),V(.389,2.175,-1.175),.115)
}

function driver(a:Parts){
  a.rod(dark,V(0,.888,.234),V(0,1.158,.079),.043)
  a.rod(dark,V(-.49,1.153,.079),V(.49,1.153,.079),.027)
  a.rod(red,V(0,.81,-.457),V(0,1.443,-.23),.24,.283)
  a.rod(white,V(0,1.094,-.356),V(0,1.18,-.328),.273,.278)
  a.oval(dark,0,1.478,-.208,.191,.135,.187)
  a.oval(white,0,1.691,-.131,.204,.218,.228)
  a.oval(dark,0,1.65,-.055,.204,.179,.208)
  a.oval(0x1166ad,0,1.689,-.003,.192,.102,.174)
  a.oval(0x74efff,0,1.726,.015,.167,.043,.155)
  a.oval(red,0,1.573,.03,.167,.058,.142)
  a.box(red,0,1.824,.054,.203,.036,.1,.016)
  for(const side of [-1,1]){
    const knee=V(side*.314,.684,-.005)
    a.rod(dark,V(.137*side,.812,-.465),knee,.151,.134)
    a.rod(dark,knee,V(side*.346,.458,-.195),.135,.105)
    a.box(rubber,side*.35,.447,-.135,.203,.134,.366,.043)
    const shoulder=V(side*.216,1.378,-.26),elbow=V(side*.376,1.157,-.202)
    a.oval(red,shoulder.x,shoulder.y,shoulder.z,.146,.14,.139)
    a.rod(red,shoulder,elbow,.14,.104)
    a.rod(white,shoulder.clone().lerp(elbow,.31),shoulder.clone().lerp(elbow,.6),.138,.126)
    a.rod(red,elbow,V(side*.389,1.155,.091),.11,.081)
    a.oval(rubber,side*.389,1.153,.081,.101,.094,.099)
    a.box(red,side*.426,1.151,.165,.22,.136,.086,.037)
  }
}

export class RescueSled {
  root=new T.Group()
  private beacon=new T.MeshBasicMaterial({color:0xff8100})
  private halo:T.Sprite
  constructor(spot:T.Texture){
    const parts=new Parts(true)
    chassis(parts)
    parts.fine=false
    driver(parts)
    const body=new T.Mesh(parts.build(),paint)
    body.castShadow=true
    this.root.add(body)
    const light=new T.Mesh(new T.CylinderGeometry(.083,.101,.145,12),this.beacon)
    light.position.set(.389,2.247,-1.175)
    this.root.add(light)
    this.halo=new T.Sprite(new T.SpriteMaterial({map:spot,color:0xff9e13,depthWrite:false}))
    this.halo.position.copy(light.position)
    this.root.add(this.halo)
    const lamps=new Parts(false)
    for(const side of [-1,1])lamps.box(white,side*.32,.785,1.24,.255,.088,.064,0,0,side*.46,side*.19)
    this.root.add(new T.Mesh(lamps.build(),new T.MeshBasicMaterial({color:0xfffee2})))
  }
  update(clock:number){
    const flash=Math.max(0,Math.sin(clock*14))
    this.beacon.color.setHex(flash>.12?0xfff78e:0xff7200)
    this.halo.scale.setScalar(.42+flash*1.3)
    this.halo.material.opacity=.8*flash
  }
}
