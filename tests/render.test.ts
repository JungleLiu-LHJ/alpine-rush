import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Color,InterleavedBufferAttribute,Texture} from 'three'
import {Powder} from '../src/effects'
import {Run,neutral,randomSource,type Impact} from '../src/game'
import {Skier} from '../src/models'
import {makeKit,outfit} from '../src/wardrobe'

test('distant riders share geometry by outfit and silhouette without a joint hierarchy',()=>{
  const kit=makeKit(55)
  const regular=Skier.distant(true,kit,'正常滑行')
  const carving=Skier.distant(true,kit,'走刃')
  const butter=Skier.distant(true,kit,'平花')
  assert.equal(regular.children.length,0)
  assert.equal(regular.scale.y,1+outfit(kit).rise*.58)
  assert.equal(regular.geometry,carving.geometry)
  assert.notEqual(regular.geometry,butter.geometry)
  assert.notEqual(regular.geometry,Skier.distant(false,kit,'平行式').geometry)
  const torso=new Skier(true,kit,false,'平花').chest
  const sample=new Color(),fabric=outfit(kit).boxers
  for(const model of [torso,butter]){
    const {color,position}=model.geometry.attributes
    let matches=0
    for(let i=0;i<color.count;i++){
      const y=position.getY(i)
      const inBand=model===torso?y<-.02 && y>-.17:y>.68 && y<.86
      if(inBand && sample.fromBufferAttribute(color,i).getHex()===fabric)matches++
    }
    assert.ok(matches>0)
  }
})

test('powder uploads only living points and clears the range after expiry and reset',()=>{
  const dust=new Powder(new Texture()),run=new Run(4)
  const geo=dust.mesh.geometry
  const position=geo.getAttribute('position')
  assert.ok(position instanceof InterleavedBufferAttribute)
  assert.equal(geo.drawRange.count,0)
  dust.spray(0,-8,0,1,1,5)
  dust.spray(2,0,0,1,1,3)
  dust.update(run,1/60,false)
  assert.equal(geo.drawRange.count,3)
  assert.deepEqual(position.data.updateRanges,[{start:0,count:3*position.data.stride}])
  for(let i=0;i<3;i++)assert.ok(position.getX(i)>2)
  dust.update(run,.6,false)
  assert.equal(geo.drawRange.count,0)
  dust.spray(0,0,0,-1,1,position.count+10)
  dust.update(run,0,false)
  assert.equal(geo.drawRange.count,position.count)
  dust.reset()
  assert.equal(geo.drawRange.count,0)
  assert.deepEqual(position.data.updateRanges,[])
})

test('a stationary player stops spraying, while the title screen retains its plume',()=>{
  const dust=new Powder(new Texture()),run=new Run(5)
  const emit=(speed:number,showcase=false)=>{
    dust.reset()
    run.p.speed=speed
    dust.update(run,1/60,showcase)
    return dust.mesh.geometry.drawRange.count
  }
  assert.equal(emit(0),0)
  assert.ok(emit(0,true)>0)
  assert.ok(emit(3)>0 && emit(3)<emit(8))
})

test('a fast slide throws a rising wall on both sides and leaves a clear centre',t=>{
  t.mock.method(Math,'random',randomSource(77))
  const dust=new Powder(new Texture()),geo=dust.mesh.geometry
  const pos=geo.getAttribute('position')
  const crest=(kmh:number,slide=.45)=>{
    const run=new Run(1)
    dust.reset()
    Object.assign(run.p,{speed:kmh/3.6,slide})
    dust.update(run,1/30,false)
    // Follow just this batch for 150 ms, with the skis off the snow.
    const count=geo.drawRange.count
    run.p.flight=.15
    run.p.s+=.15*run.p.speed
    dust.update(run,.15,false)
    assert.equal(geo.drawRange.count,count)
    let left=0,right=0
    for(let i=0;i<count;i++){
      const height=pos.getY(i)-run.route.level(run.p.s-pos.getZ(i))
      if(height<1.2)continue
      const x=pos.getX(i)
      assert.ok(Math.abs(x)>.75)
      if(x<0)left++
      else right++
    }
    return Math.min(left,right)
  }
  assert.equal(crest(55),0)
  assert.equal(crest(80,0),0)
  const medium=crest(60)
  assert.ok(medium>0 && crest(70)>medium)
})

test('a rush throws snow back on both sides every frame, even in the air, and fades out cleanly',t=>{
  t.mock.method(Math,'random',randomSource(81))
  const dust=new Powder(new Texture()),run=new Run(8)
  const geo=dust.mesh.geometry,pos=geo.getAttribute('position'),streak=geo.getAttribute('streak')
  const trails=()=>Array.from({length:geo.drawRange.count},(_,i)=>i).filter(i=>streak.getX(i)>0)
  run.start()
  run.p.speed=35
  dust.update(run,1/60,false)
  assert.equal(trails().length,0)
  run.boost=4
  for(let i=0;i<20;i++){
    if(i===8)run.jump()
    run.step(1/60,neutral())
    dust.update(run,1/60,false)
    const fresh=trails().filter(j=>pos.getZ(j)<1.15)
    for(const side of [-1,1])assert.ok(fresh.some(j=>pos.getX(j)*side>.16))
  }
  assert.ok(trails().some(i=>pos.getZ(i)>4))
  const depth=trails().map(i=>pos.getZ(i))
  dust.update(run,0,false)
  assert.deepEqual(trails().map(i=>pos.getZ(i)),depth)
  run.boost=0
  dust.update(run,.4,false)
  assert.equal(trails().length,0)
  dust.reset()
  dust.spray(0,run.p.s,0,1,1,25)
  dust.update(run,0,false)
  assert.equal(trails().length,0)
})

test('a boosted impact adds a spray of fast ice crystals at the contact point',t=>{
  t.mock.method(Math,'random',randomSource(21))
  const dust=new Powder(new Texture()),run=new Run(5)
  const hit:Impact={kind:'body',s:1,x:1,side:1,vx:2,forward:41,force:2}
  const geo=dust.mesh.geometry,streak=geo.getAttribute('streak')
  for(const boosted of [false,true]){
    dust.reset()
    dust.impact({...hit,boosted},true)
    dust.update(run,.05,false)
    const chips=Array.from({length:geo.drawRange.count},(_,i)=>streak.getX(i)).filter(n=>n>0)
    if(boosted)assert.ok(chips.length>100)
    else assert.equal(chips.length,0)
  }
})

test('only player hits flash, with larger boosted hits, frozen on pause and cleared on retry',()=>{
  const dust=new Powder(new Texture()),run=new Run(5)
  const hit:Impact={kind:'sweep',s:1,x:1,side:1,vx:2,forward:14,force:1}
  const visible=()=>dust.mesh.children.filter(child=>child.visible)
  dust.impact(hit)
  assert.equal(visible().length,0)
  dust.impact(hit,true)
  dust.impact({...hit,x:-1,boosted:true},true)
  dust.update(run,.05,false)
  const [normal,boosted]=visible()
  assert.ok(normal.position.x>0 && boosted.position.x<0)
  assert.ok(boosted.scale.x>normal.scale.x)
  const scale=normal.scale.x
  dust.update(run,0,false)
  assert.equal(normal.scale.x,scale)
  dust.update(run,.18,false)
  assert.equal(visible().length,0)
  dust.impact(hit,true)
  dust.reset()
  dust.update(run,.01,false)
  assert.equal(visible().length,0)
})
