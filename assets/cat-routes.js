import {drawCat,catReady} from './cat-photo.js?v=grounded-step';

const $=s=>document.querySelector(s);
const canvas=document.createElement('canvas');
canvas.id='house-cat';
canvas.hidden=true;
canvas.setAttribute('aria-hidden','true');
document.body.append(canvas);
const ctx=canvas.getContext('2d');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const visible=n=>n.getClientRects().length>0;
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
const pick=list=>list[Math.floor(Math.random()*list.length)];

function box(node){
  const r=node.getBoundingClientRect();
  return {left:r.left+scrollX,right:r.right+scrollX,top:r.top+scrollY,bottom:r.bottom+scrollY};
}

// Coordinates are the cat's paws in the document. This envelope includes the
// standing portrait, raised tail, contact shadow and a little clear space.
function clearArea(world,left,right,top,bottom){
  const size=world.size;
  const pad=Math.min(4,size*.035);
  left-=size*.5+pad;right+=size*.5+pad;top-=size*.68+pad;bottom+=pad+1;
  return left>=0 && right<=world.width && top>=0 &&
    !world.blocks.some(b=>left<b.right && right>b.left && top<b.bottom && bottom>b.top);
}
const fits=(w,p)=>clearArea(w,p.x,p.x,p.y,p.y);
function onPath(a,b,lift,t){
  return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)-4*lift*t*(1-t)};
}
function passage(w,a,b){
  const dx=Math.abs(b.x-a.x),dy=Math.abs(b.y-a.y);
  if(dy>2 && (dy>w.size*.9 || dx>w.size*1.65))return null;
  const gentle=dy<=w.size*.09 || dy<=Math.min(w.size*.42,dx*.72);
  const gridPath=a.id==='dates'||b.id==='dates';
  const lifts=gentle||gridPath?[0]:[w.size*.12,w.size*.055];
  for(const lift of lifts)if(arcClear(w,a,b,lift))return {lift};
  return null;
}

// Sample the clear floor between real elements. Expand the obstacles by
// the whole silhouette before looking for corridors, including narrow ones.
function openFloor(w){
  const half=w.size*.5+5, height=w.size*.68+5;
  const top=scrollY+height+2, bottom=scrollY+innerHeight-8;
  const spacing=Math.max(w.size*.34,innerHeight/22);
  const rows=new Set();
  for(let y=Math.ceil(top/spacing)*spacing;y<=bottom;y+=spacing)rows.add(Math.round(y));
  // Sample both sides of a painted row as well as the regular floor.
  // This finds narrow detours that are wide enough for the whole cat.
  for(const b of w.blocks){
    if(b.bottom>=scrollY && b.top<=bottom){
      rows.add(Math.floor(b.top-6));
      rows.add(Math.ceil(b.bottom+height));
    }
  }
  for(const n of w.nodes)for(const offset of [-12,0,12])rows.add(Math.round(n.y+offset));
  for(const y of rows){
    if(y<top || y>bottom)continue;
    const blocks=w.blocks.filter(b=>y+5>b.top && y-height<b.bottom).sort((a,b)=>a.left-b.left);
    let left=half;
    const fill=right=>{
      if(right<left)return;
      const count=Math.max(1,Math.ceil((right-left)/(w.size*.72)));
      for(let i=0;i<count;i++){
        const x=mix(left,right,(i+.5)/count);
        const grid=w.grid;
        const id=grid && x>=grid.left && x<=grid.right && y>=grid.top && y<=grid.bottom?'dates':'open-floor';
        w.nodes.push({x,y,id,links:[]});
      }
    };
    for(const b of blocks){
      fill(Math.min(w.width-half,b.left-half));
      left=Math.max(left,b.right+half);
    }
    fill(w.width-half);
  }
}
// Measure the ink of plain dates and protect the entire background of badges.
function addCalendar(w){
  const scene=box($('.scene'));
  w.grid=box($('#grid'));
  const range=document.createRange();
  for(const node of document.querySelectorAll('.week span,#grid .num,#grid .chip,#grid .flagmark,#grid .extra,#grid .dots b')){
    if(!visible(node)||!node.offsetWidth)continue;
    let r;
    if(node.matches('.week span,.day:not(.today) .num')){
      range.selectNodeContents(node);r=box(range);
    }else r=box(node);
    if(r.right>r.left&&r.bottom>r.top)w.blocks.push(r);
  }
  // Prefer the pink banner next to the month. The paws may rest on its
  // upper rim when the month label and the fur control fill a narrow banner.
  const heading=box($('.heading'));
  const preferred={x:(heading.right+scene.right)/2,y:scene.bottom-8};
  let best=Infinity;
  for(let y=scene.bottom-8;y>=scene.top-6;y-=5){
    const left=Math.max(scene.left+8,w.size/2+5);
    const right=Math.min(scene.right-8,w.width-w.size/2-5);
    for(let x=right;x>=left;x-=8){
      const score=Math.hypot(x-preferred.x,y-preferred.y);
      if(score<best && fits(w,{x,y})){
        best=score;w.welcome={id:'welcome',x,y,links:[]};
      }
    }
  }
  if(w.welcome)w.nodes.push(w.welcome);
}

const obstacles='#home,header .user,nav,#capture-area,.heading,#fur-toggle,.legend,#deadlines,#agenda-body > *,#list-view > *,#week-view > *,#feedback,#move-bar';
function measure(){
  const panel=['#calendar-view','#list-view','#week-view'].map(s=>$(s)).find(visible);
  if(!panel)return null;
  const form=box($('#capture-area')),card=box(panel),wide=card.right<=form.left+4;
  const headerBottom=box($('header')).bottom;
  const preferredSize=Math.round(clamp(innerWidth*.19,162,224));
  const size=preferredSize;
  const w={panel,size,width:document.documentElement.clientWidth,nodes:[],blocks:[...document.querySelectorAll(obstacles)].filter(visible).map(box).filter(b=>b.right>b.left&&b.bottom>b.top)};
  const scene=box($('.scene'));
  w.form=form;w.card=card;w.wide=wide;
  if(panel.id==='calendar-view')addCalendar(w);
  function platform(id,left,right,y){
    const room=right-left;
    if(room<=0)return;
    const count=Math.max(1,Math.ceil(room/(size*.48)));
    for(let i=0;i<=count;i++){
      const p={x:mix(left,right,i/count),y,id,links:[]};
      if(fits(w,p))w.nodes.push(p);
    }
  }
  // On a stacked screen the open space lies below the form. In two columns
  // the same space is above it, connected to the unobstructed end of the fur.
  const pad=size*.51+6;
  const toggle=$('#fur-toggle');
  // The toggle only occupies part of the calendar. It must never veto the
  // empty space in the other column, especially in a short laptop window.
  const clearFloor=headerBottom+size*.68+7;
  const deskY=wide?clamp(visible(toggle)?box(toggle).top-8:form.top-7,clearFloor,form.top-7)
    :form.bottom+size*.69+9;
  platform('desk',form.left+pad,form.right-pad,deskY);
  if(panel.id==='calendar-view'){
    platform('calendar-rim',scene.left+pad,scene.right-pad,(wide?scene.bottom:scene.top)-7);
    const nextY=wide?deskY:Math.min(scene.top+24,box($('.heading')).top-7);
    platform('fur',scene.left+pad,scene.right-pad,nextY);
  }
  // Include other real edges only if reachable at this same full size.
  const agenda=box($('#agenda'));
  if(visible($('#agenda')))platform('agenda',agenda.left+pad,agenda.right-pad,agenda.top-7);
  openFloor(w);
  for(let i=0;i<w.nodes.length;i++){
    for(let j=i+1;j<w.nodes.length;j++){
      const a=w.nodes[i],b=w.nodes[j];
      const gap=Math.hypot(a.x-b.x,a.y-b.y);
      if(gap<2 || ((a.id==='open-floor'||b.id==='open-floor')&&gap>size*1.9))continue;
      const path=passage(w,a,b);
      if(path){a.links.push({to:b,...path});b.links.push({to:a,...path});}
    }
  }
  return w;
}

const activities=[
  [['sit',.8],['wash',4],['sit',.7]], [['stretch',1.2],['loaf',5]],
  [['side',1.2],['sleep',6]], [['sit',1.1],['loaf',3.6]], [['side',1.4],['roll',2.3],['side',1]]
];
let firstTrip=null, greeted=false, carry=0;
let world,position,place='',direction=1,stride=0,clock=0,queue=[],active=null;
let dirty=true,raf=0,lastTime=null,ready=false,firstRest=true,lastActivity=null;
const recentStops=[];
function startAt(p){
  position={x:p.x,y:p.y,id:p.id};place=p.id;queue=[];active=null;carry=0;firstRest=true;recentStops.length=0;
}
function rest(){
  const sequence=firstRest?[['sit',place==='welcome'?3.6:1.4]]:pick(activities.filter(a=>a!==lastActivity));
  firstRest=false;lastActivity=sequence;
  for(const [pose,time] of sequence)queue.push({kind:'rest',pose,time:time*(.85+Math.random()*.55)});
}
function planWalk(){
  // Search from the actual current position, also after a resize, a scroll
  // or a notice. Never switch locations merely because a target was chosen.
  // Choose short routes. A hop takes extra effort, particularly when a
  // nearby walking corridor would get us to the same destination.
  const parent=new Map(), costs=new Map(), pending=new Set(), frontier=[];
  function offer(from,node,lift,base){
    const start=from??position;
    const cost=base+Math.hypot(node.x-start.x,node.y-start.y)+2+lift*2;
    if(cost>=(costs.get(node)??Infinity))return;
    costs.set(node,cost);parent.set(node,{from,lift});pending.add(node);
  }
  for(const node of world.nodes){
    const path=passage(world,position,node);
    if(path)offer(null,node,path.lift,0);
  }
  while(pending.size){
    let closest;
    for(const node of pending)if(!closest||costs.get(node)<costs.get(closest))closest=node;
    pending.delete(closest);frontier.push(closest);
    for(const {to,lift} of closest.links)offer(closest,to,lift,costs.get(closest));
  }
  const far=frontier.filter(p=>p.y>=scrollY+world.size*.68 && p.y<=scrollY+innerHeight-5 &&
    Math.hypot(p.x-position.x,p.y-position.y)>world.size*.22);
  const other=far.filter(p=>p.id!==place);
  if(!far.length){rest();return;}
  const locations=[...new Set(other.map(p=>p.id))];
  const calendarStop=firstTrip==='enter' && ['dates','calendar-rim','fur'].find(id=>locations.includes(id));
  const id=calendarStop||pick(locations);
  const outside=firstTrip==='leave'?far.filter(p=>p.x<world.card.left||p.x>world.card.right||
    p.y<world.card.top||p.y>world.card.bottom):[];
  const options=outside.length?outside:other.length?other.filter(p=>p.id===id):far;
  if(calendarStop)firstTrip='leave';
  else if(outside.length)firstTrip=null;
  const unvisited=options.filter(p=>recentStops.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>world.size*.5));
  let node=pick(unvisited.length?unvisited:options);
  const legs=[];
  while(node){
    const {from,lift}=parent.get(node);
    const source=from??position;
    const distance=Math.hypot(node.x-source.x,node.y-source.y);
    if(distance>1){
      const kind=lift?'jump':'walk';
      legs.unshift({kind,to:node,lift});
    }
    node=from;
  }
  const landing=legs.at(-1);
  if(landing?.kind==='jump'){
    const walks=landing.to.links.filter(link=>!link.lift && link.to.id===landing.to.id &&
      Math.abs(link.to.x-landing.to.x)>world.size*.22);
    if(walks.length){
      const {to}=pick(walks);
      legs.push({kind:'walk',to,lift:0});
    }
  }
  // Pick an individual stopping point, so the navigation samples don't
  // become a set of exact spots the cat always returns to.
  const end=legs.at(-1)?.to;
  if(end?.id==='open-floor'){
    for(let i=0;i<8;i++){
      const to={x:end.x+(Math.random()-.5)*world.size*.95,y:end.y+(Math.random()-.5)*world.size*.36,id:end.id};
      const distance=Math.hypot(to.x-end.x,to.y-end.y);
      if(distance<world.size*.12 || to.y>scrollY+innerHeight-5 || to.y<scrollY+world.size*.68 ||
         !arcClear(world,end,to,0))continue;
      legs.push({kind:'walk',to,lift:0,free:true});break;
    }
  }
  if(!legs.length){rest();return;}
  recentStops.push(legs.at(-1).to);
  if(recentStops.length>5)recentStops.shift();
  let origin=position,facing=direction;
  const pace=world.size*(.47+Math.random()*.08);
  for(const leg of legs){
    leg.dx=leg.to.x-origin.x;leg.dy=leg.to.y-origin.y;
    leg.length=Math.hypot(leg.dx,leg.dy);
    leg.dir=Math.abs(leg.dx)>2?Math.sign(leg.dx):facing;
    origin=leg.to;facing=leg.dir;
  }
  function flowsInto(a,b){
    return a?.kind==='walk' && b?.kind==='walk' && a.dir===b.dir &&
      (a.dx*b.dx+a.dy*b.dy)>.86*a.length*b.length;
  }
  facing=direction;
  for(const [i,leg] of legs.entries()){
    if(!i || leg.dir!==facing)queue.push({kind:'stand',dir:leg.dir,
      fromPivot:i?17:15,time:leg.dir===facing?.52:.8});
    if(leg.kind==='walk'){
      const cruise=leg.length/pace;
      const ramp=Math.min(.26,cruise*.82);
      leg.start=flowsInto(legs[i-1],leg)?0:ramp;
      leg.stop=flowsInto(leg,legs[i+1])?0:ramp;
      leg.time=cruise+(leg.start+leg.stop)/2;
    }else{
      leg.flight=clamp(.30+leg.length/(world.size*3),.34,.78);
      leg.time=.18+leg.flight+.20;
    }
    queue.push(leg);facing=leg.dir;
  }
  if(Math.random()<.55)rest();
  else queue.push({kind:'rest',pose:'sit',time:1+Math.random()*1.5});
}

// Start in a connected area with room to explore. The first clear perch can
// otherwise be an isolated pocket between the month title and a button.
function startingArea(pool){
  const allowed=new Set(pool),seen=new Set();
  let best=[],score=-1;
  for(const start of pool){
    if(seen.has(start))continue;
    const area=[start];
    seen.add(start);
    for(let i=0;i<area.length;i++){
      for(const {to} of area[i].links){
        if(allowed.has(to)&&!seen.has(to)){seen.add(to);area.push(to);}
      }
    }
    const kinds=new Set(area.map(p=>p.id)).size;
    const value=kinds+area.length/(area.length+1);
    if(value>score){best=area;score=value;}
  }
  return best;
}

function refresh(){
  const old=world;
  world=measure();dirty=false;
  if(!world)return;
  // Keep the paws attached to the same surface if editing the form or
  // changing the current month pushes the surrounding layout down the page.
  if(position && old?.panel===world.panel && old.width===world.width){
    const anchor=place==='desk'?'form':'card';
    const edge=anchor==='form'&&!world.wide?'bottom':'top';
    const dy=world[anchor][edge]-old[anchor][edge];
    const dx=world[anchor].left-old[anchor].left;
    if(dx||dy){
      position={...position,x:position.x+dx,y:position.y+dy};active=null;queue=[];
    }
  }
  const newLayout=!old||old.panel!==world.panel||old.width!==world.width;
  const onScreen=p=>p.y>scrollY+12 && p.y-world.size*.68<scrollY+innerHeight-12;
  const inView=world.nodes.filter(onScreen);
  if(!greeted && world.welcome && onScreen(world.welcome)){
    greeted=true;firstTrip='enter';startAt(world.welcome);rest();return;
  }
  if(!position || (old && old.panel!==world.panel) || !fits(world,position) || (!onScreen(position)&&inView.length)){
    // A transient notice can cover the current position. Wait there until the
    // notice clears. A permanent layout change needs a valid spot to resume.
    if(position && !newLayout && !fits(world,position) && $('#feedback').textContent.trim() &&
       !fits({...world,blocks:[box($('#feedback'))]},position))return;
    const pool=inView.length?inView:world.nodes;
    const candidates=startingArea(pool);
    const nearest=position && candidates.slice().sort((a,b)=>
      Math.hypot(a.x-position.x,a.y-position.y)-Math.hypot(b.x-position.x,b.y-position.y))[0];
    const p=nearest||candidates.find(p=>p.id==='calendar-rim')||candidates[0];
    if(p){startAt(p);rest();}else{position=null;}
    return;
  }
  // Keep playing the current leg when the whole remaining route still fits.
  let prev=position;
  for(const leg of [active,...queue].filter(s=>s?.to)){
    const next=leg.free?leg.to:world.nodes.find(n=>n.id===leg.to.id && Math.abs(n.x-leg.to.x)<.5 && Math.abs(n.y-leg.to.y)<.5);
    if(!next || !arcClear(world,leg===active?leg.from:prev,next,leg.lift)){
      active=null;queue=[];break;
    }
    prev=next;
  }
}
function arcClear(w,a,b,lift){
  // Validate the originally selected arc, including its apex, when an
  // obstacle has moved. A lower alternative is only used by a fresh plan.

  const count=Math.max(1,Math.ceil((Math.abs(b.x-a.x)+Math.abs(b.y-a.y)+lift*2)/16));
  let prev=a;
  for(let i=1;i<=count;i++){
    const p=onPath(a,b,lift,i/count);
    if(!clearArea(w,Math.min(p.x,prev.x),Math.max(p.x,prev.x),Math.min(p.y,prev.y)-lift/count**2,Math.max(p.y,prev.y)))return false;
    prev=p;
  }
  return true;
}

const textField='textarea,input:not([type="checkbox"]),select,[contenteditable="true"]';
let writingUntil=0,writingTimer=0;
function writing(event){
  if(!event.target.matches?.(textField))return;
  writingUntil=performance.now()+1800;
  clearTimeout(writingTimer);
  writingTimer=setTimeout(()=>{writingUntil=0;wake();},1850);
  wake();
}
function busy(){
  return document.hidden||document.querySelector('dialog[open]')||document.body.classList.contains('dragging')||
    !$('#move-bar').hidden||(performance.now()<writingUntil && document.activeElement?.matches(textField));
}
function paint(pose,time,pivot=18,shadow=1,compression=0){
  const size=world.size,scale=devicePixelRatio||1;
  const w=Math.ceil(size+4),h=Math.ceil(size*.69+7);
  if(canvas.width!==Math.ceil(w*scale)||canvas.height!==Math.ceil(h*scale)){
    canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);
    canvas.style.width=w+'px';canvas.style.height=h+'px';
  }
  canvas.style.transform='translate('+(position.x-w/2)+'px,'+(position.y-h+3)+'px)';
  ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,w,h);
  ctx.translate(w/2-size/2,h-3);ctx.scale(size/150,size/150);ctx.translate(0,-94);
  drawCat(ctx,{posture:pose,turn:direction,clock,poseTime:time,stride,pivot,walking:pose==='walk',still:reduced.matches,shadow,compression});
  canvas.dataset.route=place;canvas.dataset.phase=active?.kind??'rest';canvas.dataset.pose=pose;
  canvas.hidden=false;
}
// Integral of the velocity profile. Adjacent aligned steps share the
// same cruising speed on both sides of the waypoint.
function walkProgress(leg,t){
  const {time,start,stop}=leg, cruise=time-(start+stop)/2;
  if(t<start)return t*t/(2*start*cruise);
  const left=time-t;
  if(left<stop)return 1-left*left/(2*stop*cruise);
  return (t-start/2)/cruise;
}
function frame(now){
  raf=0;
  if(busy()){canvas.hidden=true;lastTime=null;return;}
  if(dirty)refresh();
  if(!world||!position||!fits(world,position)){canvas.hidden=true;lastTime=null;return;}
  if(reduced.matches){paint('sleep',0);lastTime=null;return;}
  if(position.y<scrollY||position.y-world.size*.70>scrollY+innerHeight){canvas.hidden=true;lastTime=null;return;}
  const dt=lastTime===null?0:clamp((now-lastTime)/1000,0,.08);
  lastTime=now;clock+=dt;
  if(!active){
    if(!queue.length)planWalk();
    active={...queue.shift(),from:{...position},elapsed:0};
    if(active.to)direction=active.dir;
  }
  active.elapsed+=dt+carry;carry=0;
  const t=clamp(active.elapsed/active.time,0,1);
  if(active.to){
    const jump=active.kind==='jump';
    const elapsed=Math.min(active.elapsed,active.time);
    const travel=jump?clamp((elapsed-.18)/active.flight,0,1):walkProgress(active,elapsed);
    const next=onPath(active.from,active.to,active.lift,travel);
    if(!fits(world,next)){queue=[];active=null;dirty=true;raf=requestAnimationFrame(frame);return;}
    // Drive the paws from the distance travelled, including the slow
    // parts of starting and stopping. Keep the same beat across waypoints.
    if(!jump)stride+=Math.hypot(next.x-position.x,next.y-position.y)/world.size*17.5;
    position=next;
    if(t===1){place=active.to.id;position.id=place;}
    if(jump){
      const landing=clamp((elapsed-.18-active.flight)/.20,0,1);
      const crouch=elapsed<.18?.10*Math.sin(Math.PI*elapsed/.18):
        landing>0?.085*Math.sin(Math.PI*landing):0;
      paint('leap',travel,18,(1-Math.sin(Math.PI*travel))**2,crouch);
    }
    else paint('walk',active.elapsed);
  }else if(active.kind==='stand'){
    paint('pivot',active.elapsed,mix(active.fromPivot,active.dir===direction?17:20,ease(t)));
  }else paint(active.pose,active.elapsed);
  if(t===1){carry=active.elapsed-active.time;active=null;}
  raf=requestAnimationFrame(frame);
}
function wake(){dirty=true;if(ready&&!raf)raf=requestAnimationFrame(frame);}
const resize=new ResizeObserver(wake);
for(const node of document.querySelectorAll(obstacles+',header,.scene,.workspace,body'))resize.observe(node);
const mutations=new MutationObserver(wake);
for(const node of document.querySelectorAll('main,header,#feedback,dialog')){
  mutations.observe(node,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','hidden','open','aria-expanded']});
}
mutations.observe(document.body,{attributes:true,attributeFilter:['class']});
for(const event of ['input','focusin','compositionupdate'])document.addEventListener(event,writing);
for(const event of ['focusout','visibilitychange'])document.addEventListener(event,wake);
window.addEventListener('scroll',wake,{capture:true,passive:true});
window.addEventListener('resize',wake);
reduced.addEventListener('change',wake);
document.fonts.ready.then(wake);
catReady.then(()=>{ready=true;wake();});
