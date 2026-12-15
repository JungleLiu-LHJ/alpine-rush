import type {Impact} from './game'

export const fps=15
type Frame<T>={time:number; image:T}
type Clip<T>={
  flight:NonNullable<Impact['flight']>
  frames:Frame<T>[]
  start:number
  stop:number
  cover:number
}

// Overlapping hits share the same short sequence of real frames. Only the
// winning clip survives after landing. No video encoding during play.
export class Highlight<T>{
  private time=0
  private next=0
  private history:Frame<T>[]=[]
  private pending:Clip<T>[]=[]
  best?:Clip<T>

  hit(impact:Impact){
    const flight=impact.flight={distance:0,landed:false}
    const frames=this.history.filter(frame=>frame.time>=this.time-.42)
    this.pending.push({flight,frames,start:this.time,stop:this.time+2,cover:-1})
    this.next=this.time
  }

  sample(seconds:number,approaching:boolean,over:boolean,snapshot:(reuse?:T)=>T){
    this.time+=seconds
    if(!this.pending.length && !approaching)return
    if(!over && this.time<this.next)return
    this.next=Math.max(this.next,this.time-1/60)+1/fps
    // Reuse graphics surfaces on long runs without writing into a saved clip.
    let reuse:T|undefined
    while(this.history.length && this.history[0].time<this.time-.42){
      const old=this.history.shift()!
      if(!this.best?.frames.includes(old) && !this.pending.some(clip=>clip.frames.includes(old)))reuse=old.image
    }
    const frame={time:this.time,image:snapshot(reuse)}
    this.history.push(frame)
    for(let i=this.pending.length-1;i>=0;i--){
      const clip=this.pending[i]
      clip.frames.push(frame)
      if(clip.cover<0 && this.time-clip.start>=.4)clip.cover=clip.frames.length-1
      if(clip.flight.landed)clip.stop=Math.min(clip.stop,this.time+.34)
      if(!over && this.time<clip.stop)continue
      this.pending.splice(i,1)
      if(clip.cover<0)clip.cover=clip.frames.length-1
      if(!this.best || clip.flight.distance>this.best.flight.distance)this.best=clip
    }
    if(over)this.history=[]
  }
}
