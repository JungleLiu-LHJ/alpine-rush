import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3} from 'three'
import {ChildBoarder} from '../src/child'
import {Run, neutral, type Rider} from '../src/game'
import {styleMotion, speedAt} from '../src/disciplines'
import {maybeFall} from '../src/mistakes'

const dt=1/120
test('children fill about one in ten eligible slots and stay at least 100 m apart',()=>{
  let children=0,eligible=0
  for(let seed=0;seed<20;seed++){
    const run=new Run(seed)
    assert.ok(!run.riders.some(r=>r.child))
    run.start()
    let last=0
    // Sample new traffic at the lookahead boundary without playing the intervening sections.
    for(let s=0;s<1800;s+=60){
      run.riders=[]
      Object.assign(run.p,{s,x:4,speed:18})
      run.step(dt,neutral())
      assert.equal(run.phase,'running')
      for(const r of run.riders){
        if(r.s>=250 && r.s-last>=100 && r.behavior==='cruise')eligible++
        if(!r.child)continue
        children++
        assert.ok(r.s>=250 && r.s-last>=100)
        last=r.s
        assert.equal(r.behavior,'cruise')
        assert.equal(r.style,'新手推坡')
        assert.equal(r.board,true)
        assert.ok(r.width<.3)
        for(let angle=0;angle<Math.PI*2;angle+=.2){
          r.phase=angle
          const m=styleMotion(r)
          assert.ok(Math.abs(m.yaw+Math.PI/2)<.13)
          assert.ok(speedAt(r)>.8 && speedAt(r)<2)
          assert.equal(m.lift,0)
        }
      }
    }
  }
  assert.ok(children/eligible>.075 && children/eligible<.125)
})

test('children keep gliding through contact without alerts, falls or scoring',()=>{
  for(const action of ['straight','slide','jump','landing']){
    const run=new Run(109)
    run.start()
    const child:Rider={...run.riders[0],child:true,board:true,style:'新手推坡',
      s:1,base:0,x:0,width:.23,phase:0,speed:1.4,cruise:1.4}
    run.riders=[child]
    assert.equal(run.slideCue(),false)
    if(action==='slide')run.slide()
    if(action==='jump'||action==='landing')Object.assign(run.p,{flight:.25,h:1.1,vy:action==='jump'?1:-1})
    run.feedback=e=>assert.fail('unexpected feedback '+e.type)
    for(let i=0;i<25;i++)run.step(dt,neutral())
    assert.ok(run.p.s>child.s && child.s>1)
    assert.equal(child.alert,0)
    assert.equal(child.fall,0)
    assert.equal(child.impact,undefined)
    assert.equal(run.phase,'running')
    assert.deepEqual([run.score,run.hits,run.combo],[0,0,0])
    child.s=64
    child.phase=.12*2*Math.PI
    assert.equal(maybeFall(child,50,dt,()=>0,run.route),false)
  }
})

test('short legs and mittens stay inside the board silhouette while balancing',()=>{
  for(let kit=0;kit<3;kit++){
    const child=new ChildBoarder(kit)
    child.pose(.8,.44)
    const bounds=new Box3().setFromObject(child.root,true)
    assert.ok(bounds.max.y>1 && bounds.max.y<1.32)
    assert.ok(bounds.max.x-bounds.min.x>1 && bounds.max.z-bounds.min.z<.65)
    const board=new Box3().setFromObject(child.root.getObjectByName('board')!,true)
    const legs=new Box3().setFromObject(child.root.getObjectByName('legs')!,true)
    assert.ok(legs.max.y<.46 && legs.min.y<board.max.y)
    const arms=child.root.getObjectsByProperty('name','arm')
    assert.equal(arms.length,2)
    for(const phase of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
      child.pose(phase,.44+.2*Math.sin(phase))
      child.root.updateMatrixWorld()
      for(const arm of arms){
        const hand=new Box3().setFromObject(arm,true)
        assert.ok(hand.min.x>board.min.x+.05 && hand.max.x<board.max.x-.05)
      }
    }
  }
})
