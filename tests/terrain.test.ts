import {test} from 'node:test'
import assert from 'node:assert/strict'
import {MeshLambertMaterial} from 'three'
import {Route} from '../src/route'
import {Piste,span} from '../src/terrain'

const material=new MeshLambertMaterial()
const route=new Route(27)

test('near and far snow have matching edges through the fork and mountain banks',()=>{
  const near=new Piste(3*span,route,3*span,material)
  const far=new Piste(4*span,route,0,material)
  const a=near.geometry.attributes,b=far.geometry.attributes
  const columns=b.position.count/(span+1)
  assert.equal(a.position.count,columns*(span*4+1))
  assert.equal(near.geometry.index!.count,far.geometry.index!.count*4)
  for(let j=0;j<columns;j++){
    const i=a.position.count-columns+j
    assert.equal(a.position.getX(i),b.position.getX(j))
    assert.equal(a.position.getY(i),b.position.getY(j))
    assert.equal(a.position.getZ(i),b.position.getZ(j)-span)
    for(const key of ['uv','color','terrain']){
      for(let k=0;k<a[key].itemSize;k++)assert.equal(a[key].getComponent(i,k),b[key].getComponent(j,k))
    }
  }
  near.dispose()
  far.dispose()
})

test('detail is built over several frames and switched atomically before the skier arrives',()=>{
  const start=5*span
  const piste=new Piste(start,route,0,material)
  const coarse=piste.geometry
  let disposed=0
  coarse.addEventListener('dispose',()=>disposed++)
  piste.update(start-80)
  assert.equal(piste.geometry,coarse)
  assert.equal(disposed,0)
  for(let ahead=77;ahead>=44;ahead-=3)piste.update(start-ahead)
  assert.notEqual(piste.geometry,coarse)
  assert.equal(disposed,1)
  const immediate=new Piste(start,route,start,material)
  for(const key of ['position','uv','terrain','color','normal']){
    const actual=piste.geometry.attributes[key].array,expected=immediate.geometry.attributes[key].array
    assert.equal(actual.length,expected.length)
    assert.ok(actual.every((v,i)=>v===expected[i]),key)
  }
  const fine=piste.geometry
  fine.addEventListener('dispose',()=>disposed++)
  piste.update(start+span)
  assert.ok(fine.drawRange.start>0 && fine.drawRange.count>0)
  assert.equal(fine.drawRange.start+fine.drawRange.count,fine.index!.count)
  piste.update(start+span+16)
  assert.equal(fine.drawRange.count,0)
  piste.dispose()
  assert.equal(disposed,2)
  immediate.dispose()
})
