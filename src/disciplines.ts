import type { Rider } from './game'

export const snowboard = ['新手推坡','落叶飘','换刃','走刃','正常滑行','搓雪小回转','平花','八字刻滑','一顺刻滑','贴地刻滑'] as const
export const twin = ['双板新手','犁式','平行式','双板自由式','双板刻滑'] as const
export type Style = typeof snowboard[number] | typeof twin[number]
export const emptyTally = {平花佬:0, 刻滑佬:0, 新手:0, 自由式:0, 小回转:0, 普通滑手:0}
export const riderGroup:Record<Style,keyof typeof emptyTally>={
  平花:'平花佬',
  八字刻滑:'刻滑佬', 一顺刻滑:'刻滑佬', 贴地刻滑:'刻滑佬', 双板刻滑:'刻滑佬',
  新手推坡:'新手', 落叶飘:'新手', 双板新手:'新手', 犁式:'新手',
  双板自由式:'自由式', 搓雪小回转:'小回转',
  换刃:'普通滑手', 走刃:'普通滑手', 正常滑行:'普通滑手', 平行式:'普通滑手',
}
export type Spray = 'fan' | 'edge' | 'pivot' | 'spin' | 'glide'

// Typical fall-line speed, lateral amplitude and angular frequency (metres, radians, seconds).
export const styleData:Record<Style,[number,number,number,Spray]>={
  新手推坡:[3.45,.63,1.18,'fan'],
  落叶飘:[3.7,3.74,.93,'fan'],
  换刃:[5.9,2.5,1.37,'pivot'],
  走刃:[8.25,3.3,1.14,'edge'],
  正常滑行:[6.6,1.75,1.03,'glide'],
  搓雪小回转:[6.4,1.18,3.77,'pivot'],
  平花:[6.8,1.55,1.41,'spin'],
  八字刻滑:[8.4,3.52,1.64,'edge'],
  一顺刻滑:[9.8,4.52,1.15,'edge'],
  贴地刻滑:[8.9,4.1,1.36,'edge'],
  双板新手:[3.9,.96,1.65,'fan'],
  犁式:[4.7,1.98,1.18,'fan'],
  平行式:[6.9,2.58,1.43,'glide'],
  双板自由式:[8.6,2.14,1.39,'spin'],
  双板刻滑:[10.1,3.67,1.61,'edge'],
}

// The board changes edges in the middle of the S and lays over at each apex.
// Signed depth drives the pose, the approach warning and the collision shape.
export function carveDepth(phase:number){
  const turn=-Math.sin(phase)
  const t=Math.min(1,Math.max(0,(Math.abs(turn)-.22)/.59))
  return Math.sign(turn)*t*t*(3-2*t)
}
export const LOW_CARVE=.76

export function styleMotion(r:Rider) {
  const cycle=Math.sin(r.phase), sweep=Math.cos(r.phase)
  const bank=-cycle
  const lateral=-Math.atan2(r.vx,r.speed+.3)
  let yaw=lateral,lean=bank*.32,crouch=.24,wedge=0,lift=0,spin=0,press=0,spread=0
  let stance=1.18, arms=0, counter=0, pitch=0, carve=0
  const trail=styleData[r.style][3]
  if(r.behavior!=='cruise')return {yaw,lean:0,crouch,wedge,lift,spin,press,spread,stance,arms,counter,pitch,trail,carve}
  switch(r.style){
    case '新手推坡':
      yaw=-Math.PI/2+.12*sweep;lean=-.2;stance=1.53;arms=.8;crouch=.44+.2*cycle
      break
    case '落叶飘':
      yaw=-Math.PI/2+.36*sweep;lean=-.24;stance=1.46;counter=-.26*sweep;arms=.56;crouch=.25+.24*Math.abs(cycle)
      break
    case '换刃':
      yaw=lateral-.38*sweep;lean=bank*.8;crouch=.18+.43*Math.abs(bank);arms=.49
      break
    case '走刃':
      lean=bank*.94;crouch=.25+.38*Math.abs(bank);counter=.14*cycle
      break
    case '搓雪小回转':
      yaw=lateral-.47*sweep;counter=.57*sweep;lean=bank*.61;crouch=.46+.24*Math.abs(bank);arms=.42
      break
    case '八字刻滑':
      lean=bank*1.12;stance=1.43;spread=.36;crouch=.35+.5*Math.abs(bank);counter=.28*sweep
      break
    case '一顺刻滑':
      lean=bank*1.32;stance=.74;spread=.12;crouch=.48+.42*Math.abs(bank);arms=.22
      break
    case '贴地刻滑':
      carve=carveDepth(r.phase)
      lean=bank*.86;stance=.84;spread=.13;crouch=.35+.32*Math.abs(bank);arms=.37;counter=.16*sweep
      break
    case '双板新手':
      wedge=.52+.28*sweep;lean=.17*Math.sin(r.phase*3.4);arms=.85
      yaw+=.13*Math.sin(r.phase*2.65);crouch=.12+.15*cycle
      break
    case '犁式':
      wedge=.93+.07*cycle;lean=bank*.31;arms=.27;crouch=.41
      break
    case '平行式':
      lean=bank*.55;crouch=.26+.15*Math.abs(bank);counter=-yaw*.56
      break
    case '双板刻滑':
      lean=1.23*bank;crouch=.31+.48*Math.abs(bank);counter=-yaw*.81;arms=.24
      break
    case '平花':
    case '双板自由式': {
      const ski=r.style==='双板自由式'
      const t=(r.phase%(Math.PI*2))/(Math.PI*2)
      const len=ski?.192:.24, u=(t-.31)/len
      const ahead=t>.19 && t<.31
      const progress=Math.max(0,Math.min(1,u))
      const wave=Math.sin(progress*Math.PI)
      spin=(r.id%2?1:-1)*2*Math.PI*(progress-.071*Math.sin(2*Math.PI*progress))
      yaw+=spin
      lift=(ski?1.04:.345)*4*progress*(1-progress)
      press=ski?0:.23*Math.sin(2*progress*Math.PI)
      pitch=ski?.25*Math.sin(2*progress*Math.PI):press
      crouch=ahead?.34+(t-.19)*4:.28+wave*.48
      counter=-.58*wave;arms=wave
      break
    }
    case '正常滑行': lean=bank*.29;crouch=.19+.08*sweep
  }
  return {yaw,lean,crouch,wedge,lift,spin,press,spread,stance,arms,counter,pitch,trail,carve}
}
export type Technique=ReturnType<typeof styleMotion>

export function speedAt(r:Rider){
  const turn=Math.abs(Math.sin(r.phase))
  switch(r.style){
    case '新手推坡':return r.cruise*(.91+.24*Math.sin(r.phase*2))
    case '落叶飘':return r.cruise*(.78+.37*turn)
    case '双板新手':return r.cruise*(1-.38*turn)
    case '搓雪小回转':return r.cruise*(1-.14*turn)
    case '贴地刻滑':return r.cruise*(1.08-.21*turn*turn)
    case '双板刻滑':case '八字刻滑':case '一顺刻滑':return r.cruise*(.8+.28*turn)
    default:return r.cruise
  }
}
