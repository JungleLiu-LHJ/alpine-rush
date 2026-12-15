import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Color,InterleavedBufferAttribute,Texture} from 'three'
import {Powder} from '../src/effects'
import {Run} from '../src/game'
import {Skier} from '../src/models'
import {makeKit,outfit} from '../src/wardrobe'

test('distant riders share geometry by outfit and silhouette without a joint hierarchy',()=>{
  const kit=makeKit(55)
  const regular=Skier.distant(true,kit,'正常滑行')
  const carving=Skier.distant(true,kit,'走刃')
  const butter=Skier.distant(true,kit,'平花')
  assert.equal(regular.children.length,0)
  assert.equal(regular.scale.y,1+outfit(kit).rise*.58)
  assert.equal(regular.geometry,carving.geometry)
  assert.notEqual(regular.geometry,butter.geometry)
  assert.notEqual(regular.geometry,Skier.distant(false,kit,'平行式').geometry)
  const torso=new Skier(true,kit,false,'平花').chest
  const sample=new Color(),fabric=outfit(kit).boxers
  for(const model of [torso,butter]){
    const {color,position}=model.geometry.attributes
    let matches=0
    for(let i=0;i<color.count;i++){
      const y=position.getY(i)
      const inBand=model===torso?y<-.02 && y>-.17:y>.68 && y<.86
      if(inBand && sample.fromBufferAttribute(color,i).getHex()===fabric)matches++
    }
    assert.ok(matches>0)
  }
})

test('powder uploads only living points and clears the range after expiry and reset',()=>{
  const dust=new Powder(new Texture()),run=new Run(4)
  const geo=dust.mesh.geometry
  const position=geo.getAttribute('position')
  assert.ok(position instanceof InterleavedBufferAttribute)
  assert.equal(geo.drawRange.count,0)
  dust.spray(0,-8,0,1,1,5)
  dust.spray(2,0,0,1,1,3)
  dust.update(run,1/60,false)
  assert.equal(geo.drawRange.count,3)
  assert.deepEqual(position.data.updateRanges,[{start:0,count:3*position.data.stride}])
  for(let i=0;i<3;i++)assert.ok(position.getX(i)>2)
  dust.update(run,.6,false)
  assert.equal(geo.drawRange.count,0)
  dust.spray(0,0,0,-1,1,position.count+10)
  dust.update(run,0,false)
  assert.equal(geo.drawRange.count,position.count)
  dust.reset()
  assert.equal(geo.drawRange.count,0)
  assert.deepEqual(position.data.updateRanges,[])
})

test('a stationary player stops spraying, while the title screen retains its plume',()=>{
  const dust=new Powder(new Texture()),run=new Run(5)
  const emit=(speed:number,showcase=false)=>{
    dust.reset()
    run.p.speed=speed
    dust.update(run,1/60,showcase)
    return dust.mesh.geometry.drawRange.count
  }
  assert.equal(emit(0),0)
  assert.ok(emit(0,true)>0)
  assert.ok(emit(3)>0 && emit(3)<emit(8))
})
