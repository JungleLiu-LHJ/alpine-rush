import type { Run } from './game'
import { locale, t } from './i18n'
import { Highlight } from './highlight'
import { canMakeLivePhoto, encodeLivePhoto } from './livePhoto'

const fallback='保存或长按图片，再发到微信或 Instagram。'
const lime='#deff34', white='#ffffff', ice='#c0d7ef'
const numberFont=(size:number)=>'italic 800 '+size+'px "Barlow Condensed", sans-serif'
const family='system-ui, sans-serif'

async function poster(run:Run,qr:HTMLImageElement,distance?:number){
  await Promise.all([document.fonts.load(numberFont(96)),document.fonts.load('48px "Racing Sans One"'),qr.decode()])
  const card=document.createElement('canvas')
  card.width=1080
  card.height=1350
  const c=card.getContext('2d')!
  function text(value:string|number,x:number,y:number,font:string,color=white,width=960){
    c.fillStyle=color
    c.font=font
    c.fillText(String(value),x,y,width)
  }
  function fill(path:string,color:string){
    c.fillStyle=color
    c.fill(new Path2D(path))
  }
  const background=c.createLinearGradient(0,0,490,1350)
  background.addColorStop(0,'#164572')
  background.addColorStop(.65,'#0e2743')
  background.addColorStop(1,'#08192f')
  c.fillStyle=background
  c.fillRect(0,0,1080,1350)
  fill('M56 95L94 45L107 66L99 77L92 67L71 95Z',lime)
  fill('M83 95L118 49L145 95H130L117 71L102 95Z',white)
  text('ALPINE RUSH',158,88,'46px "Racing Sans One"',white,294)
  if(locale!=='en')text(t('雪道狂飙'),58,148,'italic 900 40px '+family,white,380)

  const stats=[
    [t('得分'),run.score,252,394,155,lime],
    [t('滑行距离'),Math.floor(run.p.s)+' m',478,578,96,white],
    [t('击倒人数'),run.hits,667,768,96,white],
  ] as const
  for(const [label,value,y,baseline,size,color] of stats){
    text(label,60,y,'bold 36px '+family,ice,300)
    text(value,55,baseline,numberFont(size),color,330)
  }
  text(t('本局创飞'),60,904,'italic 900 44px '+family,lime,550)
  let y=970
  for(const [group,count] of Object.entries(run.hitsByGroup)){
    text(t(group),60,y,'600 34px '+family,white,420)
    c.textAlign='right'
    text(count,586,y,numberFont(44),count?lime:ice,96)
    c.textAlign='left'
    c.fillStyle='#ffffff30'
    c.fillRect(60,y+14,526,2)
    y+=62
  }
  c.drawImage(qr,692,884,328,328)
  c.textAlign='center'
  text(t('扫码开滑'),856,1275,'bold 36px '+family,white,346)
  // The photo window is the only moving part of the poster.
  return (photo:HTMLCanvasElement)=>{
    c.textAlign='left'
    c.save()
    c.clip(new Path2D('M500 0H1080V763L385 816Z'))
    c.drawImage(photo,360,0,720,840)
    c.restore()
    fill('M487 0H504L389 816L371 818Z',lime)
    fill('M371 817L1080 759V772L369 830Z',lime)
    if(distance!==undefined){
      fill('M554 46H1080V128H542Z','#08192fe6')
      text(t('最远创飞'),578,100,'bold 34px '+family,white,272)
      c.textAlign='right'
      text(distance.toFixed(1)+' m',1040,106,numberFont(54),lime,177)
    }
    return card
  }
}

function snapshot(world:HTMLCanvasElement,width:number,photo=document.createElement('canvas')){
  if(photo.width!==width){
    photo.width=width
    photo.height=width*7/6
  }
  const w=world.width,h=world.height,scale=Math.max(width/w,photo.height/h)
  photo.getContext('2d')?.drawImage(world,(width-w*scale)/2,(photo.height-h*scale)*.73,w*scale,h*scale)
  return photo
}

export class RunShare {
  readonly dialog=document.querySelector<HTMLDialogElement>('#shareDialog')!
  highlight=new Highlight<HTMLCanvasElement>()
  private photo?:HTMLCanvasElement
  private readonly video=document.querySelector<HTMLVideoElement>('#livePreview')!
  private readonly toggle=document.querySelector<HTMLButtonElement>('#liveToggle')!
  private readonly sendLive=document.querySelector<HTMLButtonElement>('#sendLive')!
  private readonly archive=document.querySelector<HTMLAnchorElement>('#saveLive')!
  private readonly copy=document.getElementById('copyLink')!
  private task?:AbortController
  private readonly preview=document.querySelector<HTMLImageElement>('#poster')!
  private readonly save=document.querySelector<HTMLAnchorElement>('#saveImage')!
  private readonly send=document.querySelector<HTMLButtonElement>('#sendImage')!
  private readonly link=document.querySelector<HTMLAnchorElement>('#playLink')!
  private readonly hint=document.getElementById('shareHint')!
  private generation=0

  constructor(){
    document.getElementById('closeShare')!.onclick=()=>this.dialog.close()
    this.copy.onclick=async()=>{
      try{
        await navigator.clipboard.writeText(this.link.href)
        this.hint.textContent=t('已复制游戏链接')
      }catch{
        this.hint.textContent=this.link.href
      }
    }
    this.dialog.onclose=()=>{
      this.generation++
      this.task?.abort()
      this.toggle.onclick=null
      this.sendLive.onclick=null
      this.video.pause()
      URL.revokeObjectURL(this.video.src)
      URL.revokeObjectURL(this.archive.href)
      this.video.removeAttribute('src')
      this.video.load()
      this.archive.removeAttribute('href')
      URL.revokeObjectURL(this.preview.src)
      this.preview.removeAttribute('src')
      this.save.removeAttribute('href')
      this.send.onclick=null
    }
  }

  reset(){
    this.highlight=new Highlight()
    this.photo=undefined
  }

  capture(run:Run,world:HTMLCanvasElement,seconds:number){
    const over=run.phase==='over'
    if(!this.photo && (run.p.s>=8 || over))this.photo=snapshot(world,720)
    const near=run.phase==='running' && run.riders.some(r=>!r.fall && Math.abs(r.x-run.p.x)<4 && r.s>=run.p.s && r.s-run.p.s<13)
    this.highlight.sample(seconds,near,over,reuse=>snapshot(world,432,reuse))
  }

  private mode(live:boolean){
    this.toggle.setAttribute('aria-pressed',String(live))
    this.toggle.querySelector('span')!.textContent=t(live?'返回图片':'实况照片')
    this.preview.hidden=this.save.hidden=this.copy.hidden=live
    this.send.hidden=live || !this.send.onclick
    this.video.hidden=!live
    this.sendLive.hidden=!live || !this.sendLive.onclick
    this.archive.hidden=!live || !!this.sendLive.onclick
    if(!live)this.video.pause()
    this.hint.textContent=!this.sendLive.hidden?t('在分享菜单中选「存储 2 个项目」，再到「照片」查看是否有 LIVE 标记。'):
      live?t('解压后将 JPG 和 MOV 一起导入 Mac「照片」，再同步到 iPhone。'):
      this.send.hidden?t(fallback):t('在分享菜单中选择微信或 Instagram，也可以先保存图片。')
  }

  private async enableLive(draw:(photo:HTMLCanvasElement)=>HTMLCanvasElement,generation:number){
    const ios=/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)
    if(ios && (!navigator.share || !navigator.canShare || !window.File))return
    const clip=this.highlight.best
    if(!clip || clip.frames.length<3 || !await canMakeLivePhoto() || generation!==this.generation)return
    this.toggle.hidden=false
    this.toggle.onclick=async()=>{
      if(!this.video.hidden){this.mode(false);return}
      const task=this.task=new AbortController()
      this.toggle.disabled=true
      try{
        if(!this.video.src){
          this.hint.textContent=t('正在生成实况照片…')
          const pair=await encodeLivePhoto(clip.frames.length,clip.cover,i=>draw(clip.frames[i].image),task.signal)
          if(task.signal.aborted)return
          if(ios){
            const files=pair.files()
            if(!navigator.canShare({files}))throw new Error('Paired files unsupported')
            // Keep the native share call on a fresh tap after encoding finishes.
            this.sendLive.onclick=async()=>{
              try{await navigator.share({files})}
              catch(error){
                if(generation!==this.generation || this.video.hidden || (error instanceof DOMException && error.name==='AbortError'))return
                this.mode(false)
                this.toggle.hidden=true
                this.hint.textContent=t('无法分享实况照片，已切回图片。')
              }
            }
          }else{
            this.archive.href=URL.createObjectURL(pair.archive())
            this.archive.download=pair.name+'.zip'
          }
          this.video.src=URL.createObjectURL(pair.movie)
        }
        this.mode(true)
        await this.video.play()
      }catch{
        if(task.signal.aborted)return
        this.mode(false)
        this.toggle.hidden=true
        this.hint.textContent=t('无法生成实况照片，已切回图片。')
      }finally{
        if(!task.signal.aborted)this.toggle.disabled=false
      }
    }
  }

  async open(run:Run){
    const generation=++this.generation
    this.toggle.disabled=false
    this.copy.hidden=false
    this.sendLive.hidden=this.preview.hidden=this.send.hidden=this.save.hidden=this.toggle.hidden=this.video.hidden=this.archive.hidden=true
    this.hint.textContent=t('正在生成战绩图片…')
    this.dialog.showModal()
    try{
      const best=this.highlight.best
      const draw=await poster(run,this.link.querySelector('img')!,best?.flight.distance)
      const card=draw(best?best.frames[best.cover].image:this.photo!)
      const blob=await new Promise<Blob>((resolve,reject)=>card.toBlob(b=>b?resolve(b):reject(new Error('PNG export failed'))))
      if(!this.dialog.open || generation!==this.generation)return
      this.preview.src=this.save.href=URL.createObjectURL(blob)
      this.save.download='Alpine-Rush-'+run.score+'.png'
      this.mode(false)
      void this.enableLive(draw,generation)
      if(!navigator.share || !navigator.canShare || !window.File)return
      const files=[new File([blob],this.save.download,{type:blob.type})]
      if(!navigator.canShare({files}))return
      this.send.hidden=false
      this.hint.textContent=t('在分享菜单中选择微信或 Instagram，也可以先保存图片。')
      // Share the file synchronously on a fresh tap to preserve user activation.
      this.send.onclick=async()=>{
        try{await navigator.share({files})}
        catch(error){
          if(generation===this.generation && !(error instanceof DOMException && error.name==='AbortError')){
            this.hint.textContent=t(fallback)
          }
        }
      }
    }catch{
      if(generation===this.generation && this.preview.hidden)this.hint.textContent=t('图片生成失败，请重试或复制游戏链接。')
    }
  }
}
