import { test } from 'node:test'
import assert from 'node:assert/strict'
import { snowboard, styleData, twin, type Style } from '../src/disciplines'
import { Run, neutral, type Rider } from '../src/game'
import { maybeFall } from '../src/mistakes'
import { Route } from '../src/route'

const route=new Route(17)
const step=1/120
const source=new Run(4).riders[0]
const styles:Style[]=[...snowboard,...twin]
function rider(style:Style, phase=0):Rider {
  const [speed,width,frequency]=styleData[style]
  return {...source,style,board:(snowboard as readonly string[]).includes(style),
    speed,width,frequency,cruise:speed,x:0,s:64,phase:phase*2*Math.PI}
}

test('tutorial, special traffic and imminent contacts cannot self-fall',()=>{
  const r=rider('新手推坡',.121)
  const never=()=>assert.fail('protected rider should not roll for a fall')
  for(const playerS of [34,60,66])maybeFall(r,playerS,step,never,route)
  for(const behavior of ['landing','brake','cut'] as const){
    maybeFall({...r,behavior},50,step,never,route)
  }
  assert.equal(r.fall,0)
  assert.equal(r.impact,undefined)
})

test('all disciplines can lose balance at their own action phases',()=>{
  for(const style of styles){
    const r=rider(style)
    for(let i=0;i<900&&!r.fall;i++){
      r.phase+=r.frequency*step
      maybeFall(r,50,step,()=>0,route)
    }
    assert.ok(r.fall,style)
    assert.equal(r.impact?.style,style)
    assert.equal(r.impact?.board,r.board)
    assert.ok(r.impact?.technique)
    assert.equal(maybeFall(r,50,step,()=>0,route),false)
  }
})

test('a rotation and a failed landing have different motion and impact',()=>{
  for(const style of ['平花','双板自由式'] as const){
    const spin=rider(style),landing=rider(style)
    let checks=0
    for(let i=0;i<440;i++){
      spin.phase+=step*spin.frequency
      landing.phase+=step*landing.frequency
      maybeFall(spin,50,step,()=>0,route)
      maybeFall(landing,50,step,()=>checks++===0?1:0,route)
    }
    assert.equal(spin.impact?.kind,'crash')
    assert.ok(spin.impact!.technique!.lift>.26)
    assert.equal(landing.impact?.kind,'stomp')
    assert.ok(landing.impact!.technique!.lift<.09)
  }
})

test('probability is sampled once per action at different update rates',()=>{
  for(const style of styles)for(const hz of [30,60,120,240]){
    const r=rider(style)
    const dt=2*Math.PI/(hz*r.frequency)
    let draws=0
    for(let i=0;i<hz;i++){
      r.phase+=dt*r.frequency
      maybeFall(r,50,dt,()=>{draws++;return .99},route)
    }
    assert.equal(draws,2,style+' @ '+hz)
    assert.equal(r.fall,0)
  }
})

test('the same edge change is less reliable on ice than on corduroy',()=>{
  const r=rider('换刃',.026)
  assert.equal(maybeFall(r,50,step,()=>.22,route),false)
  r.s=110
  assert.equal(maybeFall(r,96,step,()=>.22,route),true)
})

test('passing a rider who fell alone neither scores nor ends the run',()=>{
  const g=new Run(17),r=rider('落叶飘',.2605)
  assert.ok(maybeFall(r,50,step,()=>0,g.route))
  g.start()
  g.riders=[r]
  g.p.s=r.s-.5
  g.p.speed=16
  for(let i=0;i<40;i++)g.step(step,neutral())
  assert.ok(g.p.s>r.s)
  assert.equal(g.phase,'running')
  assert.equal(g.score,0)
  assert.equal(g.hits,0)
})
