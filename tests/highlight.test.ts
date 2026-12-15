import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Highlight,fps} from '../src/highlight'
import {center,type Impact} from '../src/game'
import {Tumble} from '../src/tumble'
import {Skier} from '../src/models'

const impact=():Impact=>({kind:'sweep',x:center(40),s:40,force:1,forward:14,launch:2,side:1,vx:2})

test('the farthest landing wins even if a closer hit lands later or overlaps it',()=>{
  const h=new Highlight<number>()
  let n=0
  function advance(frames:number){
    for(let i=0;i<frames;i++)h.sample(1/fps,true,false,()=>n++)
  }
  advance(24)
  const first=impact(),best=impact(),last=impact()
  h.hit(first)
  advance(3)
  h.hit(best)
  advance(4)
  Object.assign(best.flight!,{distance:12,landed:true})
  advance(1)
  Object.assign(first.flight!,{distance:3,landed:true})
  advance(10)
  h.hit(last)
  Object.assign(last.flight!,{distance:5,landed:true})
  advance(10)
  assert.equal(h.best?.flight,best.flight)
  assert.ok(h.best!.frames[0].image<27)
  assert.ok(h.best!.frames[h.best!.cover].image>=27)
  assert.ok(h.best!.frames.length<40)
})

test('a crash during a highlight completes the last clip without using the crash itself',()=>{
  const h=new Highlight<number>()
  h.sample(.08,false,false,()=>assert.fail('no continuous recording'))
  assert.equal(Boolean(h.best),false)
  const hit=impact()
  h.hit(hit)
  h.sample(.08,false,false,()=>1)
  h.sample(.01,false,true,()=>2)
  assert.deepEqual(h.best?.frames.map(f=>f.image),[1,2])
})

test('fixed-step landing distance excludes the slide after contact',()=>{
  function landing(count:number){
    const hit=impact()
    new Highlight().hit(hit)
    const skier=new Skier(false,2)
    skier.pose({time:0,turn:0,slide:0,air:0,fall:0,spin:1,crouch:.35})
    const body=new Tumble(skier,hit)
    for(let i=1;i<=count;i++)body.advance(i/count)
    assert.ok(hit.flight!.landed)
    const distance=hit.flight!.distance
    assert.ok(distance>0)
    body.advance(2)
    assert.equal(hit.flight!.distance,distance)
    return distance
  }
  assert.equal(landing(1),landing(60))
})
