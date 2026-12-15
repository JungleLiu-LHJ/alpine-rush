import { test } from 'node:test'
import assert from 'node:assert/strict'
import { impulse,neutral,Run,type Feedback } from '../src/game'
import { Skier } from '../src/models'
import { Tumble } from '../src/tumble'
import { Route,ZONE } from '../src/route'
import { setting,profile } from '../src/range'
import {roll,tiltSteer} from '../src/tilt'

test('first blood is unique per run, chain refreshes up to and including five seconds',()=>{
  const g=new Run(83)
  g.start()
  const calls:string[]=[]
  const original=g.riders[2]
  g.feedback=(e:Feedback)=>{if(e.type==='hit')calls.push(e.call)}
  for(const delta of [0,5,4.9,3,1,5.01,3]){
    const r={...original,s:g.p.s+.63,x:g.p.x,base:g.p.x,width:0,behavior:'cruise' as const,fall:0,impact:undefined}
    g.riders=[r]
    g.p.slide=.6
    g.since=delta-1/120
    g.step(1/120,neutral())
  }
  assert.deepEqual(calls,['First Blood','Double Kill','Triple Kill','Ultra Kill','Rampage','','Double Kill'])
  assert.equal(g.score,1800)
})
test('direction rotates with screen, rejects drift and clamps hard tilts',()=>{
  assert.equal(tiltSteer(roll(.1,2,0)),0)
  assert.equal(tiltSteer(roll(1,22,0)),1)
  assert.equal(tiltSteer(roll(1,22,180)),-1)
  assert.equal(tiltSteer(roll(-24,0,90)),-1)
  assert.equal(tiltSteer(roll(-24,0,270)),1)
})
test('terrain varies by seed, stays continuous, includes all biomes and two viable lines at forks',()=>{
  const r=new Route(891),r2=new Route(628)
  const forms=new Set(),difference=new Set()
  for(let k=1;k<50;k++){
    const s=k*ZONE
    assert.ok(Math.abs(r.level(s-.001)-r.level(s+.001))<.003)
    assert.ok(Math.abs(r.slope(s-.001)-r.slope(s+.001))<.001)
    assert.ok(Math.abs(profile(r,s,-1)(18)-profile(r,s-.001,-1)(18))<.1)
    forms.add(setting(r,s))
    difference.add(r.difficulty(s)-r2.difficulty(s))
  }
  assert.equal(forms.size,5)
  assert.ok(difference.size>=2)
  const at=191
  assert.ok(r.island(at)>2)
  assert.ok(r.width(at)-r.island(at)>7)
  assert.equal(r.surface(-6,at).cord,1)
  assert.equal(r.surface(6,at).ice,1)
  assert.ok(r.slope(330)<-.4)
  assert.ok(r.width(330)<8.1)
})
test('faster sweeps lift both skis higher, heavy stomps produce a stronger sideways rebound',()=>{
  function model(kind:'sweep'|'stomp',speed:number){
    const skier=new Skier(false,2)
    skier.pose({turn:0,time:1,slide:0,air:0,fall:0,spin:1,crouch:0})
    const params=impulse(speed,speed-5,speed*.29,.07,kind==='sweep',kind==='stomp')
    const body=new Tumble(skier,{kind,side:1,x:0,s:5,vx:1+params.force*1.1,forward:speed*.69,...params})
    let apex=0
    for(let i=0;i<=168;i++){
      body.advance(i/120)
      apex=Math.max(apex,Math.min(...skier.feet.map(f=>f.position.y-body.floor(f.position))))
    }
    return {apex,drift:body.centre.x}
  }
  for(const kind of ['sweep','stomp'] as const) {
    const slow=model(kind,8),fast=model(kind,22)
    assert.ok(fast.apex>slow.apex+.35)
    assert.ok(fast.drift>slow.drift+.7)
  }
})
