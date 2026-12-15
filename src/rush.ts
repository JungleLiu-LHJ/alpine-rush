import * as T from 'three'
import { BOOST_TIME, clamp } from './game'

// Tapered streaks in camera space. Keep the sight line and the skier clear,
// even on a portrait screen. All streaks share one draw call.
export class RushLines {
  private material=new T.MeshBasicMaterial({
    transparent:true,vertexColors:true,depthTest:false,depthWrite:false,
    fog:false,side:T.DoubleSide,forceSinglePass:true,
  })
  private positions=new T.BufferAttribute(new Float32Array(72*3*3),3).setUsage(T.DynamicDrawUsage)
  private mesh=new T.Mesh(new T.BufferGeometry(),this.material)
  constructor(camera:T.PerspectiveCamera){
    const colors:number[]=[]
    for(let i=0;i<72;i++){
      const c=new T.Color(i%5 ? 0xffffff : 0xdeff34)
      for(const a of [0,.15,.95])colors.push(c.r,c.g,c.b,a)
    }
    this.mesh.geometry.setAttribute('position',this.positions)
    this.mesh.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4))
    this.mesh.frustumCulled=this.mesh.visible=false
    this.mesh.renderOrder=10
    camera.add(this.mesh)
  }
  update(camera:T.PerspectiveCamera,remaining:number){
    this.mesh.visible=remaining>0
    if(!remaining)return
    const t=BOOST_TIME-remaining
    const y=Math.tan(camera.fov*Math.PI/360),x=y*camera.aspect
    this.material.opacity=.88*clamp(Math.min(t*6,remaining*3),0,1)
    for(let i=0;i<72;i++){
      const a=i*2.4,dx=Math.cos(a),dy=Math.sin(a)
      const edge=1/Math.max(Math.abs(dx),Math.abs(dy))
      const u=(i*.618+t*(1.7+i%7*.18))%1
      const near=edge*(.39+u*.85),far=near+edge*(.12+i%6*.036)
      const w=.0016+(i%4)*.001
      this.positions.setXYZ(i*3,x*dx*near,y*(dy*near+.09),-1)
      this.positions.setXYZ(i*3+1,x*(dx*far-dy*w),y*(dy*far+dx*w+.09),-1)
      this.positions.setXYZ(i*3+2,x*(dx*far+dy*w),y*(dy*far-dx*w+.09),-1)
    }
    this.positions.needsUpdate=true
  }
}
