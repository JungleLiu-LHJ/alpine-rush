import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../src/game'
import {styleMotion} from '../src/disciplines'
import {Skier,V} from '../src/models'
import {makeKit} from '../src/wardrobe'

const rider={...new Run(5).riders[0],board:true,style:'贴地刻滑' as const}
function pose(skier:Skier,bank:number){
  const technique=styleMotion({...rider,phase:-Math.asin(bank)})
  skier.pose({technique,turn:technique.lean,crouch:technique.crouch,time:1,slide:0,air:0,fall:0,spin:1})
}

test('a laid-out carve keeps the downhill edge, inside glove and both bindings in contact',()=>{
  for(const kit of [0,makeKit(55),makeKit(112)])for(const side of [-1,1]){
    const skier=new Skier(true,kit)
    pose(skier,side)
    const board=skier.blades[0],vertices=board.geometry.attributes.position
    let low=Infinity
    const point=V()
    for(let i=0;i<vertices.count;i++){
      point.fromBufferAttribute(vertices,i).applyQuaternion(board.quaternion).add(board.position)
      low=Math.min(low,point.y)
    }
    assert.ok(Math.abs(low)<.006 && board.rotation.z*side < -1)
    const up=V(0,1,0).applyQuaternion(board.quaternion)
    for(const foot of skier.feet){
      assert.ok(V(0,1,0).applyQuaternion(foot.quaternion).distanceTo(up)<1e-6)
      assert.ok(Math.abs(foot.position.clone().sub(board.position).dot(up))<1e-6)
    }
    const glove=skier.hands[side>0?1:0],free=skier.hands[side>0?0:1]
    assert.ok(glove.position.y>.08 && glove.position.y<.11 && free.position.y>.7)
    assert.ok(skier.chest.position.y<.4 && skier.head.position.y<.62)
    assert.ok(side*skier.head.position.x>(side>0?1.1:1.3))
    const hand=glove.position
    assert.ok(Math.abs(hand.x-(side>0?1.37:-1.65))<.12)
    assert.ok(Math.abs(hand.z-(side>0?-.68:.38))<.08)
    for(const limb of [...skier.thighs,...skier.shins,...skier.arms,...skier.forearms]){
      assert.ok(limb.scale.y>.27 && limb.scale.y<.48)
    }
  }
})

test('heel-side turns sit lower and hinge further forward at the hips than toe-side turns',()=>{
  const skier=new Skier(true,makeKit(11))
  const measure=(side:number)=>{
    pose(skier,side)
    const ankle=V(0,.16,0).applyQuaternion(skier.blades[0].quaternion).add(skier.blades[0].position)
    const hip=skier.chest.position
    const bend=hip.clone().sub(ankle).angleTo(skier.head.position.clone().sub(hip))
    return {height:hip.y,bend}
  }
  const heel=measure(1),toe=measure(-1)
  assert.ok(heel.height<toe.height-.05)
  assert.ok(toe.bend>.45 && heel.bend>toe.bend+.35)
})

test('changing edges is continuous and releases both boots back to their neutral stance',()=>{
  const skier=new Skier(true,makeKit(11))
  const joints=[skier.head,skier.chest,...skier.shins,...skier.hands,...skier.forearms]
  pose(skier,0)
  const neutral=skier.feet.map(foot=>foot.quaternion.clone())
  pose(skier,-1)
  for(let i=-99;i<=100;i++){
    const previous=joints.map(j=>j.position.clone())
    pose(skier,i/100)
    joints.forEach((joint,k)=>assert.ok(joint.position.distanceTo(previous[k])<.08))
  }
  pose(skier,0)
  skier.feet.forEach((foot,i)=>assert.ok(foot.quaternion.angleTo(neutral[i])<1e-6))
})
