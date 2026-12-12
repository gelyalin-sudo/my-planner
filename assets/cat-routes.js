import {drawCat, catReady} from './cat-photo.js';

const el = id => document.getElementById(id);
const rect = node => node.getBoundingClientRect();
const shown = node => node && node.getClientRects().length > 0;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t*t*(3-2*t);
const point = (x, y) => ({x, y});
const between = (a,b,t) => point(lerp(a.x,b.x,t), lerp(a.y,b.y,t));
const capture = el('capture-area');
const save = capture.querySelector('.primary');
const canvas = document.createElement('canvas');
canvas.id = 'house-cat';
canvas.setAttribute('aria-hidden','true');
document.body.append(canvas);
const ctx = canvas.getContext('2d');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

function geometry() {
  const panel = [el('calendar-view'),el('week-view'),el('list-view')].find(shown);
  const button = shown(save) ? save : el('expand-entry');
  if (!panel || !shown(button)) return null;
  const form = rect(capture), card = rect(panel), key = rect(button);
  const side = card.right <= form.left + 4;
  const space = parseFloat(getComputedStyle(capture).marginBottom);
  // The front-facing portrait is narrower than the walking silhouette. Its
  // paws and shoulders must both fit on the straight part of the button lip.
  const size = Math.min(181, Math.max(114,form.width*.45), space*1.53, key.width*1.65);
  const ground = Math.min(form.bottom+size*.64+2, side ? Infinity : card.top-3);
  const rest = point(form.left+form.width*.46,ground);
  const secondRest = point(form.left+form.width*.59,ground);
  const perch = point(key.left+key.width/2,key.top+.5);
  const landing = point(Math.max(form.left+size*.5,key.left-size*.38),ground);
  // The outbound and inbound legs use exactly the same two points.
  const threshold = side ? point(card.right+size*.52+2,ground) : point(rest.x,ground);
  const hidden = side ? point(card.right-size*.54-2,ground) : point(threshold.x,card.top+size*.70+4);
  const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius)||0;
  const mask = new Path2D();
  mask.roundRect(card.x,card.y,card.width,card.height,radius);
  return {panel, size, perch, landing, rest, secondRest, threshold, hidden, mask,
    side, hasEdge:panel!==el('list-view'), visible:ground+size>0 && form.top-size<innerHeight};
}

const actions = [
  [['sit',1],['wash',3.8],['sit',.8]],
  [['stretch',1.4],['loaf',3.1]],
  [['side',1.3],['sleep',4]],
  [['sit',1.4],['loaf',3.2]],
  [['side',1.3],['roll',2.8],['side',1.2]]
];

function itinerary(g, fromCalendar, round) {
  const steps = [];
  const {perch,landing,threshold,hidden,size} = g;
  const rest = fromCalendar ? g.secondRest : g.rest;
  const motion = (p,pose,dir,extras={}) => ({...p,pose,dir,...extras});
  const add = (name,seconds,sample) => steps.push({name,seconds,sample});
  function walk(a,b) {
    const distance = Math.abs(b.x-a.x);
    if (distance < 1) return;
    const dir = Math.sign(b.x-a.x);
    add('walk',distance/(size*.53)+.28,t=>motion(between(a,b,ease(t)),'walk',dir,{travel:distance*ease(t)}));
  }
  function button(entering) {
    // The cut follows the real upper rim. Only the narrow front view passes
    // through it. Once both paws clear the rim the entire cat is in front.
    function peek(t) {
      const lift = .58*ease(clamp(t/.56,0,1)) + .42*ease(clamp((t-.61)/.39,0,1));
      return motion(point(perch.x,perch.y+size*.64*(1-lift)),'pivot',-1,
        {frame:18,lip:perch.y,shadow:lift===1?1:0});
    }
    function hop(t) {
      const x = lerp(perch.x,landing.x,Math.sin(Math.PI*t/2));
      const y = lerp(perch.y,landing.y,t*t)-size*.96*t*(1-t);
      return motion(point(x,y),'pivot',-1,
        {frame:18-.9*ease(t),shadow:0,stretch:1+.035*Math.sin(Math.PI*t)});
    }
    function brace(at,frame,t) {
      return motion(at,'pivot',-1,{frame,stretch:1-.048*Math.sin(Math.PI*t)});
    }
    if (entering) {
      add('peek',1.28,peek);
      add('perch',.33,t=>brace(perch,18,t));
      add('jump',.74,hop);
      add('land',.24,t=>brace(landing,17.1,t));
    } else {
      add('land',.26,t=>brace(landing,17.1,t));
      add('jump',.74,t=>hop(1-t));
      add('perch',.28,t=>brace(perch,18,t));
      add('peek',1.15,t=>peek(1-t));
    }
  }
  function edge(out) {
    const a = out ? hidden : threshold, b = out ? threshold : hidden;
    if (g.side) walk(a,b);
    else add('edge',1.36,t=>motion(between(a,b,ease(t)),'pivot',-1,{frame:18,shadow:0}));
  }
  if (fromCalendar && g.side) walk(hidden,rest);
  else if (fromCalendar) {edge(true);walk(threshold,rest);}
  else {button(true);walk(landing,rest);}
  const facing = fromCalendar ? 1 : -1;
  const target = g.hasEdge && !fromCalendar ? threshold : landing;
  const leaving = Math.sign(target.x-rest.x) || facing;
  for (const [pose,seconds] of actions[round%actions.length]) {
    add('rest',seconds,t=>motion(rest,pose,facing,{poseTime:t*seconds}));
  }
  add('stand',leaving===facing?.72:1.15,t=>motion(rest,'pivot',facing,
    {frame:15+(leaving===facing?2:5)*ease(t)}));
  if (g.hasEdge && !fromCalendar && g.side) walk(rest,hidden);
  else {
    walk(rest,target);
    if (g.hasEdge && !fromCalendar) edge(false);
    else button(false);
  }
  return steps;
}

let g,steps,step=0,elapsed=0,round=0,fromCalendar=false,clock=0,phase=0;
let dirty=true,ready=false,raf=0,previous=null,lastTravel=0,wasBusy=false;
function restart() {
  step=0;elapsed=0;lastTravel=0;dirty=true;previous=null;
}
function wake(){dirty=true;if(ready&&!raf)raf=requestAnimationFrame(frame);}
function busy(){
  return document.hidden || document.querySelector('dialog[open]') ||
    document.body.classList.contains('dragging') || !el('move-bar').hidden ||
    document.activeElement?.matches('input:not([type="checkbox"]),textarea,select,[contenteditable="true"]');
}
function paint(p,stage) {
  const size=g.size, scale=Math.max(1,devicePixelRatio||1);
  const width=Math.ceil(size+5), height=Math.ceil(size*.81+6);
  const left=p.x-width/2, top=p.y-height+2;
  const bw=Math.ceil(width*scale),bh=Math.ceil(height*scale);
  if(canvas.width!==bw||canvas.height!==bh){
    canvas.width=bw;canvas.height=bh;
    canvas.style.width=width+'px';canvas.style.height=height+'px';
  }
  canvas.style.transform='translate('+(left+scrollX)+'px,'+(top+scrollY)+'px)';
  ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,width,height);
  ctx.save();ctx.translate(-left,-top);
  if (p.lip!==undefined) {
    ctx.beginPath();ctx.rect(left,top,width,Math.max(0,p.lip-top));ctx.clip();
  }
  ctx.save();ctx.translate(p.x-size/2,p.y);ctx.scale(size/150,size/150*(p.stretch??1));ctx.translate(0,-94);
  drawCat(ctx,{posture:p.pose,turn:p.dir,clock,poseTime:p.poseTime||0,stride:phase,
    pivot:p.frame,walking:p.pose==='walk',still:reduce.matches,shadow:p.shadow??1});
  ctx.restore();
  if(g.hasEdge){ctx.globalCompositeOperation='destination-out';ctx.fill(g.mask);}
  ctx.restore();
  canvas.dataset.route=fromCalendar?'calendar':'button';canvas.dataset.phase=stage;canvas.dataset.pose=p.pose;
}
function frame(now) {
  raf=0;
  if(busy()){canvas.hidden=true;wasBusy=true;previous=null;return;}
  if(wasBusy){fromCalendar=false;restart();wasBusy=false;}
  if(dirty){
    const next=geometry();
    if(next && g && (next.panel!==g.panel || next.side!==g.side)) {fromCalendar=false;restart();}
    g=next;dirty=false;
    if(g)steps=itinerary(g,fromCalendar,round);
  }
  if(!g?.visible){canvas.hidden=true;previous=null;return;}
  const dt=previous===null?0:clamp((now-previous)/1000,0,.08);
  previous=now;clock+=dt;
  if(reduce.matches){canvas.hidden=false;paint({...g.rest,pose:'sleep',dir:-1},'rest');return;}
  elapsed+=dt;
  const segment=steps[step];
  if (!segment) {
    canvas.hidden=true;
    if(elapsed>=.6){fromCalendar=g.hasEdge&&!fromCalendar;round++;restart();}
  } else {
    canvas.hidden=false;
    const t=clamp(elapsed/segment.seconds,0,1),p=segment.sample(t);
    if(p.travel!==undefined) phase+=Math.max(0,p.travel-lastTravel)/g.size*12;
    lastTravel=p.travel||0;
    paint(p,segment.name);
    if(t===1){step++;elapsed=0;lastTravel=0;}
  }
  raf=requestAnimationFrame(frame);
}
const observer=new ResizeObserver(wake);
for(const node of [capture,save,el('expand-entry'),el('calendar-view'),el('list-view'),el('week-view')])observer.observe(node);
const changes=new MutationObserver(wake);
for(const node of document.querySelectorAll('dialog,#calendar-view,#list-view,#week-view,#move-bar,#capture-area,body'))
  changes.observe(node,{attributes:true,attributeFilter:['open','hidden','class']});
for(const event of ['focusin','focusout','visibilitychange'])document.addEventListener(event,wake);
window.addEventListener('scroll',wake,{capture:true,passive:true});
window.addEventListener('resize',wake);
reduce.addEventListener('change',()=>{fromCalendar=false;restart();wake();});
document.fonts.ready.then(wake);
catReady.then(()=>{ready=true;wake();});
