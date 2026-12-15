import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Run,neutral} from '../src/game'
import {Skier} from '../src/models'
import {tiltSteer} from '../src/tilt'
import {AirSpin} from '../src/tricks'

const dt=1/120
test('small corrections, alternating taps and short drops do not commit a spin',()=>{
  const spin=new AirSpin()
  for(let i=0;i<50;i++)spin.step(tiltSteer(9),dt,3,1,15)
  for(const steer of [-1,1,-1])for(let i=0;i<12;i++)spin.step(steer,dt,3,1,15)
  assert.equal(spin.direction,0)
  spin.reset()
  for(let i=0;i<20;i++)spin.step(1,dt,-1,.4,15)
  assert.equal(spin.direction,0)
})

test('holding either direction on takeoff or in midair spins once and lands on the travel line',()=>{
  for(const side of [-1,1])for(const delay of [0,48]){
    const run=new Run(11)
    run.riders=[]
    run.start()
    run.jump()
    let angle=0
    for(let i=0;i<150 && run.p.flight;i++){
      const steer=i<delay?0:side*(delay?tiltSteer(12):1)
      run.step(dt,{...neutral(),steer})
      if(!run.p.flight)break
      if(i<delay+14)assert.equal(run.spin.direction,0)
      else assert.equal(run.spin.direction,side)
      const next=run.spin.angle*side
      assert.ok(next>=angle && next-angle<.27)
      angle=next
    }
    assert.equal(angle,2*Math.PI)
    assert.equal(run.p.flight,0)
    assert.equal(run.spin.direction,0)
    assert.equal(run.spin.angle,0)
    assert.equal(run.phase,'running')
    assert.ok(run.p.x*side>0 && run.p.skid<.2)
  }
})

test('a ramp spin keeps its direction through steering changes and a stomp rebound',()=>{
  const run=new Run(11)
  run.start()
  run.riders=run.riders.filter(r=>r.behavior==='landing' && r.link===22)
  Object.assign(run.p,{s:12,x:6.45,speed:18})
  for(let i=0;i<100&&!run.p.flight;i++)run.step(dt,neutral())
  assert.ok(run.p.ramp)
  for(let i=0;i<26;i++)run.step(dt,{...neutral(),steer:-1})
  for(let i=0;i<120 && !run.hits;i++){
    run.step(dt,{...neutral(),steer:1})
    assert.equal(run.spin.direction,-1)
  }
  assert.equal(run.riders[0].impact?.kind,'stomp')
  assert.ok(run.p.vx>0 && run.p.vy>0)
  for(let i=0;i<160 && run.p.flight;i++){
    run.step(dt,{...neutral(),steer:1})
    if(run.p.flight)assert.equal(run.spin.angle,-2*Math.PI)
  }
  assert.equal(run.phase,'running')
  assert.equal(run.p.flight,0)
  assert.equal(run.spin.direction,0)
})

test('in the tucked pose the head leads the turn and the inside ski crosses above the outside ski',()=>{
  const skier=new Skier(false,7,true)
  for(const side of [-1,1]){
    skier.pose({trick:side,turn:side,slide:0,air:1,fall:0,spin:1,crouch:.35,time:1})
    const inside=side===1?1:0
    assert.ok(skier.head.rotation.y*side<skier.chest.rotation.y*side && skier.chest.rotation.y*side<0)
    assert.ok(skier.blades[inside].position.y>skier.blades[1-inside].position.y+.1)
    skier.feet.forEach((foot,i)=>{
      assert.ok(foot.position.equals(skier.blades[i].position))
      assert.ok(foot.quaternion.angleTo(skier.blades[i].quaternion)<1e-6)
    })
    for(const limb of [...skier.thighs,...skier.shins,...skier.arms,...skier.forearms]){
      assert.ok(limb.scale.y>.28 && limb.scale.y<.45)
    }
  }
})
