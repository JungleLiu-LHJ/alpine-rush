import * as T from 'three'
import { randomSource } from './game'

export function canvasTexture(w:number,h:number, draw:(c:CanvasRenderingContext2D)=>void){
  const el=document.createElement('canvas')
  el.width=w
  el.height=h
  draw(el.getContext('2d')!)
  const t=new T.CanvasTexture(el)
  t.colorSpace=T.SRGBColorSpace
  t.anisotropy=4
  return t
}

export function snowTexture() {
  const size=1024
  const rand=randomSource(18)
  const t=canvasTexture(size,size,c=>{
    const data=c.createImageData(size,size)
    // A periodic microrelief: snow crystals over shallow corduroy lines.
    for(let x=0;x<size;x++){
      for(let y=0;y<size;y++){
        const i=(x+y*size)*4
        const ridges = Math.sin((x+.45*Math.sin(y*Math.PI/512))*Math.PI*.5)
        const light = 234+(rand()+rand()-1)*34 + ridges*6 + 2.5*Math.cos(y*.038+x*.086)
        data.data[i]=light-3
        data.data[i+1]=light
        data.data[i+2]=light+5
        data.data[i+3]=255
      }
    }
    c.putImageData(data,0,0)
    for(let i=0;i<22;i++){
      const x=rand()*size, bend=(rand()-.5)*550, dx=(rand()-.5)*1100
      const width=rand()**2*8+1.8, y0=rand()*size
      for(let j=-1;j<=1;j++) for(let k=-1;k<=1;k++){
        const ox=x+size*j, oy=y0+size*k
        c.save()
        c.translate(ox,oy)
        c.rotate(Math.atan2(dx,size))
        for(const side of [0,37]){
          const path=new Path2D()
          path.moveTo(side, -872)
          path.quadraticCurveTo(bend+side,-8,side,872)
          const gradient=c.createLinearGradient(0,-820,0,820)
          gradient.addColorStop(0,'#718aa000')
          gradient.addColorStop(.32,'#7996b640')
          gradient.addColorStop(.72,'#7894b63b')
          gradient.addColorStop(1,'#708ba100')
          c.lineWidth=width*.58
          c.strokeStyle=gradient
          c.stroke(path)
          c.translate(width*.61,0)
          c.strokeStyle='rgba(255,255,255,.43)'
          c.lineWidth=width*.69
          c.stroke(path)
          c.translate(-width*.61,0)
        }
        c.restore()
      }
    }
    // Avoid a hard seam at the tile boundary for tracks ending obliquely.
    const px=c.getImageData(0,0,size,size)
    for(let y=0;y<size;y++) for(let x=0;x<size;x++){
      const i=(x+y*size)*4
      const a=Math.min(1,Math.min(x,y,size-x,size-y)/26)
      for(let k=0;k<3;k++) px.data[i+k]=px.data[i+k]*a+data.data[i+k]*(1-a)
    }
    c.putImageData(px,0,0)
  })
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.anisotropy=8
  return t
}

export function bannerTexture(){
  return canvasTexture(256,1024,c=>{
    c.fillStyle='#101f33'
    c.fillRect(0,0,256,1024)
    c.fillStyle='#deff36'
    c.beginPath()
    c.moveTo(0,835);c.lineTo(256,736);c.lineTo(256,1024);c.lineTo(0,1024);c.fill()
    c.save();c.translate(128,137)
    c.beginPath()
    c.moveTo(-91,41);c.lineTo(-24,-66);c.lineTo(1,-23);c.lineTo(-12,1)
    c.lineTo(-24,-19);c.lineTo(-59,41);c.fill()
    c.beginPath()
    c.moveTo(-23,41);c.lineTo(32,-46);c.lineTo(89,41);c.lineTo(59,41);c.lineTo(32,-3);c.lineTo(4,41);c.fill()
    c.restore()
    c.fillStyle='#fff'
    c.save()
    c.translate(151,739)
    c.rotate(-Math.PI/2)
    c.font='italic 1000 83px sans-serif'
    c.fillText('ALPINE RUSH',0,0,512)
    c.restore()
    c.fillStyle='#101f33'
    for(let j=0;j<3;j++){
      c.beginPath();c.moveTo(0,870+j*37);c.lineTo(256,771+j*37);c.lineTo(256,789+j*37);c.lineTo(0,888+j*37);c.fill()
    }
  })
}

export function rampTexture() {
  return canvasTexture(512,768,c=>{
    c.fillStyle='#f4f8ff';c.fillRect(0,0,512,768)
    const g=c.createLinearGradient(0,0,0,768)
    g.addColorStop(0,'#1683ea');g.addColorStop(1,'#38aaff22')
    c.fillStyle=g
    c.fillRect(0,0,26,768);c.fillRect(486,0,26,768);c.fillRect(0,0,512,20)
    for(let i=0;i<3;i++){
      c.beginPath()
      const y=98+i*181
      c.moveTo(123,y+99);c.lineTo(256,y);c.lineTo(389,y+99);c.lineTo(389,y+170)
      c.lineTo(256,y+71);c.lineTo(123,y+170);c.fill()
    }
  })
}

export function netTexture(){
  const t=canvasTexture(512,128,c=>{
    c.strokeStyle='#ff4c16';c.lineWidth=2.1
    c.beginPath()
    for(let x=0;x<=512;x+=16) {c.moveTo(x,0);c.lineTo(x,128)}
    for(let y=0;y<=128;y+=16) {c.moveTo(0,y);c.lineTo(512,y)}
    c.stroke()
    c.fillStyle='#ff510b'
    c.fillRect(0,0,512,8);c.fillRect(0,122,512,6)
  })
  t.wrapS=T.RepeatWrapping
  return t
}

export function softSpot(smoke=false){
  return canvasTexture(128,128,c=>{
    const gradient=c.createRadialGradient(64,64,0,64,64,64)
    gradient.addColorStop(0,'#fff')
    gradient.addColorStop(.42,smoke?'#ffffff9e':'#ffffff77')
    gradient.addColorStop(1,'#ffffff00')
    c.fillStyle=gradient;c.fillRect(0,0,128,128)
    if(smoke){
      c.globalCompositeOperation='destination-out'
      for(let i=0;i<2000;i++){
        c.fillStyle='rgba(0,0,0,'+Math.random()*.29+')'
        c.beginPath();c.arc(Math.random()*128,Math.random()*128,Math.random()*3,0,Math.PI*2);c.fill()
      }
    }
  })
}
