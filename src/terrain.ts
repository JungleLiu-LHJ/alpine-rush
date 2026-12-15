import * as T from 'three'
import {center,clamp} from './game'
import {profile} from './range'
import type {Route} from './route'
import {snowAt} from './snow'

export const span=44
const shoulders=Array.from({length:35},(_,i)=>13+Math.pow(i/34,1.58)*58)
// Keep the same lateral samples and end rows at both resolutions to avoid cracks.
const strip=[...shoulders.slice().reverse().map(x=>-x),...Array.from({length:103},(_,i)=>i*.25-12.75),...shoulders]
const columns=strip.length,indicesPerRow=(columns-1)*6
const indices=new Uint16Array(span*4*indicesPerRow)
for(let row=0,k=0;row<span*4;row++){
  for(let j=0;j<columns-1;j++){
    const p=row*columns+j
    indices[k++]=p
    indices[k++]=p+1
    indices[k++]=p+columns+1
    indices[k++]=p+columns+1
    indices[k++]=p+columns
    indices[k++]=p
  }
}

const bare={height:0,loose:0,ice:0,cord:0}
class Grid extends T.BufferGeometry {
  private nextRow=0
  constructor(readonly density:1|4){
    super()
    const rows=span*density
    // Share the read-only index data, with independently disposable GPU buffers.
    this.setIndex(new T.BufferAttribute(indices.subarray(0,rows*indicesPerRow),1))
    for(const key of ['position','color','terrain','uv']){
      const size=key==='uv'?2:3
      this.setAttribute(key,new T.BufferAttribute(new Float32Array((rows+1)*columns*size),size))
    }
  }

  build(start:number,route:Route,budget=Infinity){
    const {position,color,uv,terrain}=this.attributes
    const rows=span*this.density+1
    const end=Math.min(this.nextRow+budget,rows)
    for(;this.nextRow<end;this.nextRow++){
      const offset=this.nextRow/this.density,s=start+offset
      const width=route.width(s),island=route.island(s),altitude=route.level(s),mid=center(s)
      const left=profile(route,s,-1),right=profile(route,s,1)
      for(let j=0;j<columns;j++){
        const p=this.nextRow*columns+j,x=strip[j],d=Math.abs(x)-width
        const edge=clamp((d+.1)/7,0,1)
        const {height,loose,ice,cord}=Math.abs(x)>12?bare:snowAt(x,s,route)
        const bankHeight=(x<0?left:right)(d)
        const y=altitude+bankHeight+Math.max(0,island-Math.abs(x))*.45+height+
          edge*.32*Math.sin(s*.67+x)*Math.sin(s*.22+x*1.12)
        const lum=1-edge*.15-.035*Math.sin(x*2.2+s*.04)*Math.sin(x*1.3+s*.18)
        const tint=loose*(.15+.095*Math.sin(x*21.1+s*13.72))
        position.setXYZ(p,mid+x,y,-offset)
        terrain.setXYZ(p,ice*(1-edge),cord*(1-edge),bankHeight)
        uv.setXY(p,x/8.25,s/8.25)
        color.setXYZ(p,lum*.94-tint,lum*.986-tint*.65,1.03-tint*.29)
      }
    }
    if(this.nextRow<rows)return false
    this.computeVertexNormals()
    return true
  }
}

export class Piste extends T.Mesh<Grid,T.MeshLambertMaterial> {
  private refining?:Grid
  constructor(private start:number,private route:Route,s:number,material:T.MeshLambertMaterial){
    super(new Grid(start-s<=span?4:1),material)
    this.geometry.build(start,route)
    this.receiveShadow=true
  }

  update(s:number){
    const ahead=this.start-s
    // At up to 3 m per frame, twelve slices finish before this tile is in the foreground.
    if(this.geometry.density===1 && ahead<=80){
      const fine=this.refining??=new Grid(4)
      if(fine.build(this.start,this.route,16)){
        this.geometry.dispose()
        this.geometry=fine
        this.refining=undefined
      }
    }
    // Indices run downhill. Omit complete rows well behind the trailing camera.
    const rows=clamp(Math.floor((-ahead-14)*this.geometry.density),0,span*this.geometry.density)
    const skipped=rows*indicesPerRow
    this.geometry.setDrawRange(skipped,this.geometry.index!.count-skipped)
  }

  dispose(){
    this.refining?.dispose()
    this.refining=undefined
    this.geometry.dispose()
  }
}
