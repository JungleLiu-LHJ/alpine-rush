import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Run,neutral,center,level,slope, type Feedback} from '../src/game'
import {styleData,styleMotion,snowboard,twin} from '../src/disciplines'
import {Skier} from '../src/models'
import {Tumble} from '../src/tumble'
import {contactPatch,snowAt} from '../src/snow'

const dt=1/120
function simulate(frames:number,control:(g:Run,n:number)=>Partial<ReturnType<typeof neutral>>=()=>({}),seed=11){
  const run=new Run(seed)
  const events:Feedback[]=[]
  run.feedback=e=>events.push(e)
  run.start()
  for(let i=0;i<frames;i++)run.step(dt,{...neutral(),...control(run,i)})
  return {run,events}
}
test('straight collision knocks both skiers down and ends a run',()=>{
  const {run,events}=simulate(560)
  assert.equal(run.phase,'over')
  assert.equal(run.cause,'正面相撞')
  assert.equal(run.score,0)
  assert.ok(Object.values(run.hitsByGroup).every(count=>count===0))
  assert.ok(run.riders.some(r=>r.fall&&r.impact?.kind==='crash'))
  assert.equal(events.filter(e=>e.type==='crash').length,1)
})
test('all 15 styles count once in the run breakdown even after riders leave the slope',()=>{
  const run=new Run(11)
  run.start()
  const styles=[...snowboard,...twin]
  run.riders=styles.map((style,id)=>({
    ...run.riders[0],id,style,board:id<snowboard.length,behavior:'cruise',
    x:0,base:0,s:.1,width:0,phase:0,
  }))
  run.slide()
  for(let i=0;i<330;i++)run.step(dt,neutral())
  assert.equal(run.hits,styles.length)
  assert.deepEqual(run.hitsByGroup,{平花佬:1,刻滑佬:4,新手:4,自由式:1,小回转:1,普通滑手:4})
  assert.ok(Object.values(new Run().hitsByGroup).every(count=>count===0))
})
for(const [label,frame,score] of [['下铲',308,100],['腾空撞击',340,200],['踩踏',301,300]] as const){
  test(label+' scores once per rider, including the impact style',()=>{
    for(const seed of [1,1234,891104,231024]){
      const {run,events}=simulate(450,(g,i)=>{
        if(i===frame)score===100?g.slide():g.jump()
        return {}
      },seed)
      assert.equal(run.score,score)
      assert.equal(run.hits,1)
      assert.equal(run.hitsByGroup.新手,1)
      assert.equal(run.phase,'running')
      const hit=events.find(e=>e.type==='hit')
      assert.equal(hit?.impact.style,'犁式')
      assert.ok(hit?.impact.technique?.wedge)
    }
  })
}
test('first jump lip automatically launches and lines up with a moving snowboarder',()=>{
  const {run,events}=simulate(500,(_,i)=>({steer:i<132?1:0}))
  assert.equal(run.score,500)
  assert.deepEqual(events.map(e=>e.type),['launch','hit','land'])
  assert.equal(events.find(e=>e.type==='hit')?.impact.board,true)
  assert.equal(run.p.flight,0)
})
test('a glancing fence contact is playable, while late sideways landings and overload still cause falls',()=>{
  const fence=simulate(500,()=>({steer:.55}))
  assert.ok(fence.events.some(e=>e.type==='fence'))
  assert.equal(fence.run.phase,'running')
  // Steering too late to complete a 360 can still cause a sideways landing.
  assert.equal(simulate(250,(g,i)=>{if(!i)g.jump();return {steer:i>=60?1:0}}).run.cause,'落地时雪板横滑')
  const {run}=simulate(950,(g,i)=>{
    g.riders=[]
    return {steer:Math.floor(i/38)%2?-1:1,tuck:true}
  })
  assert.equal(run.cause,'压刃过猛，重心失衡')
})
test('straight skis build speed gradually, small input jitter is ignored and manual tuck is stronger',()=>{
  const initial=simulate(72).run.p
  const straight=simulate(240).run.p
  const carved=simulate(240,()=>({steer:.28})).run.p
  const tuck=simulate(240,()=>({tuck:true})).run.p
  assert.ok(initial.straight>0 && initial.straight<1)
  assert.equal(straight.straight,1)
  assert.equal(simulate(240,(_,i)=>({steer:i%2?.03:-.03})).run.p.straight,1)
  assert.equal(carved.straight,0)
  assert.ok(straight.speed>carved.speed+1)
  assert.ok(tuck.speed>straight.speed)
  for(const action of ['brake','jump','slide','turn']){
    const {run}=simulate(240,(g,i)=>{
      if(i<220)return {}
      if(action==='jump')g.jump()
      if(action==='slide')g.slide()
      return {steer:action==='turn'?1:0,brake:action==='brake'}
    })
    assert.equal(run.p.straight,0,action)
  }
})
test('the same speed gains more on steep snow and ice, and less in loose snow',()=>{
  function acceleration(grade:number,patch:{ice?:number;cord?:number;loose?:number}={}){
    const g=new Run(7)
    g.start()
    g.route.slope=()=>-grade
    Object.assign(g.p,{speed:13},patch)
    g.step(dt,neutral())
    return (g.p.speed-13)/dt
  }
  const packed=acceleration(.16)
  assert.ok(acceleration(.45)>packed && packed>acceleration(.05))
  const groomed=acceleration(.16,{cord:1})
  assert.ok(acceleration(.16,{ice:1})>groomed && groomed>packed)
  assert.ok(acceleration(.16,{loose:1})<0)
})
test('sweeping slows the skier without a hit, even while tucking on steep ice',()=>{
  for(const ice of [0,1]){
    const g=new Run(31)
    g.start()
    g.riders=[]
    g.route.slope=()=>ice?-.52:-.16
    g.route.surface=()=>({ice,cord:0,rough:1-ice})
    g.p.speed=16
    g.slide()
    while(g.p.slide){
      const speed=g.p.speed
      g.step(dt,{...neutral(),tuck:true})
      if(g.p.slide)assert.ok(g.p.speed<speed)
    }
    assert.ok(g.p.speed<15 && g.p.speed>0)
    assert.equal(g.score,0)
    const after=g.p.speed
    for(let i=0;i<55;i++)g.step(dt,neutral())
    assert.ok(g.p.speed>after)
  }
})
test('a hard low-speed turn stops across the slope and re-centering starts from rest',()=>{
  for(const steer of [-1,1]){
    const {run}=simulate(240,()=>({steer}))
    const p=run.p
    assert.equal(run.phase,'running')
    assert.equal(p.stopped,true)
    assert.ok(p.yaw*steer>1.25)
    assert.equal(p.speed,0)
    assert.equal(p.vx,0)
    const at=[p.s,p.x]
    for(let i=0;i<60;i++)run.step(dt,{...neutral(),steer})
    assert.deepEqual([p.s,p.x],at)
    run.step(dt,neutral())
    assert.equal(p.stopped,false)
    assert.ok(p.speed>0 && p.speed<1)
    for(let i=0;i<90;i++)run.step(dt,neutral())
    assert.ok(p.s>at[0]+1 && p.straight>0)
  }
})
test('a fast turn on gentle snow skids to a stop, even on ice or as the slope steepens',()=>{
  // The partial turns start just before the slope steepens at 62 m.
  for(const [s,steer] of [[0,-1],[0,1],[49,-.8],[49,.8]])for(const ice of [0,1]){
    const g=new Run(11)
    g.start()
    Object.assign(g.p,{s,speed:20})
    g.route.surface=()=>({ice,cord:0,rough:1-ice})
    g.ramps=[]
    const input={...neutral(),steer,tuck:true}
    let skidding=false
    for(let i=0;i<240&&!g.p.stopped;i++){
      g.riders=[]
      g.step(dt,input)
      assert.equal(g.phase,'running',g.cause)
      assert.equal(g.p.catchRisk,0)
      if(g.p.yaw*Math.sign(steer)>1 && g.p.speed>0 && g.p.speed<15)skidding=true
    }
    assert.ok(skidding)
    assert.equal(g.p.stopped,true)
    assert.ok(g.p.yaw*Math.sign(steer)>1.25)
    assert.equal(g.p.speed,0)
    assert.equal(g.p.vx,0)
    g.step(dt,{...neutral(),brake:true})
    assert.equal(g.p.stopped,true)
    g.step(dt,neutral())
    assert.ok(!g.p.stopped && g.p.speed>0)
  }
})
test('a brief fast turn on gentle snow can be released without stopping',()=>{
  const g=new Run(11)
  g.start()
  g.p.speed=20
  for(let i=0;i<150;i++){
    g.riders=[]
    g.step(dt,{...neutral(),steer:i<55?-1:0})
  }
  assert.equal(g.phase,'running')
  assert.ok(g.p.x<-2 && g.p.speed>12)
  assert.equal(g.p.turnHold,0)
  assert.equal(g.p.catchRisk,0)
})
test('on steeper terrain sustained edge pressure catches sooner on ice, easing off the warning recovers',()=>{
  function turn(s:number,release=false){
    const g=new Run(11)
    g.start()
    Object.assign(g.p,{speed:20,s})
    let warnedAt=0
    for(let i=0;i<150 && g.phase==='running';i++){
      g.riders=[]
      g.step(dt,{...neutral(),steer:release&&warnedAt?0:1})
      if(!warnedAt && g.p.catchRisk>.34)warnedAt=g.elapsed
    }
    assert.ok(warnedAt>0 && g.elapsed-warnedAt>.25)
    return g
  }
  const snow=turn(70),ice=turn(97),safe=turn(97,true)
  assert.equal(snow.cause,'高速转弯卡刃')
  assert.equal(ice.cause,'冰面转弯卡刃')
  assert.ok(ice.elapsed<snow.elapsed)
  assert.equal(safe.phase,'running')
  assert.equal(safe.p.catchRisk,0)
})
test('seeded openings vary while keeping both the sweep cue and jump line playable',()=>{
  const positions=new Set<number>(),styles=new Set<string>(),kits=new Set<number>()
  for(let i=0;i<24;i++){
    const seed=Math.imul(i,0x9e3779b9)>>>0
    const first=new Run(seed).riders
    assert.deepEqual(new Run(seed).riders,first)
    positions.add(first[0].x)
    styles.add(first[0].style)
    kits.add(first[0].color)
    let cues=0
    const {run}=simulate(450,g=>{
      if(g.slideCue()){
        assert.ok(g.p.s>23 && g.p.s<32)
        g.slide()
        cues++
      }
      return {}
    },seed)
    assert.equal(cues,1)
    assert.equal(run.score,100)
    assert.equal(simulate(500,(_,j)=>({steer:j<132?1:0}),seed).run.score,500)
  }
  assert.ok(positions.size>18 && styles.size>6 && kits.size>18)
})
test('centering the skis before touchdown recovers a jump',()=>{
  const {run}=simulate(148,(g,i)=>{if(!i)g.jump();return {steer:i<66?1:0}})
  assert.equal(run.phase,'running')
  assert.equal(run.p.flight,0)
})
test('late cut-ins and sudden stops give a warning and can end the run',()=>{
  const reasons=new Set<string>()
  for(let seed=0;seed<25;seed++){
    const {run,events}=simulate(2000,g=>{
      g.riders=g.riders.filter(r=>r.behavior==='cut'||r.behavior==='brake')
      return {}
    },seed*972021)
    if(run.cause){
      assert.ok(events.findIndex(e=>e.type==='warn')>=0)
      reasons.add(run.cause)
    }
  }
  assert.deepEqual(reasons,new Set(['被横切的单板铲倒','撞上急停的滑手']))
})
test('sliding into a rider cutting across the slope still ends the run',()=>{
  const g=new Run(11)
  g.start()
  const rider=g.riders[0]
  Object.assign(rider,{behavior:'cut',board:true,style:'正常滑行',s:.5,base:2,aim:0,alert:1.8})
  g.riders=[rider]
  g.slide()
  g.step(dt,neutral())
  assert.equal(g.cause,'被横切的单板铲倒')
  assert.equal(g.score,0)
})
test('deep carves warn in advance and allow a slide, an outside pass or a jump',()=>{
  function setup(phase:number,x=0,gap=.04){
    const g=new Run(36)
    const rider=g.riders.find(r=>r.style==='贴地刻滑')!
    assert.equal(rider.board,true)
    g.start()
    Object.assign(g.p,{s:60,x,speed:18})
    // Freeze the lateral track to isolate which side the glove reaches.
    Object.assign(rider,{s:60+gap,x:0,base:0,width:0,vx:0,phase,frequency:1.36,cruise:8.9})
    g.riders=[rider]
    return g
  }
  const approaching=setup(1,0,14)
  const events:Feedback[]=[]
  approaching.feedback=e=>events.push(e)
  for(let i=0;i<30;i++)approaching.step(dt,neutral())
  assert.equal(events.filter(e=>e.type==='warn').length,1)
  assert.ok(approaching.riders[0].alert>0 && approaching.phase==='running')
  for(const side of [-1,1]){
    const apex=-side*Math.PI/2
    const inside=setup(apex,side*1.5),outside=setup(apex,-side*1.5)
    inside.step(dt,neutral())
    outside.step(dt,neutral())
    assert.equal(inside.cause,'被贴地刻滑的单板铲倒')
    assert.equal(inside.score,0)
    assert.equal(outside.phase,'running')
    // A slide can connect with the board or the outstretched glove on either edge.
    for(const x of [0,side*1.5]){
      const sweep=setup(apex,x)
      sweep.slide()
      for(let i=0;i<12;i++)sweep.step(dt,neutral())
      assert.equal(sweep.phase,'running')
      assert.equal(sweep.p.fall,0)
      assert.equal(sweep.riders[0].impact?.kind,'sweep')
      assert.ok(sweep.riders[0].fall>0)
      assert.equal(sweep.score,100)
      assert.equal(sweep.hits,1)
    }
    const jump=setup(apex-.5*1.36,0,5)
    jump.jump()
    for(let i=0;i<126;i++)jump.step(dt,neutral())
    assert.ok(jump.p.s>jump.riders[0].s)
    assert.equal(jump.phase,'running')
    assert.equal(jump.score,0)
  }
  const switching=setup(0)
  switching.slide()
  switching.step(dt,neutral())
  assert.equal(switching.score,100)
  assert.equal(switching.phase,'running')
})
test('streaming terrain and NPC pools remain bounded over a 5 km downhill',()=>{
  const g=new Run(24);g.start()
  const styles=new Set<string>()
  const ref=snowAt(-3.6,3.4)
  let maxRiders=0
  while(g.p.s<5000 && g.phase==='running'){
    maxRiders=Math.max(maxRiders,g.riders.length)
    for(const r of g.riders)styles.add(r.style)
    // Suppress contacts only, keeping all distant traffic and spawn logic active.
    g.riders=g.riders.filter(r=>r.s-g.p.s>3)
    if(g.snowmobile && g.snowmobile.s-g.p.s<3)g.snowmobile=undefined
    const steer=Math.max(-.48,Math.min(.48,(-4.1-g.p.x-g.p.vx*.29)*.38))
    g.step(dt,{...neutral(),steer})
    assert.ok(g.ramps.length<6)
  }
  assert.ok(g.p.s>=5000)
  assert.ok(maxRiders<55)
  assert.deepEqual(styles,new Set([...snowboard,...twin]))
  assert.deepEqual(snowAt(-3.6,3.4),ref)
  assert.ok(ref.height>.45 && ref.loose>.45)
  assert.ok(contactPatch(1.1,7.3).loose>.9)
  assert.ok(level(5000)<-750)
})
test('all disciplines transfer their moving pose into a bounded ragdoll on snow',()=>{
  const g=new Run(2)
  for(const style of [...snowboard,...twin]){
    const board=(snowboard as readonly string[]).includes(style)
    const r={...g.riders[0],style,board,phase:2.33}
    const technique=styleMotion(r)
    const skier=new Skier(board,board?3:2)
    skier.pose({technique,time:2.4,turn:technique.lean,slide:0,air:technique.lift,fall:0,spin:1,crouch:technique.crouch})
    skier.root.rotation.set(slope(40),technique.yaw,0)
    const body=new Tumble(skier,{kind:'sweep',x:center(40),s:40,force:1,forward:styleData[style][0],side:1,vx:2,technique},technique.lift)
    const initial=skier.thighs.map(m=>m.scale.y)
    for(let i=1;i<=48;i++){
      body.advance(i/30)
      for(let j=0;j<2;j++)assert.ok(Math.abs(skier.thighs[j].scale.y-initial[j])<.119,style)
      assert.ok(skier.head.position.y>=body.floor(skier.head.position)+.14,style)
    }
    assert.ok(body.centre.y-body.floor(body.centre)<.52,style)
    assert.equal(skier.blades.length,board?1:2)
  }
})
