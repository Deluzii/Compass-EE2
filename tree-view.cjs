'use strict'
// Transform from the registered PoB frame to the current game client.
// Both ends use fractions of the client, independent of monitor DPI.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)
const bounds=b=>b&&[b.x,b.y,b.width,b.height].every(Number.isFinite)&&b.width>0&&b.height>0

function profile(data){
  return {
    factor:Number.isFinite(data?.factor)&&data.factor>=1.035&&data.factor<=1.6?data.factor:1.20,
    centre:data?.centre===true
  }
}
class TreeView{
  constructor(hint,calibration){
    this.base=Number(hint?.viewScale)||0
    this.z=1
    this.x=0
    this.y=0
    this.ticks=0
    this.lastFit={z:1,x:0,y:0}
    this.inward=0
    this.outward=0
    this.anchor=null
    this.moved=false
    this.calibration=profile(calibration)
  }
  pan(dx,dy,box){
    if(!bounds(box)||!Number.isFinite(dx+dy)||(!dx&&!dy))return false
    this.x+=dx/box.width
    this.y+=dy/box.height
    this.moved=true
    return true
  }
  wheel(e,box){
    if(!bounds(box)||!e||e.direction===4||!Number.isInteger(e.rotation)||!e.rotation)return false
    // libuiohook negates Windows' vertical delta, in units of WHEEL_DELTA.
    // Its 'amount' is the Windows lines-per-scroll setting, not the detent count.
    const ticks=clamp(-e.rotation,-20,20)
    const x=Number.isFinite(e.x)?(e.x-box.x)/box.width:.5
    const y=Number.isFinite(e.y)?(e.y-box.y)/box.height:.5
    if(x<0||x>1||y<0||y>1)return false
    if(!this.anchor)this.anchor=[x,y]
    if(Math.hypot(x-this.anchor[0],y-this.anchor[1])>.018)this.moved=true
    const [px,py]=this.calibration.centre?[.5,.5]:[x,y]
    const factor=this.calibration.factor
    const next=clamp(this.z*factor**ticks,1/32,32)
    const ratio=next/this.z
    this.x=px+(this.x-px)*ratio
    this.y=py+(this.y-py)*ratio
    this.z=next
    this.ticks+=ticks
    if(ticks>0)this.inward+=ticks
    else this.outward-=ticks
    return true
  }
  project(hint){
    if(!point(hint?.at))return hint
    const apply=([x,y])=>[this.x+x*this.z,this.y+y*this.z]
    const at=apply(hint.at)
    return {...hint,at,viewScale:this.base*this.z,source:point(hint.source)?apply(hint.source):null,
      radius:hint.radius*this.z,offscreen:at.some(v=>v<0||v>1)}
  }
  // Measure against the last verified view, not the accumulated estimate.
  // Reversals and zoom limits still correct position but are poor examples
  // for learning an individual notch.
  learn(before,after){
    if(!this.ticks||this.inward&&this.outward||Math.abs(this.ticks)>8||!this.base||!after?.viewScale||
       !before?.id||before.id!==after.id||before.stage!==after.stage)return
    const start=this.lastFit
    const ratio=after.viewScale/(this.base*start.z)
    const factor=ratio**(1/this.ticks)
    if(!Number.isFinite(factor)||factor<1.035||factor>1.60)return
    let centre=this.calibration.centre
    if(!this.moved&&this.anchor&&point(before.at)&&point(after.at)){
      const error=([x,y])=>Math.hypot(x+ratio*(start.x+start.z*before.at[0]-x)-after.at[0],
          y+ratio*(start.y+start.z*before.at[1]-y)-after.at[1])
      const cursor=error(this.anchor),mid=error([.5,.5])
      if(Math.abs(cursor-mid)>.011&&Math.min(cursor,mid)<.015)centre=mid<cursor
    }
    return {factor:Math.round(factor*10000)/10000,centre}
  }
  // A new fit corrects translation AND magnification. Apply the absolute
  // transform to all later node positions in the original frame.
  align(before,after,learnWheel=true){
    if(!this.base||!before?.id||before.id!==after?.id||before.stage!==after.stage||
       !point(before.at)||!point(after.at)||!Number.isFinite(after.viewScale))return
    const z=after.viewScale/this.base
    if(z<1/32||z>32)return
    const learned=learnWheel?this.learn(before,after):undefined
    if(learned)this.calibration=learned
    this.x=after.at[0]-z*before.at[0]
    this.y=after.at[1]-z*before.at[1]
    this.z=z
    this.lastFit={x:this.x,y:this.y,z}
    this.ticks=this.inward=this.outward=0
    this.anchor=null
    this.moved=false
    return {learned}
  }
}
module.exports={TreeView,profile}
