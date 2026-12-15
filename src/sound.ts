import type {Run, Feedback} from './game'
import {calls} from './announcer'

// Embed the short clips so even file:// play needs no network or device voices.
const clips=import.meta.glob<string>('./voices/*.mp3',{eager:true,query:'?inline',import:'default'})

export class SnowSound {
  on=true
  private context?:AudioContext
  private buffer?:AudioBuffer
  private wind?:GainNode
  private filter?:BiquadFilterNode
  private engine?:{source:AudioBufferSourceNode;gain:GainNode}
  private voices=new Map<string,Promise<AudioBuffer|undefined>>()
  private voice?:AudioBufferSourceNode
  private sequence=0
  stopVoice(){
    this.sequence++
    this.voice?.stop()
    this.voice=undefined
  }
  async announce(title:string){
    const c=this.context
    if(!title||!this.on||!c)return
    this.stopVoice()
    const sequence=this.sequence
    const buffer=await this.voices.get(title)
    if(!buffer||sequence!==this.sequence)return
    const voice=this.voice=c.createBufferSource()
    voice.buffer=buffer
    voice.connect(c.destination)
    voice.start(c.currentTime+.06)
  }
  enable(){
    if(!this.on||!window.AudioContext)return
    if(this.context){void this.context.resume();return}
    const c=this.context=new AudioContext()
    void c.resume()
    for(const key of calls){
      const url=clips[`./voices/${key.toLowerCase().replaceAll(' ','-')}.mp3`]
      if(!url)continue
      const bytes=Uint8Array.from(atob(url.split(',')[1]),ch=>ch.charCodeAt(0))
      this.voices.set(key,c.decodeAudioData(bytes.buffer).catch(error=>{
        console.warn(key,error)
        return undefined
      }))
    }
    const buf=this.buffer=c.createBuffer(1,c.sampleRate*3,c.sampleRate)
    const data=buf.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    this.wind=c.createGain()
    this.wind.gain.value=0
    this.filter=c.createBiquadFilter()
    this.filter.type='lowpass'
    this.filter.Q.value=-3
    const source=c.createBufferSource()
    source.buffer=buf;source.loop=true
    source.connect(this.filter).connect(this.wind).connect(c.destination)
    source.start()
  }
  update(run:Run){
    if(!this.context||!this.wind||!this.filter)return
    const t=this.context.currentTime
    const p=run.p
    const amount=this.on && run.phase==='running'?p.speed/23:0
    this.wind.gain.setTargetAtTime(amount*(p.flight?.076:.17+Math.abs(p.edge)*.073+p.loose*.088),t,.08)
    const spray=p.slide?Math.max(0,Math.min(1,(p.speed-15)/5)):0
    this.filter.frequency.setTargetAtTime(460+(run.boost?740:0)+(p.flight?0:1130*Math.abs(p.edge)+740*p.loose+spray*1480),t,.09)
    const vehicle=run.snowmobile
    if(this.on && vehicle && run.phase==='running' && this.buffer){
      // Short, filtered bursts of the existing snow noise make a rough engine rumble.
      if(!this.engine){
        const source=this.context.createBufferSource(),gain=this.context.createGain()
        const filter=this.context.createBiquadFilter()
        source.buffer=this.buffer
        source.loop=true
        source.loopEnd=.029
        filter.type='lowpass'
        filter.frequency.value=510
        gain.gain.value=0
        source.connect(filter).connect(gain).connect(this.context.destination)
        source.start()
        this.engine={source,gain}
      }
      const gap=vehicle.s-p.s
      const distance=Math.hypot(gap,vehicle.x-p.x)
      this.engine.gain.gain.setTargetAtTime(.72/(1+(distance/19)**2),t,.05)
      this.engine.source.playbackRate.setTargetAtTime(vehicle.speed/24*(gap>0?1.16:.87),t,.04)
    }else if(this.engine){
      this.engine.gain.gain.setTargetAtTime(0,t,.018)
      this.engine.source.stop(t+.1)
      this.engine=undefined
    }
  }
  event(event:Feedback){
    const {type}=event
    const c=this.context
    if(!this.on||!c||!this.buffer||type==='warn')return
    if(type==='hit'||type==='crash'){
      const force=event.type==='hit'?event.impact.force:1.2
      // Short, broadband crack of compacted snow and a heavier, low-frequency body impact.
      for(const [freq,delay,gain,length] of [[6100,0,.29,.068],[268,.017,1.5,.24],[1220,.057,.31,.27]]){
        const start=c.currentTime+delay
        const noise=c.createBufferSource(),eq=c.createBiquadFilter(),amp=c.createGain()
        noise.buffer=this.buffer
        eq.type='lowpass'
        eq.Q.value=1.5
        eq.frequency.setValueAtTime(freq,start)
        eq.frequency.exponentialRampToValueAtTime(freq*.24,start+length)
        amp.gain.setValueAtTime(.001,start)
        amp.gain.exponentialRampToValueAtTime(gain*Math.min(1.6,force),start+.004)
        amp.gain.exponentialRampToValueAtTime(.001,start+length)
        noise.connect(eq).connect(amp).connect(c.destination)
        noise.start(start,Math.random()*2);noise.stop(start+length)
      }
      return
    }
    const src=c.createBufferSource()
    src.buffer=this.buffer
    const gain=c.createGain(),filter=c.createBiquadFilter()
    const hard=type==='land'||type==='fence'
    const t=c.currentTime, duration=type==='slide'?.56:.33
    filter.type='lowpass'
    filter.frequency.value=hard?910:2600
    filter.frequency.exponentialRampToValueAtTime(hard?70:320,t+duration)
    gain.gain.value=hard?.66:.26
    gain.gain.exponentialRampToValueAtTime(.001,t+duration)
    src.connect(filter).connect(gain).connect(c.destination)
    src.start();src.stop(t+duration)
  }
}
