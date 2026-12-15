import {makeKit} from './wardrobe'
import {calls,callout,CHAIN_TIME} from './announcer'
import {maybeFall} from './mistakes'
import { Route, GRADE, defaultRoute } from './route'
export {GRADE} from './route'
import { snowboard, twin, carveDepth, LOW_CARVE, styleData, styleMotion, speedAt, emptyTally, riderGroup, type Style, type Technique } from './disciplines'
import {contactPatch} from './snow'
import {AirSpin} from './tricks'
// Position is in metres. s increases downhill, x is lateral distance from the run's centre.
export const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x))
export const damp = (a: number, b: number, rate: number, dt: number) => b + (a - b) * Math.exp(-rate * dt)
export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export const center = (s: number) => 5 * Math.sin(s * .016) - 3.6 * Math.sin(s * .022)
export const bearing = (s: number) => .08 * Math.cos(s * .016) - .0792 * Math.cos(s * .022)
export const {level,slope}=defaultRoute
export const RAMP_LENGTH = 6.8
export const RAMP_WIDTH = 4.1
export const RAMP_HEIGHT = 1.45
export const rampY = (t: number) => RAMP_HEIGHT * (.35 * t + .65 * t * t)
export type Ramp = { x: number; s: number }
export type Snowmobile = { x:number; s:number; speed:number }
export type Behavior = 'cruise' | 'brake' | 'cut' | 'landing'
export type Impact = {
  boosted?: boolean
  flight?: {distance:number; landed:boolean}
  launch?: number; slam?: number
  technique?: Technique
  style?: Style
  board?: boolean
  kind: 'sweep' | 'stomp' | 'body' | 'crash'
  x: number; s: number; vx: number; forward: number; force: number; side: number
}
// Project the player's velocity onto the collision normal. The slow-speed
// end of the curve tips the legs. At race pace there is enough impulse for airtime.
export function impulse(speed:number,closing:number,down:number,offset:number,sweep:boolean,stomp:boolean){
  const contact=1-.32*clamp(offset,0,1)
  const pace=clamp((speed-7)/20,0,1.15)
  const slam=stomp?clamp((down*.095+pace*.69)*contact,.12,1.85):0
  const launch=sweep?(.09+4.7*pace**1.52)*contact:0
  const force=clamp((.24+.023*closing+.048*speed+.27*slam)*contact,.44,2.15)
  return {force,launch,slam}
}
export type Rider = {
  impact?: Impact
  child?: boolean
  style: Style; cruise:number
  id: number; board: boolean; color: number; behavior: Behavior;
  x: number; s: number; vx: number; speed: number; base: number;
  phase: number; frequency: number; width: number; alert: number;
  fall: number; spin: number; aim: number; link: number;
}
export type Feedback =
  | { type: 'hit'; title: string; points: number; combo: number; call:string; impact: Impact }
  | { type: 'slide' | 'jump' | 'launch' | 'land' | 'crash' | 'warn' | 'fence' }
export type Phase = 'ready' | 'running' | 'paused' | 'falling' | 'over'
export type Controls = { steer: number; brake: boolean; tuck: boolean }
export const neutral = (): Controls => ({ steer: 0, brake: false, tuck: false })
// Leave time to reach the target while losing speed to snow resistance.
export const SLIDE = .94
export const RECOVER = .64
export const BOOST_TIME = 4
const BOOST_HITS = 10
const CHILD_CHANCE = .10
const PATROL_CHANCE = .10
const G = 15
const GENTLE_GRADE = .2 // Rise over run, about 11 degrees.
const LOW_SPEED = 11.6
// The cruise speeds already include the reference descent. Apply the change
// in the downhill component of gravity relative to that grade, in m/s².
const gravityAlong = (grade:number) => 9.81*grade/Math.hypot(1,grade)
const referencePull = gravityAlong(GRADE)
const loseReasons = {
  head: '正面相撞', stop: '撞上急停的滑手', cut: '被横切的单板铲倒',
  carve: '压刃过猛，重心失衡', land: '落地时雪板横滑',
  catch: '高速转弯卡刃', ice: '冰面转弯卡刃',
  carveHit: '被贴地刻滑的单板铲倒',
  rescue: '被救援雪地摩托撞飞',
}

export class Run {
  readonly route: Route
  readonly spin = new AirSpin()
  boost = 0
  private fenceCooldown = 0
  phase: Phase = 'ready'
  p = {
    s: 0, x: 0, speed: 0, vx: 0, edge: 0, yaw: 0, skid: 0, straight: 0,
    turnHold: 0, stopped: false, catchRisk: 0,
    h: 0, vy: 0, flight: 0, ramp: false, slide: 0, queuedSlide: false, recover: 0, landing: 0,
    ground: 0, pitch: 0, roll: 0, loose: 0, ice: 0, cord: 0, flex: 0, onRamp: false, fall: 0, risk: 0,
  }
  elapsed = 0
  score = 0
  hits = 0
  readonly hitsByGroup = {...emptyTally}
  combo = 0
  since = 10
  peak = 0
  cause = ''
  riders: Rider[] = []
  ramps: Ramp[] = []
  snowmobile?: Snowmobile
  rescueImpact?: Impact
  private nextPatrol = 400
  private uid = 0
  private nextRider: number
  private nextChild = 250
  // Reserve one deep carver for the first wide stretch past the practice skier.
  private boardPool:Style[]=snowboard.filter(style=>style!=='贴地刻滑')
  private twinPool:Style[]=[]
  private nextRamp = 98
  private nextDanger = 94
  private mistakeRng: () => number
  private rng: () => number
  feedback: (e: Feedback) => void = () => {}

  constructor(seed = Math.random() * 0xffffffff) {
    this.route=new Route(seed)
    this.mistakeRng=randomSource(seed^0x593db321)
    this.rng = randomSource(seed)
    // Leave a clear line to the red practice skier and the first jump on the right.
    const leftFirst=this.rng()<.5
    const near=8.3+this.rng()*2.2,far=12+this.rng()*2.4
    this.cruiser(leftFirst?near:far,-6.2,-2.1)
    this.cruiser(leftFirst?far:near,2.1,4.9)
    this.spawn(this.rng()*.2-.1,19.95+this.rng()*.14,false,5.78+this.rng()*.04,
      .16+this.rng()*.06,'cruise','犁式',2)
    this.cruiser(20+this.rng()*5,-9.4,-6.4)
    const [speed,width]=styleData['贴地刻滑']
    this.spawn(-1.4-this.rng()*1.8,29+this.rng()*4,true,speed*(.94+.12*this.rng()),
      width*(.86+.2*this.rng()),'cruise','贴地刻滑')
    this.nextRider=46+this.rng()*6
    this.addRamp(6.45, 22)
    this.fill()
  }

  private drawStyle(board:boolean) {
    const pool=board?this.boardPool:this.twinPool
    if(!pool.length)pool.push(...(board?snowboard:twin))
    return pool.splice(Math.floor(this.rng()*pool.length),1)[0]
  }

  private cruiser(s:number,left=-9.5,right=9.5) {
    const board=this.rng()<.61,style=this.drawStyle(board)
    const [pace,amplitude]=styleData[style]
    const width=Math.min(amplitude*(.8+this.rng()*.37),(right-left)*.4)
    const base=left+width+this.rng()*(right-left-2*width)
    this.spawn(base,s,board,pace*(.9+this.rng()*.19),width,'cruise',style)
  }

  private spawn(base: number, s: number, board: boolean, speed: number, width: number,
                behavior: Behavior, style:Style=board?'正常滑行':'平行式',jacket?:number) {
    const phase=this.rng()*Math.PI*2
    const frequency = styleData[style][2]*(.89+this.rng()*.22)
    const kit=makeKit((this.route.seed|0)^Math.imul(this.uid+1,0x9e3779b1),jacket)
    const rider: Rider = {
      id: this.uid++, board, color:kit, behavior, base, s, speed, width, frequency, phase, style, cruise:speed,
      x: base + Math.sin(phase) * width, vx: width * Math.cos(phase) * frequency,
      alert: 0, fall: 0, spin: this.rng() > .5 ? 1 : -1, aim: 0, link: 0,
    }
    this.riders.push(rider)
    return rider
  }

  private addRamp(x: number, s: number) {
    const max=this.route.width(s)-2.34
    const min=this.route.island(s)>0?5.64:2.48
    x=Math.sign(x)*clamp(Math.abs(x),min,max)
    this.ramps.push({ x, s })
    const target = this.spawn(x, s + (s===22?11.96:13), true, 0, 0, 'landing')
    target.link = s
  }

  private fill() {
    const { s } = this.p
    while (this.nextRamp < s + 195) {
      this.addRamp((this.rng() < .5 ? -1 : 1) * (3.2 + this.rng() * 4), this.nextRamp)
      this.nextRamp += 66 + this.rng() * 44
    }
    while (this.nextRider < s + 150) {
      // Replace occasional cruising slots only. Leave room between learners
      // and keep them on the opposite side from any nearby jump.
      if(this.nextRider>=this.nextChild && this.rng()<CHILD_CHANCE){
        const ramp=this.ramps.find(r=>Math.abs(r.s-this.nextRider)<40)
        const side=ramp ? -Math.sign(ramp.x) : this.rng()<.5 ? -1 : 1
        const child=this.spawn(side*(1.8+this.rng()*2.6),this.nextRider,true,
          1.25+this.rng()*.45,.23,'cruise','新手推坡')
        child.child=true
        this.nextChild=this.nextRider+100
      }else this.cruiser(this.nextRider)
      this.nextRider += 8 + this.rng() * 9 - Math.min(4, s / 300)
    }
    if (s + 88 > this.nextDanger) {
      const cut = this.rng() < .56 && !this.route.island(this.nextDanger+23)
      this.spawn((this.rng() > .5 ? 1 : -1) * (cut ? 9.2 : 3.5),
        this.nextDanger, cut, cut ? 3 : 6.2, 0, cut ? 'cut' : 'brake')
      this.nextDanger += 48 + this.rng() * 56 - Math.min(22, s / 50)
    }
    for(let i=this.riders.length-1;i>=0;i--){
      const r=this.riders[i]
      if(r.s<=s-12 || r.s>=s+215 || r.fall>=2.5)this.riders.splice(i,1)
    }
    while(this.ramps.length && this.ramps[0].s<=s-19)this.ramps.shift()
    // Roll by distance, independently of the rider pool and time spent stopped.
    if(this.phase==='running' && s>this.nextPatrol){
      const key=0x52657300+this.nextPatrol
      this.nextPatrol+=100
      if(!this.snowmobile && this.route.roll(key)<PATROL_CHANCE){
        // Both lanes clear even the widest island and the narrowest piste.
        const x=this.route.roll(key+1)<.5 ? -4 : 4
        const start=s+96
        const clear=(lane:number)=>!this.ramps.some(r=>r.s>s-5 && r.s<start+RAMP_LENGTH+2 &&
          Math.abs(r.x-lane)<RAMP_WIDTH/2+.9)
        const lane=clear(x)?x:clear(-x)?-x:0
        if(lane){
          this.snowmobile={x:lane,s:start,speed:22+this.route.roll(key+2)*5}
          this.nextPatrol+=200
        }
      }
    }
  }

  private moveSnowmobile(dt:number){
    const vehicle=this.snowmobile
    if(!vehicle)return
    const p=this.p
    if(this.rescueImpact)vehicle.speed*=Math.exp(-15*dt)
    vehicle.s-=vehicle.speed*dt
    const gap=vehicle.s-p.s
    if(gap < -10)this.snowmobile=undefined
    if(this.phase!=='running' || this.boost || Math.abs(gap)>1.9)return
    // Rounded front and rear, with extra room for the skis during a slide.
    const dx=p.x-vehicle.x
    const end=Math.max(0,Math.abs(gap)-.95)
    if((dx/(p.slide?1.32:.94))**2+(end/.95)**2>1)return
    const floor=contactPatch(vehicle.x,vehicle.s,this.route).height
    if(p.h-floor>1.96)return
    // Deflect into the open part of the lane, away from fences and fork islands.
    const fork=Math.max(this.route.island(p.s),this.route.island(p.s-6))>0
    const side=Math.sign(vehicle.x)*(fork?1:-1)
    const closing=p.speed+vehicle.speed
    this.rescueImpact={
      kind:'crash',x:center(p.s)+p.x,s:p.s,side,force:1.85,
      vx:side*(fork?2.8:3.6),forward:-3.2,launch:4.7+.032*closing,
    }
    this.crash(loseReasons.rescue)
    p.speed=p.vx=0
  }

  start() {
    if (this.phase === 'ready') {
      this.phase = 'running'
      this.p.speed = 8
    }
  }

  get rushTarget(){
    const progress=this.combo%BOOST_HITS
    return this.boost || progress<5 ? 0 : this.combo+BOOST_HITS-progress
  }

  slideCue() {
    const p=this.p
    if(this.phase!=='running'||this.hits||p.s>=42||p.stopped||p.slide||p.flight||p.recover)return false
    // Show the cue only when a tap now can still connect before the slide ends.
    return this.riders.some(r=>r.behavior==='cruise'&&!r.child&&!r.fall&&Math.abs(p.x-r.x)<1 &&
      r.s>p.s && r.s-p.s<(p.speed-r.speed)*.63+1.32)
  }

  slide() {
    const p = this.p
    if (this.phase !== 'running' || p.stopped || p.slide) return
    if(p.flight){
      p.queuedSlide=true
      return
    }
    if(p.recover)return
    p.straight = 0
    p.slide = SLIDE
    this.feedback({ type: 'slide' })
  }

  jump() {
    const p = this.p
    if (this.phase !== 'running' || p.stopped || p.flight || p.slide || p.landing > .16) return
    this.launch(p.onRamp && p.ground > .55)
  }

  private launch(ramp: boolean) {
    const p = this.p
    p.straight = 0
    p.flight = .001
    p.ramp = ramp
    p.slide = 0
    p.vy = ramp ? 6.6 + p.speed * .045 : 7.18
    this.feedback({ type: ramp ? 'launch' : 'jump' })
  }

  private crash(reason: string) {
    if (this.phase !== 'running' || this.boost) return
    this.cause = reason
    this.phase = 'falling'
    this.p.fall = .001
    this.p.straight = 0
    this.p.slide = 0
    this.p.queuedSlide = false
    this.spin.reset()
    this.feedback({ type: 'crash' })
  }

  private glide(dt:number, tuck:boolean, braking:boolean, sideways:number, grade:number) {
    const p=this.p
    if(this.boost){
      p.speed=damp(p.speed,35,4.5,dt)
      return
    }
    const downhill=gravityAlong(grade)-referencePull
    if(p.slide){
      // A sweep scrubs speed even with the accelerator held on steep ice.
      const resistance=2.25+.09*p.speed+2.5*p.loose+.38*p.cord-.95*p.ice
      const loss=Math.max(1.4,resistance-.55*downhill)+(braking?3:0)
      p.speed-=Math.min(loss,1.25*p.speed)*dt
      return
    }
    // Ease into the higher cruise speed across the practice section.
    const limit=16.8+Math.min(7.2,p.s/135)+1.6*clamp((p.s-12)/42,0,1)
    const target=braking?Math.min(7.4,p.speed):limit+(tuck?5:3.8*p.straight)
    const rate=braking?1.9-p.ice*1.32:.48
    const edging=(2.15+.5*p.cord-.65*p.ice)*p.edge**2
    const resistance=edging+4.9*p.loose-.98*p.ice-.36*p.cord
    const drag=p.flight?0:resistance*Math.min(1,p.speed/6.7)+45*sideways
    const speed=damp(p.speed,target,rate,dt)+(downhill-drag)*dt
    p.speed=Math.max(0,braking?Math.min(p.speed,speed):speed)
  }

  private accelerate(dt: number, input: Controls) {
    const p = this.p
    const steer = clamp(input.steer, -1, 1)
    if(p.flight)this.spin.step(steer,dt,p.vy,p.h-p.ground,G)
    if(p.stopped){
      p.edge=damp(p.edge,0,7,dt)
      if(input.brake || Math.abs(steer)>.32)return
      p.stopped=false
    }
    const braking = input.brake && !p.flight
    const grade = -this.route.slope(p.s)
    // Finish a turn across the slope even if the grade changes mid-turn.
    // Releasing or reversing the edge cancels it.
    const gentle = grade<=GENTLE_GRADE
    const canStop = gentle || p.speed<LOW_SPEED || p.turnHold>0
    // A firm tilt or drag can trigger a stop without reaching full lock.
    const pressure = p.flight || p.slide || this.boost ? 0 : clamp((steer*p.edge-.53)/(canStop ? .12 : .43),0,1)
    // At speed, build the skid by distance so the skis turn before drifting too far.
    const turnRate = Math.max(1,p.speed/LOW_SPEED)*(braking?1.8:1)
    p.turnHold = pressure && canStop ? p.turnHold+pressure*dt*turnRate : 0
    const sideways = clamp((p.turnHold-.9)*2,0,1)
    const stress = canStop ? 0 : pressure*clamp((p.speed-12+2*p.ice)/6,0,1.35)*(1.5+.95*p.ice)
    p.catchRisk = clamp(p.catchRisk+dt*(stress && !braking?Math.min(2.25,stress):-1.8),0,1)
    // Wait for the skis to track straight, including the drift after a turn on ice.
    const aligned = Math.abs(steer)<.08 && Math.abs(p.edge)<.12 && Math.abs(p.vx)<.9 && Math.abs(p.yaw)<.2
    p.straight = aligned && !braking && !p.flight && !p.slide ? Math.min(1,p.straight+dt/1.8) : 0
    this.glide(dt,input.tuck,braking,sideways,grade)
    if(!p.speed && sideways){
      p.stopped=true
      p.vx=p.risk=p.catchRisk=p.turnHold=p.skid=0
      p.yaw=Math.sign(steer)*1.45
      return
    }
    this.peak = Math.max(this.peak, p.speed)
    const pace = clamp((p.speed-12)/12,0,1)
    p.edge = damp(p.edge, steer, p.flight ? 4.4 : 7-2*pace, dt)
    const grip = (p.slide ? 3.6 : 6.2) - p.loose*1.7 + p.cord*2.4 - p.ice*(p.slide?2.2:4.42)
    const lateral = Math.min(9.4, p.speed * .63)
    const velocity = p.edge * lateral * (1-sideways)
    p.vx = damp(p.vx, velocity, p.flight ? 1.3 : grip+6*sideways, dt)
    if(!p.flight) p.vx-=p.roll*(9+8*p.loose)*dt
    const travel = Math.atan2(p.vx, p.speed)
    const facing = (travel + p.edge * .14)*(1-sideways)+p.edge*1.45*sideways
    const drifting=p.flight && !this.spin.direction
    p.yaw = damp(p.yaw, drifting ? p.edge * 1.16 : facing, drifting ? 5 : 10, dt)
    p.skid = Math.abs(p.yaw - travel)
    // A quick edge reversal loads the outside ski before the body can follow.
    const load = Math.abs(steer - p.vx / Math.max(1,lateral))
    const excess = Math.max(0, load - .88)
    if (!p.flight && !this.boost) {
      const strain = gentle || p.turnHold ? 0 : excess * 2.55 * p.speed / 17 + p.loose*.46*Math.abs(p.edge)
      p.risk = clamp(p.risk + (strain - (braking ? 1.3 : .29)) * dt, 0, 1)
    }
    p.s += p.speed * dt
    p.x += p.vx * dt
    const width=this.route.width(p.s), island=this.route.island(p.s)
    if(Math.abs(p.x)>=width)this.rebound(width)
    else if(Math.abs(p.x)<island){
      if(this.boost){
        const side=Math.sign(p.x)||Math.sign(p.vx)||1
        p.x=side*(island+.18)
        p.vx=side*Math.max(3,side*p.vx)
      }else this.crash('撞上岔路分隔带')
    }else if (p.catchRisk >= 1) this.crash(p.ice>.43 ? loseReasons.ice : loseReasons.catch)
    else if (p.risk >= 1) this.crash(loseReasons.carve)
  }

  private rebound(width:number){
    const p=this.p, side=Math.sign(p.x)
    p.x=side*width
    p.vx=-side*clamp(Math.abs(p.vx)*.55,2.4,5)
    p.edge=-side*.28
    p.yaw=Math.atan2(p.vx,p.speed)
    p.skid=p.turnHold=p.risk=p.catchRisk=p.straight=0
    // A narrowing run can keep the skis against the same net for several steps.
    if(!this.fenceCooldown){
      if(!this.boost)p.speed*=.89
      this.feedback({type:'fence'})
    }
    this.fenceCooldown=.5
  }

  private vertical(dt: number) {
    const p = this.p
    const prev = p.ground
    const wasRamp=p.onRamp
    const surface=contactPatch(p.x,p.s,this.route)
    p.onRamp=false
    p.ground=surface.height
    p.pitch=surface.pitch
    p.roll=surface.roll
    p.loose=surface.loose
    p.ice=surface.ice
    p.cord=surface.cord
    for (const r of this.ramps) {
      const t = 1 + (p.s - r.s) / RAMP_LENGTH
      if (t < 0 || t > 1 || Math.abs(r.x - p.x) > RAMP_WIDTH / 2) continue
      if(rampY(t)<p.ground)continue
      p.onRamp=true
      p.ice=p.cord=p.loose=p.roll=0
      p.ground = rampY(t)
      p.pitch = Math.atan((.35 + 1.3 * t) * RAMP_HEIGHT / RAMP_LENGTH)
    }
    const compression=p.onRamp||p.flight?0:Math.min(.71,Math.max(0,p.ground-prev)/dt*.07+p.loose*.19)
    p.flex=damp(p.flex,compression,compression>p.flex?21:9,dt)
    if (!p.flight && wasRamp && !p.onRamp && prev - p.ground > .08) {
      if (prev > 1.3) this.launch(true)
      else p.flight = .001
    }
    if (p.flight) {
      p.flight += dt
      p.vy -= G * dt
      p.h += p.vy * dt
      if (p.h <= p.ground && p.vy < 0) {
        if(!this.spin.direction && !this.boost){
          if (p.flight > .28 && p.skid > .54) this.crash(loseReasons.land)
          p.risk = clamp(p.risk + Math.max(0, p.skid - .26) * 1.45, 0, 1)
        }
        this.spin.reset()
        p.flight = p.vy = 0
        p.ramp = false
        p.landing = .26
        if (!p.fall) this.feedback({ type: 'land' })
        if(p.queuedSlide){
          p.queuedSlide=false
          this.slide()
        }
      }
    }
    if (!p.flight) p.h = p.ground
  }

  private moveRider(r: Rider, dt: number) {
    const p = this.p
    const gap = r.s - p.s
    const before = r.x
    if (r.fall) {
      r.fall += dt
      r.speed *= Math.exp(-3 * dt)
      r.x += r.spin * r.speed * .48 * dt
    } else if (r.behavior === 'landing') {
      // Wait below the lip, then glide off. A centred launch can catch this rider on descent.
      if (p.s + 2 > r.link) r.speed = damp(r.speed, Math.max(.8, p.speed - 12.5), 5.7, dt)
    } else if (r.behavior === 'cruise') {
      r.phase += dt * r.frequency
      r.speed = speedAt(r)
      r.x = clamp(r.base + Math.sin(r.phase) * r.width, -9.6, 9.6)
      for (const ramp of this.ramps) {
        const d = Math.abs(r.s - ramp.s + RAMP_LENGTH / 2)
        if (d > 13) continue
        const side = r.base > ramp.x ? 1 : -1
        const sep = 2.7 + (r.x - ramp.x) * -side
        r.x += side * Math.max(0, sep) * clamp((13 - d) / 8, 0, 1)
      }
      if(r.style==='贴地刻滑'){
        const close=gap>-.6 && gap<clamp((p.speed-r.speed)*1.65,8,32)
        if(close && !r.alert)this.feedback({type:'warn'})
        r.alert=close?r.alert+dt:0
      }
    } else {
      const cut = r.behavior === 'cut'
      if (!r.alert && gap < Math.max(10, (p.speed - r.speed) * (cut ? 1.8 : 1.4))) {
        r.alert = .001
        r.aim = p.x
        if(cut)r.base=r.x
        this.feedback({ type: 'warn' })
      }
      if (r.alert) {
        r.alert += dt
        if (cut && r.alert > .35) {
          const u = (r.alert - .35) / 1.45
          r.x = clamp(r.base + (r.aim - r.base) * u, -11, 11)
        } else if (!cut && r.alert > .42) {
          r.speed = damp(r.speed, 0, 10, dt)
        }
      } else if (!cut) {
        r.x = damp(r.x, p.x, .92, dt)
      }
    }
    if(!r.fall)r.x=this.route.lane(r.x,r.s,Math.sign(r.base)||1)
    r.vx = damp(r.vx, (r.x - before) / dt, 11, dt)
    r.s += r.speed * dt
    if(this.phase==='running')maybeFall(r,p.s,dt,this.mistakeRng,this.route)
  }

  private collide(r: Rider) {
    const p = this.p
    if (r.child || r.fall || this.phase !== 'running') return
    let dx=p.x-r.x, ds=p.s-r.s
    if(Math.abs(ds)>3.3)return
    const carve=r.style==='贴地刻滑'?carveDepth(r.phase):0
    const low=Math.abs(carve)>=LOW_CARVE
    if(low){
      // Test the segment from the board to the inside glove. The opposite side
      // stays open, even at full extension. Account for the board's heading.
      const yaw=-Math.atan2(r.vx,r.speed+.3)
      const cos=Math.cos(yaw),sin=Math.sin(yaw)
      // On the heel edge the torso folds towards the nose, shortening its reach.
      const across=carve*(carve>0?1.37:1.65),forward=carve*(carve>0?.68:.38)
      const x=across*cos-forward*sin,s=across*sin+forward*cos
      const along=clamp((dx*x+ds*s)/(x*x+s*s),0,1)
      dx-=along*x
      ds-=along*s
    }
    dx=Math.abs(dx)
    const cut = r.behavior === 'cut' && r.alert > .35
    const sweeping = p.slide > 0
    const wide=sweeping || this.spin.direction || this.boost
    const radiusX = (wide ? 1.32 : p.flight ? 1.03 : .72) + (cut ? .45 : 0)
    const radiusZ = sweeping || this.boost ? 1.58 : 1.14
    if ((dx / radiusX) ** 2 + (ds / radiusZ) ** 2 > 1) return
    const technique=styleMotion(r)
    const feet=contactPatch(r.x,r.s,this.route).height+technique.lift
    const clearance=p.h-feet
    if (clearance > (low ? .78 : cut ? 1.02 : 1.93) || (sweeping && clearance<-.78)) return
    const airHit = p.flight > 0 && p.h > (cut ? .68 : .16)
    const stomp = airHit && p.vy < 0 && clearance > 1.05
    r.fall = .001
    r.spin = Math.sign(r.x - p.x) || r.spin
    const fatal = !this.boost && (sweeping ? cut : low || !airHit)
    const combo=this.combo+1
    // Only a successful takedown can start a rush. Its first impact already gets the lift.
    const trigger=!fatal && !this.boost && combo%BOOST_HITS===0
    if(trigger){
      this.boost=BOOST_TIME
      p.stopped=false
      p.turnHold=p.risk=p.catchRisk=0
      p.speed=Math.max(24,p.speed+4)
      this.peak=Math.max(this.peak,p.speed)
    }
    const boosted=this.boost>0
    // Resolve the push along the approach vector. A glancing blow transfers less forward momentum.
    const closing = Math.hypot(p.speed-r.speed, p.vx-r.vx, p.vy)
    const {force,launch,slam}=boosted
      ? {force:2,launch:6.8,slam:0}
      : impulse(p.speed,closing,Math.max(0,-p.vy),dx/radiusX,sweeping&&!fatal,stomp)
    const forward = boosted ? p.speed+7 : r.speed + (p.speed-r.speed)*(fatal ? .26 : stomp ? .64 : .79)
    r.impact = {
      kind: fatal ? 'crash' : boosted ? 'body' : stomp ? 'stomp' : airHit ? 'body' : 'sweep',
      x: center(r.s)+r.x, s:r.s, side:r.spin, force, forward,
      technique, style:r.style, board:r.board, launch, slam, boosted,
      vx: r.vx*.24+p.vx*.3+r.spin*(.78+1.44*force+.65*slam)+bearing(r.s)*forward,
    }
    r.speed = forward
    if (fatal) {
      this.crash(low ? loseReasons.carveHit : cut ? loseReasons.cut : r.behavior === 'brake' ? loseReasons.stop : loseReasons.head)
      return
    }
    const trick=airHit && this.spin.direction!==0
    const title = trick ? (stomp ? '转体踩踏' : '转体撞击') : boosted ? '无敌冲撞'
      : stomp ? (p.ramp ? '飞台踩踏' : '凌空踩踏') : airHit ? '飞身撞击' : '贴地横铲'
    const base = (stomp ? (p.ramp ? 500 : 300) : airHit ? 200 : 100)+(trick?100:0)
    this.combo = combo
    const points = base * Math.min(5,this.combo)
    this.score += points
    this.since = 0
    this.hits++
    this.hitsByGroup[riderGroup[r.style]]++
    if(!boosted){
      p.speed -= Math.min(p.speed*.35,force * (stomp ? .46 : 1.1))
      p.vx -= force * r.spin * .56
    }
    if (stomp) p.vy = 2.25
    // Keep the fifth-hit callout, then repeat it only when a rush starts.
    const call=combo>calls.length && !trigger ? '' : callout(this.hits,combo)
    this.feedback({ type: 'hit', title, points, combo, call, impact:r.impact })
  }

  // Fixed small timesteps keep fast crossings and jump windows independent of frame rate.
  step(dt: number, input: Controls, wallStep=dt) {
    const p = this.p
    if (this.phase === 'falling') {
      p.fall += dt
      p.speed *= Math.exp(-4.1 * dt)
      p.s += p.speed * dt
      p.vx *= Math.exp(-5 * dt)
      if(!this.rescueImpact)p.h = Math.max(0, p.h - 7 * dt)
      this.moveSnowmobile(dt)
      for (const r of this.riders) this.moveRider(r, dt)
      if (p.fall > (this.rescueImpact?2.15:1.16)) this.phase = 'over'
      return
    }
    if (this.phase !== 'running') return
    this.elapsed += dt
    this.since += wallStep
    if(this.since>CHAIN_TIME+1e-8)this.combo=0
    this.boost=this.boost<=wallStep+1e-8 ? 0 : this.boost-wallStep
    this.fenceCooldown=Math.max(0,this.fenceCooldown-dt)
    if (p.slide > 0) {
      p.slide = Math.max(0, p.slide - dt)
      if (!p.slide) p.recover = RECOVER
    }
    p.recover = Math.max(0, p.recover - dt)
    p.landing = Math.max(0, p.landing - dt)
    this.accelerate(dt, input)
    this.vertical(dt)
    this.moveSnowmobile(dt)
    for (const r of this.riders) {
      this.moveRider(r, dt)
      this.collide(r)
    }
    this.fill()
  }
}
