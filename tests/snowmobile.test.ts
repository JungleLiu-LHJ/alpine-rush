import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Run, neutral, RAMP_WIDTH, RAMP_LENGTH} from '../src/game'
import {Skier} from '../src/models'
import {Tumble} from '../src/tumble'

const dt=1/120
test('uphill patrols start past 400 m more often and still need a clear route',()=>{
  let count=0
  const lanes=new Set<number>()
  for(let seed=0;seed<512;seed++){
    const run=new Run(seed)
    run.start()
    run.riders=[]
    Object.assign(run.p,{s:399.7,speed:22,x:4})
    run.step(dt,neutral())
    assert.ok(run.p.s<400)
    assert.equal(Boolean(run.snowmobile),false)
    run.riders=[]
    run.step(dt,neutral())
    const sled=run.snowmobile
    if(!sled)continue
    count++
    lanes.add(sled.x)
    assert.ok(run.p.s>400 && sled.s-run.p.s>90)
    assert.ok(sled.speed>=22 && sled.speed<=27)
    for(let s=run.p.s;s<=sled.s;s++){
      assert.ok(Math.abs(sled.x)>run.route.island(s)+.8)
      assert.ok(Math.abs(sled.x)<run.route.width(s)-.8)
    }
    for(const ramp of run.ramps){
      if(ramp.s<run.p.s || ramp.s-RAMP_LENGTH>sled.s)continue
      assert.ok(Math.abs(ramp.x-sled.x)>RAMP_WIDTH/2+.8)
    }
    const start=sled.s
    run.step(dt,neutral())
    assert.ok(sled.s<start)
  }
  assert.deepEqual(lanes,new Set([-4,4]))
  // The 10% roll is followed by a lane check that rejects blocked routes.
  assert.ok(count/512>.05 && count/512<.12)
})

function encounter(){
  const run=new Run(1)
  run.start()
  run.riders=[]
  run.ramps=[]
  Object.assign(run.p,{x:4,s:410,speed:25})
  run.snowmobile={s:412,x:4,speed:26}
  return run
}

test('a snowmobile hit launches the player and ends the run even sliding or jumping',()=>{
  for(const mode of ['straight','slide','jump']){
    const run=encounter()
    if(mode==='slide')run.slide()
    if(mode==='jump')Object.assign(run.p,{h:1.42,flight:.35,vy:1})
    const events:string[]=[]
    run.feedback=e=>events.push(e.type)
    run.step(dt,neutral())
    const hit=run.rescueImpact
    assert.ok(hit && hit.forward<0 && hit.launch && hit.launch>5)
    assert.equal(run.phase,'falling')
    assert.equal(run.cause,'被救援雪地摩托撞飞')
    const distance=run.p.s
    const hero=new Skier(false,7,true)
    hero.pose({turn:0,time:0,slide:mode==='slide'?1:0,air:run.p.flight,fall:0,spin:1,crouch:.3})
    const body=new Tumble(hero,hit,run.p.h,run.route)
    body.advance(.5)
    assert.ok(body.centre.y-body.floor(body.centre)>2)
    for(let i=0;i<270;i++)run.step(dt,neutral())
    body.advance(run.p.fall)
    assert.ok(body.centre.y-body.floor(body.centre)<.9)
    assert.deepEqual(events,['crash'])
    assert.equal(run.phase,'over')
    assert.equal(run.p.s,distance)
    assert.deepEqual([run.score,run.combo,run.hits],[0,0,0])
  }
})

test('a clear pass or a jump above the driver leaves the run intact',()=>{
  for(const high of [true,false]){
    const run=encounter()
    if(high)Object.assign(run.p,{flight:.4,h:3.3,vy:0})
    else run.p.x=2
    for(let i=0;i<40;i++){
      run.riders=[]
      run.step(dt,neutral())
    }
    assert.equal(run.phase,'running')
    assert.equal(run.snowmobile,undefined)
    assert.equal(run.rescueImpact,undefined)
  }
})
