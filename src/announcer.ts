export const calls=['First Blood','Double Kill','Triple Kill','Ultra Kill','Rampage']
export const CHAIN_TIME=5
export function callout(hits:number,combo:number) {
  return hits===1?calls[0]:combo>=2?calls[Math.min(combo,5)-1]:''
}

// The announcer uses the device voice and needs no external audio files.
export class Announcer {
  private spoken=false
  private synth=window.speechSynthesis
  constructor(){this.synth?.getVoices()}
  stop(){
    if(this.spoken)this.synth?.cancel()
    this.spoken=false
  }
  play(title:string){
    if(!title)return
    this.stop()
    if(!this.synth||!window.SpeechSynthesisUtterance)return
    const voices=this.synth.getVoices().filter(v=>v.localService && /^en[-_]/i.test(v.lang))
    const line=new SpeechSynthesisUtterance(title+'!')
    line.lang='en-US'
    line.voice=voices.find(v=>/^(Alex|Daniel|Reed|Evan|Aaron|Rocko|Microsoft David)/.test(v.name))??voices[0]??null
    line.pitch=.68
    line.rate=.89
    line.volume=1
    this.spoken=true
    this.synth.speak(line)
  }
}
