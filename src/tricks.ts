// The spin is relative to the skis' line of travel. Steering still determines
// lateral momentum and the camera never follows the extra revolution.
export class AirSpin {
  private hold=0
  private duration=0
  private progress=0
  direction=0

  get angle(){
    const t=this.progress
    return this.direction*2*Math.PI*(t*t*(3-2*t))
  }

  // Draw in the arms as the rotation speeds up and extend them to land.
  get pose(){
    const t=this.progress
    return this.direction*4*t*(1-t)
  }

  reset(){
    this.hold=this.duration=this.progress=this.direction=0
  }

  step(steer:number,dt:number,vy:number,clearance:number,gravity:number){
    if(this.progress===1)return
    if(!this.direction){
      // Allow a little sensor jitter once the skier commits to one side.
      const continuing=steer*this.hold>0
      if(Math.abs(steer)<(continuing?.4:.5)){
        this.hold=0
        return
      }
      this.hold=(continuing?this.hold:0)+Math.sign(steer)*dt
      if(Math.abs(this.hold)<.12)return
    }
    const remaining=(vy+Math.sqrt(vy*vy+2*gravity*Math.max(0,clearance)))/gravity
    if(!this.direction){
      // Late corrections and very short drops off the side of a jump stay ordinary turns.
      if(remaining<.39)return
      this.direction=Math.sign(steer)
      // Leave room for a higher landing on a drift or the face of a ramp.
      this.duration=Math.max(.31,Math.min(.76,remaining-.17))
    }
    // A rising snowbank can shorten the flight. A rebound may extend it,
    // but cannot slow down, reverse or retrigger a committed spin.
    const catchUp=(1-this.progress)/Math.max(dt,remaining-.045)
    this.progress=Math.min(1,this.progress+dt*Math.max(1/this.duration,catchUp))
  }
}
