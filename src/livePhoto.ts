import {zipSync} from 'fflate'
import {fps} from './highlight'

const encoder=new TextEncoder()
const u16=(n:number)=>Uint8Array.of(n>>>8,n)
const u32=(n:number)=>Uint8Array.of(n>>>24,n>>>16,n>>>8,n)
const zeros=(n:number)=>new Uint8Array(n)
type Part=Uint8Array|string|number
// QuickTime atoms and big-endian TIFF both use 32-bit words by default.
function join(...parts:Part[]){
  const pieces=parts.map(p=>typeof p==='string'?encoder.encode(p):typeof p==='number'?u32(p):p)
  const out=zeros(pieces.reduce((n,p)=>n+p.length,0))
  let at=0
  for(const p of pieces){out.set(p,at);at+=p.length}
  return out
}
function atom(name:string|number,...parts:Part[]){
  const data=join(name,...parts)
  return join(data.length+4,data)
}

export function pairedJPEG(jpeg:Uint8Array,id:string,width:number,height:number){
  // Apple MakerNote tag 17 is relative to the Apple iOS header. EXIF
  // offsets, including the MakerNote itself, are relative to the TIFF header.
  const maker=join('Apple iOS\0',u16(1),'MM',u16(1),u16(17),u16(2),id.length+1,32,0,id,Uint8Array.of(0))
  const exif=join('Exif\0\0MM',u16(42),8,u16(1),u16(0x8769),u16(4),1,26,0,
    u16(4),u16(0x927c),u16(7),maker.length,80,
    u16(0xa001),u16(3),1,0x10000,u16(0xa002),u16(4),1,width,u16(0xa003),u16(4),1,height,0,
    maker,Uint8Array.of(0))
  // Keep JFIF first if present, replacing any canvas-provided EXIF block.
  const view=new DataView(jpeg.buffer,jpeg.byteOffset,jpeg.length)
  const start=view.getUint16(2)===0xffe0?4+view.getUint16(4):2
  const end=view.getUint16(start)===0xffe1 && view.getUint32(start+4)===0x45786966?start+2+view.getUint16(start+2):start
  return join(jpeg.subarray(0,start),u16(0xffe1),u16(exif.length+2),exif,jpeg.subarray(end))
}

const matrix=join(65536,0,0,0,65536,0,0,0,0x40000000)
const timescale=600,tick=timescale/fps
type Sample={data:Uint8Array;key:boolean}

// A self-contained movie with one AVC track and one boxed metadata sample
// at the exact timestamp of the JPEG. Each track occupies a single chunk.
export function pairedMovie(samples:Sample[],config:Uint8Array,id:string,cover:number,w:number,h:number){
  const ftyp=atom('ftyp','qt  ',0,'qt  ')
  const offset=ftyp.length+8
  const duration=samples.length*tick
  const marker=atom(1,Uint8Array.of(0))
  const video=join(...samples.map(s=>s.data))
  const movieHeader=atom('mvhd',0,0,0,timescale,duration,65536,u16(256),zeros(10),matrix,zeros(24),3)
  const desc=join(zeros(6),u16(1))
  const avc=atom('avc1',desc,zeros(16),u16(w),u16(h),0x480000,0x480000,0,u16(1),zeros(32),u16(24),u16(65535),atom('avcC',config))
  const timed=atom('mebx',desc,atom('keys',atom(1,atom('keyd','mdtacom.apple.quicktime.still-image-time'),atom('dtyp',0,65))))
  const metadata=atom('meta',atom('hdlr',0,0,'mdta',zeros(14)),
    atom('keys',0,1,atom('mdta','com.apple.quicktime.content.identifier')),
    atom('ilst',atom(1,atom('data',1,0,id))))
  const sync=samples.flatMap((s,i)=>s.key?[i+1]:[])
  function track(isVideo:boolean){
    const start=isVideo?0:cover*tick
    const length=isVideo?duration:tick
    const count=isVideo?samples.length:1
    const header=atom('tkhd',15,0,0,isVideo?1:2,0,start+length,zeros(16),matrix,isVideo?w*65536:0,isVideo?h*65536:0)
    const edit=start?atom('edts',atom('elst',0,2,start,-1,65536,length,0,65536)):zeros(0)
    const table=atom('stbl',atom('stsd',0,1,isVideo?avc:timed),atom('stts',0,1,count,tick),
      isVideo?atom('stss',0,sync.length,...sync):zeros(0),
      atom('stsc',0,1,1,count,1),
      isVideo?atom('stsz',0,0,count,...samples.map(s=>s.data.length)):atom('stsz',0,marker.length,1),
      atom('stco',0,1,isVideo?offset:offset+video.length))
    const info=atom('minf',isVideo?atom('vmhd',1,zeros(8)):atom('gmhd',atom('gmin',0,0x408000,0x80008000,0)),
      atom('hdlr',0,'dhlralisappl',zeros(9)),atom('dinf',atom('dref',0,1,atom('alis',1))),table)
    const media=atom('mdia',atom('mdhd',0,0,0,timescale,length,0x55c40000),
      atom('hdlr',0,'mhlr',isVideo?'vide':'meta','appl',zeros(9)),info)
    return atom('trak',header,edit,media)
  }
  return join(ftyp,atom('mdat',video,marker),atom('moov',movieHeader,track(true),track(false),metadata))
}

const config:VideoEncoderConfig={
  codec:'avc1.420028',width:1080,height:1350,bitrate:4800000,framerate:fps,
  latencyMode:'realtime',avc:{format:'avc'},
}
export async function canMakeLivePhoto(){
  try{
    return !!(window.VideoEncoder && window.VideoFrame && typeof crypto.randomUUID==='function' &&
      (await VideoEncoder.isConfigSupported(config)).supported)
  }catch{return false}
}

export async function encodeLivePhoto(count:number,cover:number,draw:(n:number)=>HTMLCanvasElement,signal:AbortSignal){
  const id=crypto.randomUUID().toUpperCase()
  const frames:Sample[]=[]
  let avcc:Uint8Array|undefined,error:DOMException|undefined
  const codec=new VideoEncoder({
    output(chunk,meta){
      const description=meta?.decoderConfig?.description
      if(description)avcc=ArrayBuffer.isView(description)
        ?new Uint8Array(description.buffer,description.byteOffset,description.byteLength).slice()
        :new Uint8Array(description).slice()
      const data=zeros(chunk.byteLength)
      chunk.copyTo(data)
      frames.push({data,key:chunk.type==='key'})
    },
    error:e=>{error=e},
  })
  try{
    codec.configure(config)
    const still=await new Promise<Blob>((resolve,reject)=>draw(cover).toBlob(
      b=>b?resolve(b):reject(new Error('JPEG export failed')),'image/jpeg',.95))
    for(let i=0;i<count;i++){
      signal.throwIfAborted()
      if(error)throw error
      const frame=new VideoFrame(draw(i),{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)})
      try{codec.encode(frame,{keyFrame:i===0||i===cover})}finally{frame.close()}
      if(codec.encodeQueueSize>3 || i%3===2)await new Promise(resolve=>setTimeout(resolve,8))
    }
    await codec.flush()
    signal.throwIfAborted()
    if(error || !avcc || frames.length!==count)throw error??new Error('Incomplete AVC stream')
    const jpg=pairedJPEG(new Uint8Array(await still.arrayBuffer()),id,config.width,config.height)
    const mov=pairedMovie(frames,avcc,id,cover,config.width,config.height)
    const name='Alpine-Rush-'+id.slice(0,8)
    // Chromium previews AVC in this container when served as video/mp4.
    const movie=new Blob([mov],{type:'video/mp4'})
    return {
      name,movie,
      files:()=>[new File([jpg],name+'.JPG',{type:'image/jpeg'}),new File([movie],name+'.MOV',{type:'video/quicktime'})],
      archive:()=>{
        const zip=zipSync({[name+'.JPG']:jpg,[name+'.MOV']:mov},{level:0})
        return new Blob([zip.slice()],{type:'application/zip'})
      },
    }
  }finally{
    if(codec.state!=='closed')codec.close()
  }
}
