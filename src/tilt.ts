import {t} from './i18n'
// Project gravity onto the screen's horizontal axis, even after rotation.
export function roll(beta:number,gamma:number,angle:number) {
  const k=Math.PI/180
  const x=Math.sin(gamma*k)*Math.cos(beta*k)*Math.cos(angle*k)+Math.sin(beta*k)*Math.sin(angle*k)
  return Math.asin(Math.max(-1,Math.min(1,x)))/k
}

export function tiltSteer(tilt:number) {
  return Math.sign(tilt)*Math.min(1,Math.max(0,Math.abs(tilt)-2.3)/17)
}

type OrientationAPI=typeof DeviceOrientationEvent & {requestPermission?:()=>Promise<string>}
export class Tilt {
  enabled=false
  direction=0
  // Preselect on touch devices. Wait for the start gesture before requesting access.
  private selected=matchMedia('(pointer: coarse)').matches && window.isSecureContext && !!window.DeviceOrientationEvent
  private pending?:Promise<void>
  private calibrate=true
  private zero=0
  private last=0
  private timer=0
  private angle=0
  constructor(private button:HTMLElement,private notify:(message:string)=>void){
    button.onclick=()=>{
      if(this.pending)return
      if(this.selected){this.stop('已切换回触控转向');return}
      this.selected=true
      this.prepare()
    }
    this.refresh()
    window.addEventListener('orientationchange',this.reset)
    screen.orientation?.addEventListener('change',this.reset)
    document.addEventListener('visibilitychange',this.reset)
  }
  refresh(){
    this.button.setAttribute('aria-pressed',String(this.selected))
    this.button.title=t(this.selected?'关闭重力转向':'开启重力转向')
    this.button.setAttribute('aria-label',this.button.title)
  }
  private reset=()=>{
    document.body.classList.remove('tilt-ready')
    this.calibrate=true
    this.direction=0
    this.last=0
  }
  private read=(e:DeviceOrientationEvent)=>{
    if(e.gamma==null || e.beta==null||!this.enabled || document.hidden)return
    const angle=screen.orientation?.angle??window.orientation??0
    if(angle!==this.angle)this.reset()
    this.angle=angle
    const value=roll(e.beta,e.gamma,angle)
    if(!Number.isFinite(value))return
    const now=performance.now()
    if(this.calibrate){
      this.zero=value
      this.calibrate=false
      document.body.classList.add('tilt-ready')
      this.notify('已校准 · 左右倾斜手机转向')
      clearTimeout(this.timer)
    }
    const target=tiltSteer(value-this.zero)
    this.direction+=(target-this.direction)*(1-Math.exp(-Math.max(8,now-this.last)/62))
    this.last=now
  }
  private stop(message:string){
    window.removeEventListener('deviceorientation',this.read)
    clearTimeout(this.timer)
    this.selected=this.enabled=false
    this.reset()
    this.refresh()
    this.notify(message)
  }
  prepare(){
    if(!this.selected || this.enabled)return
    return this.pending??=this.enable().finally(()=>{this.pending=undefined})
  }
  private async enable(){
    if(!window.isSecureContext){this.stop('重力转向需要 HTTPS，当前可用触控');return}
    const api=window.DeviceOrientationEvent as OrientationAPI|undefined
    if(!api){this.stop('浏览器不支持方向传感器，请用触控');return}
    try {
      if(api.requestPermission && await api.requestPermission()!=='granted'){
        this.stop('未获得方向权限，请用触控');return
      }
      this.reset()
      this.enabled=true
      this.refresh()
      this.notify('保持平稳，正在校准…')
      window.addEventListener('deviceorientation',this.read)
      this.timer=window.setTimeout(()=>{
        if(this.calibrate)this.stop('未收到方向数据，请用触控')
      },2600)
    }catch{this.stop('未获得方向权限，请用触控')}
  }
}
