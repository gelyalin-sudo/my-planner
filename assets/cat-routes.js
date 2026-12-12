import {drawCat,catReady} from './cat-photo.js';

const el = id => document.getElementById(id);
const rect = node => node.getBoundingClientRect();
const shown = node => node && node.getClientRects().length > 0;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const lerp = (a,b,t) => a+(b-a)*t;
const smooth = t => t*t*(3-2*t);
const point = (x,y,size) => ({x,y,size});
const scene = document.querySelector('.scene');
const capture = el('capture-area');
const save = capture.querySelector('.primary');
const canvas = document.createElement('canvas');
canvas.id='house-cat';
canvas.setAttribute('aria-hidden','true');
document.body.append(canvas);
const ctx=canvas.getContext('2d');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');

function panel() {
  return [el('calendar-view'),el('week-view'),el('list-view')].find(shown);
}
function origin(node) {
  const r=rect(node);
  // A complete miniature silhouette fits inside the rounded face of the button.
  const size=Math.min(28,r.width*.54,r.height*.58);
  return point(r.left+r.width/2,r.top+r.height/2+size*.29,size);
}
function onScreen(r){return r.bottom>0 && r.top<innerHeight;}

// Positions use the actual button and the painted panel. There are no runways
// with independent clipping edges. The cat's feet are the point of contact.
function route(kind) {
  const card=panel();
  if(!card)return null;
  const cal=card===el('calendar-view');
  if(kind==='header'){
    const source=el('fur-toggle');
    if(!cal||!shown(source))return null;
    const r=rect(scene), b=rect(source), title=rect(scene.querySelector('.heading'));
    const room=r.right-title.right-5;
    const size=Math.min(195,r.height*1.45,room*.96);
    if(size<62)return null;
    const start=origin(source),ground=r.bottom-4;
    const rest=point(r.right-size*.52-1,ground,size);
    const end=point(r.right+size*.56+3,ground,size);
    return {kind,source,card,mask:r,start,rest,end,
      bend:point(b.left+b.width*.30,lerp(start.y,rest.y,.68),size*.62),
      heading:-1,leaving:1,visible:onScreen(r)};
  }
  const source=shown(save)?save:el('expand-entry');
  if(!shown(source))return null;
  const a=rect(capture),b=rect(card);
  const side=b.right<=a.left+4;
  const size=Math.min(181,Math.max(114,a.width*.45),parseFloat(getComputedStyle(capture).marginBottom)*1.53);
  const ground=a.bottom+size*.64+2;
  const rest=point(a.left+a.width*.48,ground,size);
  const start=origin(source);
  const end=side?point(b.right-size*.58-3,clamp(ground,b.top+size*.82+6,b.bottom-4),size):point(rest.x-size*.24,b.top+size*.72+4,size);
  // The list has no solid outer surface. Return to its physical entry button.
  const returns=card===el('list-view');
  return {kind,source,card,mask:b,start,rest,end:returns?start:end,returns,
    bend:point(start.x,a.bottom+size*.28,size*.46),
    heading:-1,leaving:returns?1:-1,visible:onScreen(a)||onScreen({top:a.bottom,bottom:ground})};
}

const actions = [
  [['sit',.8],['wash',3.8],['sit',1]],
  [['stretch',1.7],['loaf',3.2]],
  [['side',1.6],['sleep',4]],
  [['sit',1.2],['loaf',3.8]],
  [['side',1.3],['roll',3.2],['side',1.2]]
];
let actionIndex=0, elapsed=0, walkPhase=0, clock=0, stage='appear',kind='desk';
let artworkReady=false, poseTime=0;
let current=null,dirty=true,raf=0,previous=0,wasBusy=false,lastPoint=null,turn=-1;
function begin(next){
  kind=next;elapsed=0;stage='appear';lastPoint=null;dirty=true;
}
function advance(stageName){stage=stageName;elapsed=0;}
function interpolate(a,b,t){return point(lerp(a.x,b.x,t),lerp(a.y,b.y,t),lerp(a.size,b.size,t));}
function curve(a,b,c,t){
  return interpolate(interpolate(a,b,t),interpolate(b,c,t),t);
}
function roundRect(r,radius){
  const path=new Path2D();
  path.roundRect(r.left,r.top,r.width,r.height,Math.min(radius,r.width/2,r.height/2));
  return path;
}
function maskShape(node) {
  const style=getComputedStyle(node);
  const value=style.borderTopLeftRadius;
  const r=rect(node);
  return roundRect(r,value.includes('%')?Math.min(r.width,r.height)*parseFloat(value)/100:parseFloat(value)||0);
}
function paint(p, posture, from, blend, walking) {
  const width=Math.ceil(p.size+4),height=Math.ceil(p.size*.81+6);
  const left=p.x-width/2,top=p.y-height+2;
  const scale=Math.max(1,devicePixelRatio||1);
  const bw=Math.ceil(width*scale),bh=Math.ceil(height*scale);
  if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
  canvas.style.width=width+'px'; canvas.style.height=height+'px';
  canvas.style.transform='translate('+Math.round((left+scrollX)*scale)/scale+'px,'+Math.round((top+scrollY)*scale)/scale+'px)';
  ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,width,height);
  ctx.save();
  ctx.translate(-left,-top);
  if(kind==='header'){ctx.clip(current.cardMask);ctx.clip(roundRect(current.mask,0));}
  ctx.save();ctx.translate(p.x-p.size/2,p.y-p.size*94/150);ctx.scale(p.size/150,p.size/150);
  drawCat(ctx,{posture,from,blend,walking,clock,poseTime,stride:walkPhase,turn,still:reduce.matches});ctx.restore();
  ctx.globalCompositeOperation='destination-out';ctx.fillStyle='#000';
  ctx.fill(current.sourceMask);
  if(kind==='desk'&&!current.returns)ctx.fill(current.cardMask);
  for(const path of current.protect)ctx.fill(path);
  ctx.restore();
  canvas.dataset.route=kind;canvas.dataset.phase=stage;canvas.dataset.pose=posture;
}
function refresh(){
  current=route(kind);
  if(!current){if(kind==='header'){begin('desk');current=route('desk');}if(!current)return;}
  if(!current.visible){
    const other=kind==='desk'?'header':'desk';
    const alternative=route(other);
    if(alternative?.visible){begin(other);current=alternative;dirty=false;}
  }
  // Recompute the actual rounded silhouettes after layout or scrolling.
  current.sourceMask=maskShape(current.source);
  current.cardMask=maskShape(current.card);
  const obstacles=kind==='header'?[scene.querySelector('.monthnav'), scene.querySelector('h1')]:
    [el('sync-label'),el('sync-bar').querySelector('i'),el('guest-link'),el('import-tasks'),el('feedback'),document.querySelector('nav')];
  current.protect=obstacles.filter(shown).map(maskShape);
}
function busy(){
  return document.hidden||document.querySelector('dialog[open]')||document.body.classList.contains('dragging')||
    !el('move-bar').hidden||document.activeElement?.matches('input:not([type="checkbox"]),textarea,select,[contenteditable="true"]');
}
function frame(now){
  raf=0;
  if(busy()){
    canvas.hidden=true;wasBusy=true;previous=0;return;
  }
  if(wasBusy){begin('desk');wasBusy=false;}
  if(dirty){dirty=false;refresh();}
  if(!current){canvas.hidden=true;return;}
  if(!current.visible){
    canvas.hidden=true;previous=0;return;
  }
  canvas.hidden=false;
  const dt=previous?Math.min((now-previous)/1000,.08):0;previous=now;
  clock+=dt;elapsed+=dt;
  let p,pose='walk',from='walk',blend=1,walking=true;
  const a=current;
  if(reduce.matches){p=a.rest;pose=from='sleep';walking=false;}
  else if(stage==='appear'){
    turn=a.heading;
    const duration=clamp(Math.hypot(a.rest.x-a.start.x,a.rest.y-a.start.y)/61,1.7,4.5);
    const t=smooth(clamp(elapsed/duration,0,1));
    p=curve(a.start,a.bend,a.rest,t);
    if(t===1)advance('rest');
  }else if(stage==='rest'){
    p=a.rest;walking=false;
    const sequence=actions[actionIndex%actions.length];let time=elapsed;
    from='walk';pose=from;
    for(const [name,length] of sequence){
      pose=name;blend=smooth(clamp(time/.38,0,1));
      if(time<length)break;
      time-=length;from=name;
    }
    poseTime=time;
    if(elapsed>=sequence.reduce((sum,entry)=>sum+entry[1],0))advance('stand');
  }else if(stage==='stand'){
    p=a.rest;walking=false;turn=a.heading;
    pose=turn===a.leaving?'rise':'turn';
    poseTime=elapsed;
    if(elapsed >= (pose==='turn'? .87 : .29))advance('leave');
  }else if(stage==='leave'){
    const duration=clamp(Math.hypot(a.end.x-a.rest.x,a.end.y-a.rest.y)/65,1.6,4.8);
    const t=smooth(clamp(elapsed/duration,0,1));
    from=actions[actionIndex%actions.length].at(-1)[0];
    blend=smooth(clamp(elapsed/.35,0,1));
    turn=a.leaving;
    p=a.returns?curve(a.rest,a.bend,a.end,t):interpolate(a.rest,a.end,t);
    if(t===1)advance('behind');
  }else{
    canvas.hidden=true;
    if(elapsed>.4){
      actionIndex++;
      const other=kind==='desk'?'header':'desk';
      begin(route(other)?.visible?other:kind);
    }
    raf=requestAnimationFrame(frame);return;
  }
  if(lastPoint&&walking)walkPhase+=Math.hypot(lastPoint.x-p.x,lastPoint.y-p.y)/Math.max(1,p.size)*12;
  lastPoint=p;
  paint(p,pose,from,blend,walking);
  if(!reduce.matches)raf=requestAnimationFrame(frame);
}
function wake(){dirty=true;if(artworkReady&&!raf)raf=requestAnimationFrame(frame);}
const observer=new ResizeObserver(wake);
for(const node of [capture,save,scene,el('calendar-view'),el('list-view'),el('week-view'),document.querySelector('.heading'),el('sync-bar')])observer.observe(node);
const changes=new MutationObserver(entries=>{
  if(entries.some(e=>[el('list-view'),el('week-view'),el('calendar-view')].includes(e.target)&&e.attributeName==='hidden'))begin('desk');
  wake();
});
for(const node of document.querySelectorAll('dialog,#calendar-view,#list-view,#week-view,#move-bar,#fur-toggle,#capture-area,body'))
  changes.observe(node,{attributes:true,attributeFilter:['open','hidden','class']});
for(const event of ['focusin','focusout','visibilitychange'])document.addEventListener(event,wake);
window.addEventListener('scroll',wake,{capture:true,passive:true});
window.addEventListener('resize',wake);
reduce.addEventListener('change',()=>{begin('desk');wake();});
document.fonts.ready.then(wake);
catReady.then(()=>{artworkReady=true;wake();});
