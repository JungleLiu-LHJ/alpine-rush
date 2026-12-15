import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Run,neutral,BOOST_TIME,SLIDE,type Feedback,type Rider} from '../src/game'
import {Skier} from '../src/models'
import {Tumble} from '../src/tumble'

const dt=1/120
function piste(){
  const g=new Run(11)
  const model=g.riders[2]
  g.start()
  g.riders=[]
  g.ramps=[]
  const events:Feedback[]=[]
  g.feedback=e=>events.push(e)
  let id=1000
  function target(extra:Partial<Rider>={}){
    const rider={...model,id:id++,s:g.p.s+.5,x:g.p.x,base:g.p.x,width:0,vx:0,...extra}
    g.riders.push(rider)
    return rider
  }
  return {g,events,target}
}

test('a jump can chain a spin hit into exactly one slide on landing',()=>{
  for(const steer of [-1,1]){
    const {g,events,target}=piste()
    g.jump()
    const turn={...neutral(),steer}
    for(let i=0;i<25;i++)g.step(dt,turn)
    target()
    g.step(dt,turn)
    assert.equal(g.score,300)
    assert.equal(events.find(e=>e.type==='hit')?.title,'转体撞击')
    g.slide()
    g.slide()
    assert.ok(g.p.queuedSlide && !g.p.slide)
    for(let i=0;i<120 && g.p.flight;i++)g.step(dt,turn)
    assert.equal(g.p.slide,SLIDE)
    assert.deepEqual(events.map(e=>e.type),['jump','hit','land','slide'])
    assert.equal(g.p.queuedSlide,false)
    target()
    g.step(dt,neutral())
    assert.equal(g.combo,2)
    assert.equal(g.score,500)
  }
})

test('both nets rebound inward, keep the player on course and avoid repeated damage',()=>{
  for(const side of [-1,1]){
    const {g,events}=piste()
    Object.assign(g.p,{speed:21,x:side*(g.route.width(0)-.01),vx:side*8,edge:side,risk:.89,catchRisk:.88})
    for(let i=0;i<280;i++){
      g.step(dt,{...neutral(),steer:side})
      assert.ok(Math.abs(g.p.x)<=g.route.width(g.p.s))
      if(i===0){
        assert.ok(g.p.vx*side<0 && g.p.speed<21 && g.p.speed>17)
        assert.equal(g.p.risk+g.p.catchRisk,0)
      }
    }
    assert.ok(g.p.speed>10)
    assert.equal(g.phase,'running')
    assert.deepEqual(events.map(e=>e.type),['fence'])
    const x=Math.abs(g.p.x)
    for(let i=0;i<90;i++)g.step(dt,{...neutral(),steer:-side})
    assert.ok(Math.abs(g.p.x)<x-1)
  }
})

test('only the tenth takedown starts a timed rush, with no refresh on further hits',()=>{
  const {g,target,events}=piste()
  g.slide()
  for(let i=1;i<=10;i++){
    const rider=target()
    g.step(dt,neutral())
    assert.equal(g.combo,i)
    assert.equal(g.rushTarget,i>=5 && i<10 ? 10 : 0)
    assert.equal(g.boost,i<10?0:BOOST_TIME)
    assert.equal(rider.impact?.boosted,i===10)
  }
  assert.equal(g.score,4000)
  assert.ok(g.p.speed>=24)
  const hits=events.filter(e=>e.type==='hit')
  assert.deepEqual(hits.slice(4).map(e=>e.call),['Rampage','','','','','Rampage'])
  g.phase='paused'
  g.step(dt,neutral(),2)
  assert.equal(g.boost,BOOST_TIME)
  g.phase='running'
  for(let i=0;i<120;i++)g.step(dt,neutral())
  assert.equal(g.p.slide,0)
  assert.ok(g.p.speed>34)
  const before=g.p.speed
  const targets=[
    target(),target({behavior:'cut',alert:1.8,aim:g.p.x}),
    target({behavior:'brake',alert:1}),target({style:'贴地刻滑',board:true,phase:Math.PI/2}),
    target(),
  ]
  const child=target({child:true})
  g.step(dt,neutral())
  assert.equal(g.hits,15)
  assert.equal(g.combo,15)
  assert.ok(g.p.speed>=before)
  assert.equal(g.phase,'running')
  assert.ok(g.boost<3 && g.boost>2.98)
  assert.equal(child.fall,0)
  for(const r of targets){
    const hit=r.impact
    assert.ok(hit?.boosted && hit.launch && hit.launch>5 && hit.forward>g.p.speed)
    const skier=new Skier(r.board,r.color,false,r.style)
    skier.pose({turn:0,time:0,slide:0,air:0,fall:0,spin:1,crouch:.2,technique:hit.technique})
    const body=new Tumble(skier,hit,0,g.route)
    body.advance(.32)
    assert.ok(body.centre.y-body.floor(body.centre)>1.7)
  }
  // Accelerated wall time also expires the power while the simulated ski motion is slower.
  for(let i=0;i<180;i++){
    g.riders=[]
    g.step(dt,neutral(),dt*2)
  }
  assert.equal(g.boost,0)
  assert.equal(g.hits,15)
  target()
  g.step(dt,neutral())
  assert.equal(g.cause,'正面相撞')
  assert.equal(g.hits,15)
  assert.equal(new Run().boost,0)
})

test('the rush counter pauses, refreshes on a hit and disappears after five idle seconds',()=>{
  const {g,target}=piste()
  g.slide()
  for(let i=0;i<5;i++)target()
  g.step(dt,neutral())
  assert.equal(g.rushTarget,10)
  g.riders=[]
  g.step(dt,neutral(),4.75)
  g.phase='paused'
  g.step(dt,neutral(),6)
  assert.equal(g.since,4.75)
  g.phase='running'
  target()
  g.step(dt,neutral(),.25)
  assert.equal(g.combo,6)
  assert.equal(g.since,0)
  assert.equal(g.rushTarget,10)
  g.step(dt,neutral(),5.01)
  assert.equal(g.rushTarget,0)
  assert.equal(g.combo,0)
  assert.equal(g.hits,6)
  target()
  g.step(dt,neutral())
  assert.equal(g.combo,1)
  assert.equal(g.rushTarget,0)
})

test('a tenth contact must be a valid hit within the combo window',()=>{
  for(const expired of [true,false]){
    const {g,target}=piste()
    g.combo=g.hits=9
    g.since=expired?5.01:1
    target()
    if(expired)g.slide()
    g.step(dt,neutral())
    assert.equal(g.boost,0)
    assert.equal(g.phase,expired?'running':'falling')
    assert.equal(g.combo,expired?1:9)
  }
})

test('a ramp 360 and a landing slide can reach five hits without triggering a rush',()=>{
  const g=new Run(8)
  g.start()
  let spinStomp=false,landingSlide=false,boostedHits=0
  g.feedback=e=>{
    if(e.type==='slide' && g.p.landing)landingSlide=true
    if(e.type!=='hit')return
    if(e.title==='转体踩踏' && g.p.ramp)spinStomp=true
    if(e.impact.boosted)boostedHits++
  }
  for(let frame=0;frame<1200;frame++){
    // Tuck, move left to the second jump, then countersteer after committing to a spin.
    if(frame===261 || frame===630 || frame===975)g.slide()
    const steer=(frame>=440 && frame<495 || frame>=832 && frame<850) ? -1
      : frame>=850 && frame<868 ? 1 : 0
    g.step(dt,{steer,tuck:true,brake:false})
  }
  assert.ok(spinStomp && landingSlide)
  assert.equal(g.combo,5)
  assert.equal(boostedHits,0)
  assert.equal(g.boost,0)
  assert.equal(g.phase,'running')
})

test('a ten-hit rush is reachable on a generated course without moving riders',()=>{
  const g=new Run(13)
  g.start()
  let firstBoost=0
  g.feedback=e=>{
    if(e.type==='hit' && e.impact.boosted && !firstBoost)firstBoost=e.combo
  }
  // Tuck and take the right lane. Allow an extra quarter second per ordinary
  // impact on the combo clock to account for the slowdown in the browser.
  const slides=new Set([263,917,1456,1766,2036,2582,2850])
  const jumps=new Set([1052,1569,2402,3171])
  for(let frame=0;frame<3950;frame++){
    if(slides.has(frame))g.slide()
    if(jumps.has(frame))g.jump()
    const steer=frame>=440 && frame<495 ? 1 : 0
    const slowdown=g.since===0 && !g.boost ? .25 : 0
    g.step(dt,{steer,tuck:true,brake:false},dt+slowdown)
  }
  assert.equal(firstBoost,10)
  assert.ok(g.combo>10 && g.peak>34)
  assert.equal(g.boost,0)
  assert.equal(g.phase,'running')
})

test('a rush survives a patrol, sideways touchdown, steep turns and the fork divider',()=>{
  const {g}=piste()
  g.boost=BOOST_TIME
  Object.assign(g.p,{speed:32,s:159,flight:.7,h:.01,vy:-6,yaw:1.5})
  g.snowmobile={s:160,x:0,speed:24}
  for(let i=0;i<380;i++){
    g.riders=[]
    g.ramps=[]
    g.step(dt,{...neutral(),steer:i<100?0:-1})
    assert.equal(g.phase,'running')
    assert.ok(Math.abs(g.p.x)>=g.route.island(g.p.s))
    assert.ok(Math.abs(g.p.x)<=g.route.width(g.p.s))
    assert.equal(g.rescueImpact,undefined)
  }
  assert.ok(g.p.s>260 && g.p.speed>34)
  assert.equal(g.p.flight,0)
  const normal=piste().g
  Object.assign(normal.p,{s:185,x:0})
  normal.step(dt,neutral())
  assert.equal(normal.cause,'撞上岔路分隔带')
})
