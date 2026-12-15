import { styleMotion, type Style } from './disciplines'
import { bearing, center, clamp, type Rider } from './game'
import type { Route } from './route'
import { snowAt } from './snow'

// Fractions of the motion cycle in styleMotion. Edge changes and turn exits
// repeat on the other side; tricks have separate rotation and landing checks.
type Moment = [phase:number, odds:number, fault:'catch'|'slip'|'rotation'|'landing']
const mistakes: Record<Style, Moment[]> = {
  新手推坡: [[.12,.31,'catch']],
  落叶飘: [[.26,.24,'slip']],
  换刃: [[.025,.22,'catch']],
  走刃: [[.23,.078,'slip']],
  正常滑行: [[.055,.043,'catch']],
  搓雪小回转: [[.075,.093,'catch']],
  平花: [[.443,.095,'rotation'],[.543,.22,'landing']],
  八字刻滑: [[.245,.098,'slip']],
  一顺刻滑: [[.215,.084,'slip']],
  贴地刻滑: [[.28,.072,'slip']],
  双板新手: [[.16,.27,'catch']],
  犁式: [[.21,.156,'slip']],
  平行式: [[.035,.061,'catch']],
  双板自由式: [[.413,.066,'rotation'],[.499,.187,'landing']],
  双板刻滑: [[.24,.081,'slip']],
}

export function maybeFall(r:Rider, playerS:number, dt:number, random:()=>number, route:Route):boolean {
  const ahead=r.s-playerS
  if(playerS<35 || ahead<5 || ahead>32 || r.child || r.fall || r.impact || r.behavior!=='cruise' || dt<=0)return false

  const phase=r.phase/(2*Math.PI)
  const last=phase-dt*r.frequency/(2*Math.PI)
  for(const [at,odds,fault] of mistakes[r.style]){
    // One random draw per crossing, independent of the step rate.
    const repeats=fault==='rotation'||fault==='landing'?1:2
    if(Math.floor((phase-at)*repeats)===Math.floor((last-at)*repeats))continue
    const snow=snowAt(r.x,r.s,route)
    const steep=Math.max(0,-route.slope(r.s)-.2)
    const traction=1+snow.ice*(fault==='slip'?1.3:.68)+snow.loose*.62-snow.cord*.36
    if(random()>=Math.min(.64,odds*traction*(1+steep)))continue

    const technique=styleMotion(r)
    const side=Math.sign(technique.spin || technique.lean || r.vx || r.spin) || 1
    const forward=r.speed*(fault==='catch'?.76:.94)
    const force=clamp(.28+Math.hypot(r.speed,r.vx)*.045+steep*.38,.42,.91)
    // Reuse the existing leg-first and downward ragdoll impulses. Only a
    // player collision emits a score event. Fallen riders are non-colliding.
    r.impact={
      kind:fault==='slip'?'sweep':fault==='landing'?'stomp':'crash',
      x:center(r.s)+r.x, s:r.s, side, forward, force,
      vx:bearing(r.s)*forward+clamp(r.vx,-7,7)*.88+side*force,
      style:r.style, board:r.board, technique,
    }
    r.spin=side
    r.speed=forward
    r.fall=.001
    return true
  }
  return false
}
