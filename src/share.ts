import type { Run } from './game'
import { locale, t } from './i18n'

const fallback='保存或长按图片，再发到微信或 Instagram。'
const lime='#deff34', white='#ffffff', ice='#c0d7ef'
const numberFont=(size:number)=>'italic 800 '+size+'px "Barlow Condensed", sans-serif'
const family='system-ui, sans-serif'

async function posterBlob(run:Run,photo:HTMLCanvasElement,qr:HTMLImageElement){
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
  c.save()
  c.clip(new Path2D('M500 0H1080V763L385 816Z'))
  c.drawImage(photo,360,0)
  c.restore()
  fill('M487 0H504L389 816L371 818Z',lime)
  fill('M371 817L1080 759V772L369 830Z',lime)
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
  return new Promise<Blob>((resolve,reject)=>card.toBlob(b=>b?resolve(b):reject(new Error('PNG export failed')),'image/png'))
}

export class RunShare {
  readonly dialog=document.querySelector<HTMLDialogElement>('#shareDialog')!
  private readonly photo=document.createElement('canvas')
  private captured=-1
  private readonly preview=document.querySelector<HTMLImageElement>('#poster')!
  private readonly save=document.querySelector<HTMLAnchorElement>('#saveImage')!
  private readonly send=document.querySelector<HTMLButtonElement>('#sendImage')!
  private readonly link=document.querySelector<HTMLAnchorElement>('#playLink')!
  private readonly hint=document.getElementById('shareHint')!
  private generation=0

  constructor(){
    document.getElementById('closeShare')!.onclick=()=>this.dialog.close()
    document.getElementById('copyLink')!.onclick=async()=>{
      try{
        await navigator.clipboard.writeText(this.link.href)
        this.hint.textContent=t('已复制游戏链接')
      }catch{
        this.hint.textContent=this.link.href
      }
    }
    this.dialog.onclose=()=>{
      this.generation++
      URL.revokeObjectURL(this.preview.src)
      this.preview.removeAttribute('src')
      this.save.removeAttribute('href')
      this.send.onclick=null
    }
  }

  reset(){
    this.captured=-1
    this.photo.width=0
  }

  // Copy just the opening run and first takedown before WebGL clears the frame.
  capture(run:Run,world:HTMLCanvasElement){
    if(this.captured>0 || (this.captured===0 && (!run.hits || run.since<.18)))return
    if(this.captured<0 && run.p.s<8 && run.phase!=='over')return
    this.captured=run.hits
    const w=world.width,h=world.height,scale=Math.max(720/w,840/h)
    this.photo.width=720
    this.photo.height=840
    this.photo.getContext('2d')?.drawImage(world,(720-w*scale)/2,(840-h*scale)*.73,w*scale,h*scale)
  }

  async open(run:Run){
    const generation=++this.generation
    this.preview.hidden=this.send.hidden=this.save.hidden=true
    this.hint.textContent=t('正在生成战绩图片…')
    this.dialog.showModal()
    try{
      const blob=await posterBlob(run,this.photo,this.link.querySelector('img')!)
      if(!this.dialog.open || generation!==this.generation)return
      this.preview.src=this.save.href=URL.createObjectURL(blob)
      this.save.download='Alpine-Rush-'+run.score+'.png'
      this.preview.hidden=this.save.hidden=false
      this.hint.textContent=t(fallback)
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
