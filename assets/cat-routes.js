import {drawCat,catReady} from './cat-photo.js?v=portrait-first';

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
function clearArea(world,left,right,top,bottom,size=world.size){
  const pad=Math.min(4,size*.035);
  left-=size*.5+pad;right+=size*.5+pad;top-=size*.68+pad;bottom+=pad+1;
  return left>=0 && right<=world.width && top>=0 &&
    !world.blocks.some(b=>left<b.right && right>b.left && top<b.bottom && bottom>b.top);
}
const fits=(w,p)=>clearArea(w,p.x,p.x,p.y,p.y,p.size);
function onPath(a,b,lift,t){
  return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)-4*lift*t*(1-t),size:mix(a.size,b.size,t)};
}
function passage(w,a,b){
  const dx=Math.abs(b.x-a.x),dy=Math.abs(b.y-a.y);
  if(dy>2 && (dy>w.size*.9 || dx>w.size*1.65))return null;
  const openFloor=a.id==='open-floor'||b.id==='open-floor';
  const gentle=dy<=2 || (openFloor && dy<=Math.min(w.size*.32,dx*.7));
  const gridPath=a.id==='dates'||b.id==='dates'||a.id==='grid-entry'||b.id==='grid-entry';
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
  // Some laptop layouts leave a short but very wide strip above the form.
  for(const n of w.nodes.filter(p=>p.id!=='dates'&&p.id!=='grid-entry'))for(const offset of [-12,0,12])rows.add(Math.round(n.y+offset));
  for(const y of rows){
    if(y<top || y>bottom)continue;
    const blocks=w.blocks.filter(b=>y+5>b.top && y-height<b.bottom).sort((a,b)=>a.left-b.left);
    let left=half;
    const fill=right=>{
      if(right<left)return;
      const count=Math.max(1,Math.ceil((right-left)/(w.size*.72)));
      for(let i=0;i<count;i++){
        const x=mix(left,right,(i+.5)/count);
        w.nodes.push({x,y,id:'open-floor',size:w.size,links:[]});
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
  const grid=$('#grid'),scene=box($('.scene')),week=box($('.week')),days=[...grid.children];
  if(!days.length)return;
  const bounds=box(grid),cell=box(days[0]),cw=cell.right-cell.left,ch=cell.bottom-cell.top;
  w.cellWidth=cw;
  const range=document.createRange();
  for(const node of document.querySelectorAll('.week span,#grid .num,#grid .chip,#grid .flagmark,#grid .extra,#grid .dots b')){
    if(!visible(node)||!node.offsetWidth)continue;
    let r;
    if(node.matches('.week span,.day:not(.today) .num')){
      range.selectNodeContents(node);r=box(range);
    }else r=box(node);
    if(r.right>r.left&&r.bottom>r.top)w.blocks.push(r);
  }
  function add(id,x,y,preferred,minimum){
    for(let size=preferred;size>=minimum;size=Math.floor(size*.86)){
      const p={id,x,y,size,links:[]};
      if(fits(w,p)){w.nodes.push(p);return p;}
    }
  }
  const heading=box($('.heading')),right=scene.right-5;
  const x=clamp((heading.right+right)/2,scene.left+(scene.right-scene.left)*.55,right-20);
  const toggle=$('#fur-toggle');
  const floor=visible(toggle)?Math.min(scene.bottom-6,box(toggle).top-6):scene.bottom-8;
  // Try both sides of the fur control. Wide screens have room for a
  // full-size portrait in the middle without reserving the control's height.
  const greetingSpots=[];
  for(const y of new Set([scene.bottom-8,floor])){
    const p=add('welcome',x,y,Math.min(w.size,(right-x)*2-4,(y-scene.top-2)/.68),36);
    if(p)greetingSpots.push(p);
  }
  w.welcome=greetingSpots.sort((a,b)=>b.size-a.size)[0];

  if(!w.wide){
    const gap=scene.top-w.form.bottom;
    const size=Math.min(w.size,(gap-14)/.69);
    if(size>=32){
      for(const f of [.22,.5,.78]){
        const outside=scene.left+(scene.right-scene.left)*f;
        add('desk',outside,scene.top-7,size,32);
      }
      add('grid-entry',x,scene.top+10,Math.min(size,75),26);
    }
  }

  // The cat keeps its usual scale on the planner. Approach points at the
  // weekdays let it get gradually smaller on the way into the date cells.
  const small=Math.max(14,Math.min(46,cw*.35,ch*.58));
  const lane=Math.min(30,cw*.30,ch*.38);
  for(let col=0;col<7;col++)for(const fraction of [.12,.5,.88]){
    const x=bounds.left+(col+fraction)*cw;
    // Small entrance points keep the passage between weekday labels
    // connected even when the title or pause button narrows one side.
    for(const y of [floor-8,scene.bottom-20,week.top+6,week.bottom-4,bounds.top+ch*.55]){
      add('grid-entry',x,y,lane,lane*.8);
    }
    add('grid-entry',x,scene.bottom-9,Math.min(w.size,cw*1.15),small*.7);
    add('grid-entry',x,(week.top+week.bottom)*.5+4,small,small*.55);
    add('grid-entry',x,bounds.top+3,small,small*.55);
  }
  for(const day of days){
    const r=box(day);
    // Cell seams remain open on a phone even when both neighboring days
    // contain a number and a status marker.
    add('dates',r.left+1,r.top+ch*.38,lane,lane*.75);
    add('dates',r.left+1,r.bottom-2,lane,lane*.75);
    for(const f of [.12,.88]){
      const x=r.left+cw*f;
      add('dates',x,r.top+ch*.32,small,small*.55);
      add('dates',x,r.bottom-3,small,small*.55);
    }
    add('dates',r.left+cw*.5,r.bottom-4,Math.min(w.size,cw*1.22,ch*1.25),small*.7);
  }
}

const obstacles='#home,header .user,nav,#capture-area,.heading,#fur-toggle,.legend,#deadlines,#agenda-body > *,#list-view > *,#week-view > *,#feedback,#move-bar';
function measure(){
  const panel=['#calendar-view','#list-view','#week-view'].map(s=>$(s)).find(visible);
  if(!panel)return null;
  const form=box($('#capture-area')),card=box(panel),wide=card.right<=form.left+4;
  const headerBottom=box($('header')).bottom;
  const preferredSize=Math.round(clamp(innerWidth*.19,162,224));
  const size=wide?Math.min(preferredSize,Math.floor((form.top-7-headerBottom-8)/.68)):preferredSize;
  const w={panel,size,width:document.documentElement.clientWidth,nodes:[],blocks:[...document.querySelectorAll(obstacles)].filter(visible).map(box).filter(b=>b.right>b.left&&b.bottom>b.top)};
  const scene=box($('.scene'));
  w.form=form;w.card=card;w.wide=wide;
  if(panel.id==='calendar-view')addCalendar(w);
  function platform(id,left,right,y){
    const room=right-left;
    if(room<=0)return;
    const count=Math.max(1,Math.ceil(room/(size*.48)));
    for(let i=0;i<=count;i++){
      const p={x:mix(left,right,i/count),y,id,size,links:[]};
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
      if((a.id==='dates'||a.id==='grid-entry')&&(b.id==='dates'||b.id==='grid-entry')&&gap>w.cellWidth*1.5)continue;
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
let firstTrip=null, greeted=false;
let world,position,place='',direction=1,stride=0,clock=0,queue=[],active=null;
let dirty=true,raf=0,lastTime=null,ready=false,firstRest=true,lastActivity=null;
const recentStops=[];
function startAt(p){
  position={x:p.x,y:p.y,size:p.size,id:p.id};place=p.id;queue=[];active=null;firstRest=true;recentStops.length=0;
}
function rest(){
  const sequence=firstRest?[['sit',place==='welcome'?3.6:1.4]]:pick(activities.filter(a=>a!==lastActivity));
  firstRest=false;lastActivity=sequence;
  for(const [pose,time] of sequence)queue.push({kind:'rest',pose,time:time*(.85+Math.random()*.55)});
}
function planWalk(){
  // Search from the actual current position, also after a resize, a scroll
  // or a notice. Never switch locations merely because a target was chosen.
  const parent=new Map(),frontier=[];
  for(const node of world.nodes){
    const path=passage(world,position,node);
    if(path){parent.set(node,{from:null,...path});frontier.push(node);}
  }
  for(let i=0;i<frontier.length;i++){
    for(const {to,lift} of frontier[i].links){
      if(!parent.has(to)){parent.set(to,{from:frontier[i],lift});frontier.push(to);}
    }
  }
  const far=frontier.filter(p=>p.y>=scrollY+world.size*.68 && p.y<=scrollY+innerHeight-5 &&
    Math.hypot(p.x-position.x,p.y-position.y)>Math.min(p.size,position.size)*.22);
  const other=far.filter(p=>p.id!==place);
  if(!far.length){rest();return;}
  const locations=[...new Set(other.map(p=>p.id))];
  const enter=firstTrip==='enter' && locations.includes('dates');
  const id=enter?'dates':locations.length?pick(locations):null;
  const outside=firstTrip==='leave'?far.filter(p=>p.x<world.card.left||p.x>world.card.right||
    p.y<world.card.top||p.y>world.card.bottom):[];
  const options=outside.length?outside:other.length?other.filter(p=>p.id===id):far;
  if(enter)firstTrip='leave';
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
      legs.unshift({kind,to:node,lift,time:lift ? .65+distance/540 : .24+distance/Math.max(41,(node.size+source.size)*.285)});
    }
    node=from;
  }
  const landing=legs.at(-1);
  if(landing?.kind==='jump'){
    const walks=landing.to.links.filter(link=>!link.lift && link.to.id===landing.to.id &&
      Math.abs(link.to.x-landing.to.x)>world.size*.22);
    if(walks.length){
      const {to}=pick(walks);
      const distance=Math.abs(to.x-landing.to.x);
      legs.push({kind:'walk',to,lift:0,time:.24+distance/(world.size*.57)});
    }
  }
  // Pick an individual stopping point, so the navigation samples don't
  // become a set of exact spots the cat always returns to.
  const end=legs.at(-1)?.to;
  if(end?.id==='open-floor'){
    for(let i=0;i<8;i++){
      const to={x:end.x+(Math.random()-.5)*world.size*.95,y:end.y+(Math.random()-.5)*world.size*.36,id:end.id,size:end.size};
      const distance=Math.hypot(to.x-end.x,to.y-end.y);
      if(distance<world.size*.12 || to.y>scrollY+innerHeight-5 || to.y<scrollY+world.size*.68 ||
         !arcClear(world,end,to,0))continue;
      legs.push({kind:'walk',to,lift:0,time:.3+distance/(world.size*.5),free:true});break;
    }
  }
  if(!legs.length){rest();return;}
  recentStops.push(legs.at(-1).to);
  if(recentStops.length>5)recentStops.shift();
  let origin=position,facing=direction;
  for(const [i,leg] of legs.entries()){
    const dir=Math.sign(leg.to.x-origin.x)||facing;
    if(!i || dir!==facing)queue.push({kind:'stand',dir,time:dir===facing?.48:.85});
    queue.push(leg);
    origin=leg.to;facing=dir;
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
  const onScreen=p=>p.y>scrollY+12 && p.y-p.size*.68<scrollY+innerHeight-12;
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
    if(!next || Math.abs(next.size-leg.to.size)>1 || !arcClear(world,leg===active?leg.from:prev,next,leg.lift)){
      active=null;queue=[];break;
    }
    prev=next;
  }
}
function arcClear(w,a,b,lift){
  // Validate the originally selected arc, including its apex, when an
  // obstacle has moved. A lower alternative is only used by a fresh plan.

  const count=Math.max(1,Math.ceil((Math.abs(b.x-a.x)+Math.abs(b.y-a.y)+Math.abs(a.size-b.size)+lift*2)/16));
  let prev=a;
  for(let i=1;i<=count;i++){
    const p=onPath(a,b,lift,i/count);
    if(!clearArea(w,Math.min(p.x,prev.x),Math.max(p.x,prev.x),Math.min(p.y,prev.y)-lift/count**2,Math.max(p.y,prev.y),Math.max(p.size,prev.size)))return false;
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
function paint(pose,time,pivot=18,shadow=1){
  const size=position.size,scale=devicePixelRatio||1;
  const w=Math.ceil(size+4),h=Math.ceil(size*.69+7);
  if(canvas.width!==Math.ceil(w*scale)||canvas.height!==Math.ceil(h*scale)){
    canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);
    canvas.style.width=w+'px';canvas.style.height=h+'px';
  }
  canvas.style.transform='translate('+(position.x-w/2)+'px,'+(position.y-h+3)+'px)';
  ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,w,h);
  ctx.translate(w/2-size/2,h-3);ctx.scale(size/150,size/150);ctx.translate(0,-94);
  drawCat(ctx,{posture:pose,turn:direction,clock,poseTime:time,stride,pivot,walking:pose==='walk',still:reduced.matches,shadow});
  canvas.dataset.route=place;canvas.dataset.phase=active?.kind??'rest';canvas.dataset.pose=pose;
  canvas.hidden=false;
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
    if(active.to)direction=Math.sign(active.to.x-position.x)||direction;
  }
  active.elapsed+=dt;
  const t=clamp(active.elapsed/active.time,0,1);
  if(active.to){
    const next=onPath(active.from,active.to,active.lift,ease(t));
    if(!fits(world,next)){queue=[];active=null;dirty=true;raf=requestAnimationFrame(frame);return;}
    if(active.kind==='walk')stride+=Math.hypot(next.x-position.x,next.y-position.y)/((position.size+next.size)/2)*12;
    position=next;
    if(t===1){place=active.to.id;position.id=place;}
    if(active.kind==='jump')paint('pivot',active.elapsed,17.1+.8*Math.sin(Math.PI*t),1-Math.sin(Math.PI*t));
    else paint('walk',active.elapsed);
  }else if(active.kind==='stand'){
    paint('pivot',active.elapsed,15+(active.dir===direction?2:5)*ease(t));
  }else paint(active.pose,active.elapsed);
  if(t===1)active=null;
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
