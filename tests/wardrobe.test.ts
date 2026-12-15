import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Color} from 'three'
import {jackets, pants, outfit, makeKit} from '../src/wardrobe'
import {Skier} from '../src/models'

test('all 324 garment combinations are reachable from a seed',()=>{
  const styles=new Set<string>()
  for(let seed=1;seed<=10000;seed++){
    const kit=makeKit(seed)
    const {jacketId,pantId}=outfit(kit)
    assert.equal(kit,makeKit(seed))
    styles.add(jacketId+'-'+pantId)
  }
  assert.equal(jackets.length+pants.length,36)
  assert.equal(styles.size,324)
})

test('beginner turtle protection follows body and both knees',()=>{
  const seed=makeKit(4321,4,true)
  const rider=new Skier(true,seed,false,'落叶飘')
  rider.pose({time:1,turn:-.35,air:0,crouch:.3,slide:0,fall:0,spin:0})
  assert.equal(rider.protector?.parent,rider.chest)
  assert.equal(rider.kneePads.length,2)
  for(const [i,pad] of rider.kneePads.entries())assert.equal(pad.parent,rider.shins[i])
  assert.equal(new Skier(true,makeKit(4321,4,false),false,'落叶飘').protector,undefined)
  assert.equal(new Skier(true,seed,false,'走刃').protector,undefined)
})

test('butter rider has a hanging helmet, baggy legs and knit headwear',()=>{
  const seed=makeKit(55,3)
  const butter=new Skier(true,seed,false,'平花')
  const regular=new Skier(true,seed,false,'正常滑行')
  assert.equal(butter.waistHelmet?.parent,butter.chest)
  assert.ok(butter.shins[0].scale.x>1.2*regular.shins[0].scale.x)
  assert.notEqual(butter.head.geometry,regular.head.geometry)
  assert.equal(regular.waistHelmet,undefined)
  const a=butter.waistHelmet!.rotation.x
  butter.pose({turn:.25,time:.6,slide:0,air:.3,fall:0,spin:1,crouch:.8})
  assert.notEqual(a,butter.waistHelmet!.rotation.x)
})

test('a new pants choice reuses the existing jacket geometry',()=>{
  const a=new Skier(true,makeKit(1,0),false,'正常滑行')
  const b=new Skier(true,makeKit(22,0),false,'正常滑行')
  assert.equal(a.chest.geometry,b.chest.geometry)
  assert.notEqual(a.shins[0].geometry,b.shins[0].geometry)
})

test('butter pants sit below the hips and flower prints wrap a single panel',()=>{
  const a=new Skier(true,makeKit(55,3),false,'平花')
  const b=new Skier(true,makeKit(55,4),false,'平花')
  const regular=new Skier(true,makeKit(55,3),false,'正常滑行')
  assert.equal(a.thighs[0].geometry,b.thighs[0].geometry)
  assert.notEqual(a.thighs[0].geometry,regular.thighs[0].geometry)
  const c=new Color()
  for(const thigh of a.thighs){
    const {position,color}=thigh.geometry.attributes
    let band=Infinity
    for(let i=0;i<position.count;i++){
      if(c.fromBufferAttribute(color,i).getHex()===a.clothing.pants.trim)band=Math.min(band,position.getY(i))
    }
    assert.ok(band>=.28 && band<=.33)
  }
  const {position,color}=a.chest.geometry.attributes
  const panels=new Set<string>()
  for(let i=0;i<position.count;i++){
    if(position.getY(i)>=-.03 || c.fromBufferAttribute(color,i).getHex()!==0xffae13)continue
    const x=position.getX(i),z=position.getZ(i)
    if(Math.abs(x)>.23)panels.add(x>0?'right':'left')
    if(Math.abs(z)>.16)panels.add(z>0?'back':'front')
  }
  assert.equal(panels.size,4)
  assert.equal(a.chest.geometry,new Skier(true,makeKit(22,3),false,'平花').chest.geometry)
})
