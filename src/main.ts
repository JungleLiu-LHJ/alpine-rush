import {browserLocale,locale,locales,setLocale,t} from './i18n'
import {CHAIN_TIME} from './announcer'
import {Tilt} from './tilt'
import {colors, names, shapes} from './route'
import './style.css'
import { TextureLoader } from 'three'
import { Run, neutral, clamp, BOOST_TIME, type Feedback, type Rider } from './game'
import { View } from './view'
import { SnowSound } from './sound'
import { RunShare } from './share'

const el=(id:string)=>document.getElementById(id)!
function show(id:string,visible:boolean){
  const node=el(id)
  if(node.hidden===visible)node.hidden=!visible
}
const label=(id:string,value:string|number)=>{
  const node=el(id),text=String(value)
  if(node.textContent===text)return false
  node.textContent=text
  return true
}
function setIcon(id:string,icon:string,text:string){
  el(id).querySelector('use')!.setAttribute('href','#'+icon)
  el(id).title=text
  el(id).setAttribute('aria-label',text)
}
for(let i=0;i<=40;i++){
  const angle=(i/40*252-126)*Math.PI/180
  const r=i%5?67:63
  const line=document.createElementNS('http://www.w3.org/2000/svg','line')
  line.setAttribute('x1',String(90+Math.sin(angle)*r))
  line.setAttribute('y1',String(90-Math.cos(angle)*r))
  line.setAttribute('x2',String(90+Math.sin(angle)*70))
  line.setAttribute('y2',String(90-Math.cos(angle)*70))
  line.setAttribute('stroke-width',i%5?'1.4':'2')
  el('ticks').appendChild(line)
}
let messageTimer=0
const tilt=new Tilt(el('tilt'),message=>{
  label('message',t(message))
  show('message',true)
  clearTimeout(messageTimer)
  messageTimer=window.setTimeout(()=>show('message',false),1800)
})
const sound=new SnowSound()
const share=new RunShare()
let slowMotion=0,starting=false
const keys=new Set<string>()
const pointers=new Map<number,string>()
const steer=neutral()
let view:View,run=new Run()
let drag:{id:number;x:number;y:number;turn:number;speed:number}|undefined
let best=0, bestDistance=0,dialog='',returnTo='ready'
try{
  best=Number(localStorage.getItem('rush-score'))||0
  bestDistance=Number(localStorage.getItem('rush-distance'))||0
  sound.on=localStorage.getItem('rush-sound')!=='0'
}catch{/* Private browsing may block local storage. */}

const refreshAudio=()=>setIcon('audio',sound.on?'sound-on':'sound-off',sound.on?t('关闭音效'):t('打开音效'))
// Keep references to the original text nodes so replacing copy preserves icons and controls.
const language=el('language') as HTMLSelectElement
const copy=new Map<Node,string>()
for(const root of document.querySelectorAll('title, #world, #hud, #veil, #shareDialog, #loader')){
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  while(walker.nextNode()){
    const node=walker.currentNode
    if(node.parentElement?.closest('select'))continue
    if(/\p{Script=Han}/u.test(node.nodeValue!))copy.set(node,node.nodeValue!)
  }
  for(const element of [root,...root.querySelectorAll('[title],[aria-label],[alt]')]){
    for(const name of ['title','aria-label','alt']){
      const attr=element.getAttributeNode(name)
      if(attr)copy.set(attr,attr.value)
    }
  }
}
function refreshLanguage(){
  document.documentElement.lang=locale
  language.value=locale
  for(const [node,source] of copy)node.nodeValue=t(source)
  el('pause').title=t('暂停')+' (Esc)'
  refreshAudio()
  refreshScreen()
  tilt.refresh()
  if(dialog)renderPanel()
}
const defaultLanguage=document.documentElement.dataset.defaultLanguage
let followBrowser=!defaultLanguage
if(defaultLanguage)setLocale(defaultLanguage)
try{
  const saved=localStorage.getItem('rush-language')
  if(saved && locales.some(lang=>lang===saved)){
    followBrowser=false
    setLocale(saved)
  }
}catch{}
function syncBrowserLanguage(){
  if(!followBrowser)return
  setLocale(browserLocale(navigator.languages?.length?navigator.languages:[navigator.language || 'en']))
  refreshLanguage()
}
if(followBrowser)syncBrowserLanguage()
else refreshLanguage()
window.addEventListener('languagechange',syncBrowserLanguage)
language.onchange=()=>{
  followBrowser=false
  setLocale(language.value)
  try{localStorage.setItem('rush-language',locale)}catch{}
  show('message',false)
  el('pop').classList.remove('show')
  refreshLanguage()
  language.blur()
}
function resetInput(){
  keys.clear()
  pointers.clear()
  drag=undefined
  document.querySelectorAll('.held').forEach(b=>b.classList.remove('held'))
  Object.assign(steer,neutral())
}
function updateInput(){
  let left=keys.has('ArrowLeft')||keys.has('KeyA')
  let right=keys.has('ArrowRight')||keys.has('KeyD')
  for(const action of pointers.values()){
    if(action==='left')left=true
    if(action==='right')right=true
  }
  steer.steer=left||right?Number(right)-Number(left):drag?.turn||tilt.direction
  steer.brake=keys.has('KeyS')||(drag?.speed??0)<-.6
  steer.tuck=keys.has('ArrowUp')||keys.has('KeyW')||(drag?.speed??0)>.6
}
function save(){
  best=Math.max(best,run.score)
  bestDistance=Math.max(bestDistance,Math.floor(run.p.s))
  try{
    localStorage.setItem('rush-score',String(best))
    localStorage.setItem('rush-distance',String(bestDistance))
  }catch{}
}
function handle(e:Feedback){
  sound.event(e)
  if(e.type==='land'||e.type==='crash')view.powder.burst(run)
  if(e.type==='fence')view.rebound(run)
  if(e.type==='hit'){
    show('message',false)
    void sound.announce(e.call)
    label('call',t(e.call).toUpperCase())
    show('call',!!e.call)
    view.strike(e.impact)
    share.highlight.hit(e.impact)
    // Keep the rush moving through clustered hits.
    slowMotion=e.impact.boosted?0:.31+.08*e.impact.force
    const pop=el('pop')
    pop.querySelector('b')!.textContent='+'+e.points
    pop.querySelector('span')!.textContent=t(e.title)+(e.combo>1?' ×'+Math.min(e.combo,5):'')
    pop.querySelector('small')!.textContent=t(e.impact.board?'单板':'双板')+' · '+t(e.impact.style!.replace('双板',''))
    pop.classList.remove('show')
    void pop.offsetWidth
    pop.classList.add('show')
  }
}
function sync(){
  document.body.dataset.phase=run.phase
  const live=run.phase==='running'
  const host=dialog?el('panelLanguage'):document.querySelector('nav')!
  if(language.parentElement!==host)host.prepend(language)
  language.hidden=!dialog&&run.phase!=='ready'
  show('intro',run.phase==='ready'&&!dialog)
  show('pause',live)
  show('how',live||run.phase==='ready')
  show('veil',!!dialog)
  el('hud').inert=!!dialog
  if(!live){resetInput();sound.stopVoice()}
  sound.update(run)
}
async function start(retry=false){
  if(!view||starting||(!retry&&run.phase!=='ready'))return
  starting=true
  // Keep both APIs in the user gesture. Don't start moving underneath a permission dialog.
  const permission=tilt.prepare()
  sound.enable()
  if(permission)await permission
  starting=false
  dialog=''
  if(retry){
    share.reset()
    run=new Run()
    sound.stopVoice()
    slowMotion=0
    view.reset()
    el('pop').classList.remove('show')
  }
  run.feedback=handle
  run.start()
  sync()
  if(document.hidden)blur()
}
function openPanel(mode:'help'|'pause'|'over'){
  if(starting||dialog||run.phase==='falling')return
  const end=mode==='over'
  dialog=mode
  returnTo=run.phase
  if(run.phase==='running')run.phase='paused'
  if(end)save()
  sync()
  renderPanel()
  el('action').focus({preventScroll:true})
}
function renderPanel(){
  const guide=dialog==='help', end=dialog==='over'
  label('tag',locale!=='zh-CN'?'ALPINE RUSH':guide?'HOW TO PLAY':end?'RUN COMPLETE':'PAUSED')
  label('heading',guide?t('滑行指南'):end?t('滑行结束'):t('已暂停'))
  label('reason',end?t(run.cause):'')
  label('points',run.score)
  label('length',Math.floor(run.p.s)+' m')
  label('hits',run.hits)
  show('runDetails',end)
  show('shareRun',end)
  show('safety',end)
  if(end){
    const breakdown=el('breakdown')
    breakdown.replaceChildren()
    for(const [group,count] of Object.entries(run.hitsByGroup)){
      const name=document.createElement('dt'),value=document.createElement('dd')
      name.textContent=t(group)
      value.textContent=String(count)
      value.classList.toggle('scored',count>0)
      breakdown.append(name,value)
    }
  }
  label('record',t('个人最佳')+'  '+best+' '+t('分')+'  ·  '+bestDistance+' m')
  label('action',guide?t('知道了'):end?t('再滑一次'):t('继续滑行'))
  show('result',!guide)
  show('guide',guide)
  show('record',!guide)
  show('reason',end)
  show('retry',dialog==='pause')
  show('close',!end)
}
function closePanel(){
  if(dialog==='over'){start(true);return}
  if(!dialog)return
  dialog=''
  if(returnTo==='running')run.phase='running'
  sync()
}
el('start').onclick=()=>start()
el('audio').onclick=()=>{
  sound.on=!sound.on
  if(sound.on)sound.enable()
  else sound.stopVoice()
  sound.update(run)
  refreshAudio()
  try{localStorage.setItem('rush-sound',sound.on?'1':'0')}catch{}
}
el('how').onclick=()=>openPanel('help')
el('pause').onclick=()=>openPanel('pause')
el('close').onclick=closePanel
el('action').onclick=closePanel
el('shareRun').onclick=()=>share.open(run)
el('retry').onclick=()=>start(true)
show('screen',!!document.fullscreenEnabled)
el('screen').onclick=async ()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{show('screen',false)}
}
function refreshScreen(){
  const full=!!document.fullscreenElement
  setIcon('screen',full?'shrink':'expand',full?t('退出全屏'):t('全屏'))
}
document.addEventListener('fullscreenchange',refreshScreen)

const canvas=el('world')
canvas.onpointerdown=e=>{
  if(drag||run.phase!=='running')return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,turn:0,speed:0}
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
  if(!drag || drag.id!==e.pointerId)return
  const range=e.pointerType==='touch'?56:100
  const x=clamp((e.clientX-drag.x)/range,-1,1)
  drag.turn=Math.sign(x)*Math.max(0,(Math.abs(x)-.09)/.91)
  drag.speed=clamp((drag.y-e.clientY)/range,-1,1)
  updateInput()
}
canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=e=>{
  if(drag?.id===e.pointerId){drag=undefined;updateInput()}
}
// Keep the keyboard focused on steering after a mouse click on a toolbar button.
document.addEventListener('click',e=>{
  if(e.detail>0 && document.activeElement instanceof HTMLButtonElement && !dialog)document.activeElement.blur()
})
for(const id of ['left','right','jump','slide']){
  const b=el(id)
  b.onpointerdown=e=>{
    e.preventDefault()
    if(run.phase!=='running')return
    pointers.set(e.pointerId,id)
    b.setPointerCapture(e.pointerId)
    b.classList.add('held')
    if(id==='jump')run.jump()
    if(id==='slide')run.slide()
    updateInput()
  }
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>{
    pointers.delete(e.pointerId)
    b.classList.remove('held')
    updateInput()
  }
}
window.addEventListener('keydown',e=>{
  if(share.dialog.open)return
  if(e.target instanceof HTMLSelectElement || e.target instanceof HTMLAnchorElement)return
  if(e.metaKey||e.altKey||e.ctrlKey||!view)return
  if(!['ArrowLeft','ArrowRight','KeyA','KeyD','ArrowUp','KeyW','KeyS','Space','ArrowDown','Enter','Escape','KeyP'].includes(e.code))return
  if((e.code==='Enter'||e.code==='Space') && document.activeElement instanceof HTMLButtonElement &&
    document.activeElement.matches(':focus-visible') && !e.repeat)return
  e.preventDefault()
  if(e.repeat)return
  if(dialog){
    if(e.code==='Enter'||e.code==='Space'||(dialog!=='over'&&(e.code==='Escape'||e.code==='KeyP')))closePanel()
    return
  }
  if(run.phase==='ready'&&(e.code==='Space'||e.code==='Enter')){start();return}
  if(run.phase!=='running')return
  keys.add(e.code)
  if(e.code==='ArrowDown')run.slide()
  if(e.code==='Space')run.jump()
  if(e.code==='Escape'||e.code==='KeyP')openPanel('pause')
  updateInput()
})
window.addEventListener('keyup',e=>{keys.delete(e.code);updateInput()})
function blur(){
  resetInput()
  if(run.phase==='running')openPanel('pause')
}
window.addEventListener('blur',blur)
document.addEventListener('visibilitychange',()=>{if(document.hidden)blur()})
let resized=false
window.addEventListener('resize',()=>{view?.resize();resized=true})
window.addEventListener('contextmenu',e=>{if(!share.dialog.open)e.preventDefault()})
const skills=[...document.querySelectorAll<HTMLElement>('[data-key]')]
function hud(){
  const p=run.p
  const live=run.phase==='running'
  const rushing=run.boost>0
  const spin=run.spin.direction
  const speed=Math.round(p.speed*3.6)
  label('score',run.score)
  label('distance',Math.floor(p.s))
  if(label('speed',speed)){
    el('meter').style.strokeDasharray=clamp(speed/1.1,1,100)+' 100'
  }
  const chain=live&&run.combo>0
  show('chain',chain)
  if(chain){
    const target=run.rushTarget
    const left=Math.max(0,CHAIN_TIME-run.since)
    show('streak',!target)
    show('rushGoal',!!target)
    if(target){
      label('rushCount',run.combo+'/'+target)
      label('chainTime',(Math.ceil(left*10)/10).toFixed(1)+'s')
    }else label('streak',run.combo+' '+t('连击'))
    el('chain').classList.toggle('urgent',!!target && left<=1.5)
    el('timebar').style.transform='scaleX('+(left/CHAIN_TIME)+')'
  }
  show('surface',live&&!rushing)
  show('rush',live&&rushing)
  if(rushing){
    label('rushTime',(Math.ceil(run.boost*10)/10).toFixed(1)+' s')
    el('rushBar').style.transform='scaleX('+run.boost/BOOST_TIME+')'
  }
  const route=run.route
  const area=route.difficulty(p.s)
  const ground=p.ice>.43?t('冰面'):p.cord>.4?t('面条雪'):p.loose>.34?t('碎雪'):t('压实雪')
  const marker=el('surface')
  const mode=area+ground
  if(marker.dataset.mode!==mode){
    marker.dataset.mode=mode
    marker.firstElementChild!.textContent=shapes[area]+' '+t(names[area])
    marker.children[1].textContent=ground
    marker.firstElementChild!.setAttribute('style','background:'+colors[area])
  }
  label('grade',Math.round(-Math.atan(route.slope(p.s))*180/Math.PI)+'°')
  let warn=''
  let danger:Rider|undefined
  for(const r of run.riders){
    if(r.alert && !r.fall && r.s>p.s-.6 && r.s<(danger?.s??p.s+40))danger=r
  }
  const landing=p.flight && !spin && p.skid>.42
  const edge=route.width(p.s)
  const risk=Math.max(p.risk,p.catchRisk)
  const fork=route.island(p.s+clamp(p.speed*1.78,18,40))>0 && Math.abs(p.x)<3.8
  if(p.stopped)warn=tilt.enabled?'已刹停，松手并回正手机':'已刹停，松开方向和刹车继续'
  else if(landing)warn='松开方向，回正落板'
  else if(risk>.34)warn=p.catchRisk>p.risk?'小心卡刃！回正减速':'重心不稳，松开方向'
  else if(p.turnHold>.9)warn='转弯过大，正在刹停'
  else if(fork)warn='前方岔路   ↖  左走面条雪  ·  右走冰面  ↗'
  else if(Math.abs(p.x)>edge-2.55 && p.vx*p.x>=0)warn='护网会弹回，注意转向'
  else if(danger?.style==='贴地刻滑')warn='贴地刻滑！可下铲或跳过'
  else if(danger)warn=danger.behavior==='cut'?'小心横切！跳过或绕开':'前方急停！'
  if(rushing)warn=''
  const cue=!rushing && !warn && run.slideCue()
  if(cue)warn='现在下铲！'
  const pace=spin ? t(spin<0?'左转体':'右转体')+' 360°' : p.queuedSlide ? t('落地接铲')
    : rushing ? '' : p.slide ? t('下铲减速') : p.straight>.12 ? t('直板加速') : ''
  show('boost',live && !warn && !!pace)
  if(pace){
    label('pace',pace)
    el('boost').classList.toggle('slowing',!!p.slide||p.queuedSlide&&!spin)
    el('boost').classList.toggle('spin-left',spin<0)
    el('boost').classList.toggle('spin-right',spin>0)
  }
  label('warning',t(warn))
  el('warning').classList.toggle('cue',cue)
  el('warning').classList.toggle('danger',!p.stopped&&!!(danger||risk>.34||landing||fork))
  show('warning',!!warn&&live)
  show('balance',risk>.34&&live)
  if(risk>.34)el('balance').firstElementChild!.setAttribute('style','width:'+risk*100+'%')
  for(const b of skills){
    const slide=b.dataset.key==='slide'
    b.classList.toggle('cue',slide&&cue)
    b.classList.toggle('active',slide?!!p.slide||p.queuedSlide:!!p.flight)
    b.classList.toggle('cooldown',p.stopped||(slide?!!p.recover&&!p.flight:!!p.slide))
  }
}
let last=0,accum=0,prev=''
function frame(now:number){
  if((run.phase==='paused'||run.phase==='over')&&prev===run.phase&&!resized){
    last=now
    requestAnimationFrame(frame)
    return
  }
  resized=false
  const interval=last?clamp((now-last)*.001,0,.1):.016
  // Brief compression on contact, followed by a smooth return to full speed.
  const dt=interval*(1-.78*clamp(slowMotion/.3,0,1))
  if(run.phase==='running')slowMotion=Math.max(0,slowMotion-interval)
  last=now
  if(tilt.enabled || steer.steer)updateInput()
  accum+=dt
  while(accum>=1/120){
    run.step(1/120,steer,dt>0?interval/(120*dt):1/120)
    accum-=1/120
  }
  if(prev!==run.phase){
    if(run.phase==='over')openPanel('over')
    else sync()
    prev=run.phase
  }
  hud()
  sound.update(run)
  view.render(run,dt)
  if(run.phase==='running'||run.phase==='falling'||run.phase==='over')share.capture(run,view.renderer.domElement,interval)
  requestAnimationFrame(frame)
}
async function init(){
  const loader=new TextureLoader()
  const inline=document.getElementById('mountains')
  const paths:string[]=inline?JSON.parse(inline.textContent!):['./art/alps.webp','./art/fir.webp']
  const [alps,fir]=await Promise.all(paths.map(url=>loader.loadAsync(url)))
  view=new View(el('world') as HTMLCanvasElement,alps,fir)
  view.groundSound=()=>sound.event({type:'land'})
  frame(performance.now())
  show('loader',false)
}
init().catch(err=>{
  console.error(err)
  el('loader').querySelector('span')!.textContent=t('雪道加载失败，请检查网络和浏览器的 WebGL 2 支持后刷新')
})
