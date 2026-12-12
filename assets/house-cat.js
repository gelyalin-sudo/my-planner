(() => {
  const pet = document.createElement('canvas');
  pet.id = 'house-cat';
  pet.setAttribute('aria-hidden', 'true');
  const ctx = pet.getContext('2d');
  if (!ctx || !window.ResizeObserver) return;
  const art = new Image();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const spaces = [];
  const between = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function perch(host, name, leftBound, rightBound, floor = false) {
    const parent = document.querySelector(host);
    const el = document.createElement('div');
    el.className = floor ? 'pet-space pet-floor' : 'pet-space pet-shelf';
    el.dataset.place = name;
    el.setAttribute('aria-hidden','true');
    parent.append(el);
    spaces.push({parent, el, leftBound, rightBound, floor});
  }
  perch('.scene','месяц','.heading','#fur-toggle');
  perch('.bar','шапка','.logo','nav');
  perch('.dayhead','дела дня','.dayhead > div','#day-add');
  perch('#calendar-view','под календарём',null,null,true);
  perch('#list-view','список',null,null,true);
  perch('#week-view','итоги',null,null,true);

  function measure() {
    const results = [];
    const nav = document.querySelector('nav').getBoundingClientRect();
    const bottom = nav.top > 100 && innerWidth <= 620 ? nav.top - 6 : innerHeight;
    for (const space of spaces) {
      const {parent,el,leftBound,rightBound,floor} = space;
      const box = parent.getBoundingClientRect();
      if (!box.width || box.bottom <= 0 || box.top >= bottom) continue;
      if (!floor) {
        const left = document.querySelector(leftBound).getBoundingClientRect();
        const endSelector = parent.matches('.bar') && innerWidth <= 900 ? '.user' : rightBound;
        const right = document.querySelector(endSelector).getBoundingClientRect();
        const start = Math.max(box.left + 4, left.right + 9);
        let end = Math.min(box.right - 4, right.left - 8);
        let height = box.height - 4;
        let top = 'auto';
        if (parent.matches('.scene')) {
          // Choose the larger unobstructed rectangle beside or above the motion button.
          const aboveHeight = Math.max(0, right.top - box.top - 6);
          const aboveWidth = box.right - 4 - start;
          if (Math.min(aboveWidth, aboveHeight*1.5) > Math.min(end-start, height*1.5)) {
            end = box.right - 4;
            height = aboveHeight;
            top = '1px';
          }
        } else if (parent.matches('.bar')) {
          top = '2px';
          if (nav.top >= box.top && nav.top < box.bottom && nav.left < end && nav.right > start) {
            height = Math.max(0, nav.top-box.top-5);
          }
        }
        el.style.left = (start-box.left)+'px';
        el.style.width = Math.max(0,end-start)+'px';
        el.style.height = Math.max(0,height)+'px';
        el.style.top = top;
      }
      const area = el.getBoundingClientRect();
      const height = Math.min(136,area.height);
      const width = Math.min(height*1.5,area.width-2);
      if (width<50 || area.bottom>bottom+1 || area.bottom-height<0) continue;
      results.push({el,width:area.width,cat:width});
    }
    return results;
  }

  const activities = {
    wash:[[4,.8],[5,.68],[6,.65],[5,.55],[6,.72],[5,.62],[6,.58],[4,1.0]],
    stretch:[[4,.6],[7,1.45],[8,1.4],[4,.65]],
    loaf:[[4,.75],[8,4.4],[4,.7]],
    nap:[[8,.85],[9,5.4],[8,.8]],
    lounge:[[10,1.4],[11,3.4],[10,1.0]],
    roll:[[10,.85],[12,3.3],[10,1.25]],
    watch:[[4,2.4],[8,1.1]]
  };
  let deck = ['wash'], lastAction = '';
  function nextActivity() {
    if (!deck.length) {
      deck=Object.keys(activities);
      for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
      if(deck.at(-1)===lastAction) [deck[0],deck[deck.length-1]]=[deck.at(-1),deck[0]];
    }
    return lastAction=deck.pop();
  }

  let area, candidates=[], x=0, aim=0, facing=1, steps=0, idle=0, action='wash', mode='walk';
  let lastTime=0, raf=0, geometryDirty=true, paintingTime=0, lastPose=0, oldPose=0, mixedAt=-1;
  function settle() {
    action=nextActivity();idle=0;mode='rest';
  }
  function enter(place, first=false) {
    area=place;area.el.append(pet);
    facing=Math.random()<.5?1:-1;
    x=first?clamp(area.width*.30,area.cat/2,area.width-area.cat/2):(facing>0?-area.cat*.5:area.width+area.cat*.5);
    aim=between(area.cat/2,area.width-area.cat/2);
    if(first && Math.abs(x-aim)>115) aim=x+Math.sign(aim-x)*110;
    mode='walk';steps=0;
    if(reduce.matches){x=area.width*.55;mode='still';}
  }
  function chooseOther() {
    const choices=candidates.filter(p=>p.el!==area.el);
    if(!choices.length){aim=between(area.cat*.45,area.width-area.cat*.45);mode='walk';return;}
    // The cat slips behind the edge and reappears on another unobstructed shelf.
    enter(choices[Math.floor(Math.random()*choices.length)]);
  }
  function paint(pose) {
    const w=area.cat, h=w*2/3, dpr=Math.min(2,devicePixelRatio||1);
    if(pet.width!==Math.round(w*dpr)||pet.height!==Math.round(h*dpr)){
      pet.width=Math.round(w*dpr);pet.height=Math.round(h*dpr);
      pet.style.width=w+'px';pet.style.height=h+'px';
    }
    pet.style.transform='translateX('+(x-w/2).toFixed(2)+'px)';
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    ctx.translate(facing<0?w:0,0);ctx.scale(facing,1);
    if(pose!==lastPose){oldPose=lastPose;lastPose=pose;mixedAt=paintingTime;}
    const mix=reduce.matches?1:clamp((paintingTime-mixedAt)/.09,0,1);
    const breath=mode==='rest'?Math.sin(idle*2.1)*.0035:0;
    function layer(id,alpha){
      ctx.globalAlpha=alpha;
      ctx.drawImage(art,(id%4)*360,Math.floor(id/4)*240,360,240,0,-h*breath,w,h*(1+breath));
    }
    if(mix<1)layer(oldPose,1-mix);
    layer(pose,mix);ctx.globalAlpha=1;
    pet.dataset.activity=mode==='rest'?action:mode;pet.dataset.pose=pose;
  }
  function busy(){
    return document.hidden || document.querySelector('dialog[open]') ||
      document.body.matches('.dragging') || !document.querySelector('#move-bar').hidden ||
      document.activeElement?.matches('input:not([type=checkbox]),textarea,select,[contenteditable=true]');
  }
  function frame(now) {
    raf=0;
    if(busy()){pet.hidden=true;lastTime=0;return;}
    if(geometryDirty){
      geometryDirty=false;candidates=measure();
      const current=candidates.find(p=>p.el===area?.el);
      if(current){area=current;aim=mode==='exit'?(facing>0?area.width+area.cat/2:-area.cat/2):clamp(aim,area.cat*.4,area.width-area.cat*.4);x=clamp(x,-area.cat/2,area.width+area.cat/2);}
      else if(candidates.length)enter(candidates[0],true);
      else {area=null;pet.hidden=true;lastTime=0;return;}
    }
    if(!area)return;
    pet.hidden=false;
    if(lastTime&&now-lastTime<32){raf=requestAnimationFrame(frame);return;}
    const dt=lastTime?Math.min(.1,(now-lastTime)/1000):0;lastTime=now;paintingTime+=dt;
    let pose=8;
    if(reduce.matches){mode='still';pose=9;}
    else if(mode==='rest'){
      idle+=dt;
      let t=idle;
      const sequence=activities[action];
      pose=sequence.at(-1)[0];
      for(const [id,seconds] of sequence){if(t<seconds){pose=id;break;}t-=seconds;}
      if(idle>=sequence.reduce((sum,p)=>sum+p[1],0)){
        if(candidates.length>1){
          mode='exit';facing=x<area.width/2?-1:1;aim=facing<0?-area.cat/2:area.width+area.cat/2;
        }else chooseOther();
      }
    }else{
      const delta=aim-x,step=Math.min(Math.abs(delta),area.cat*.75*dt);
      if(Math.abs(delta)>.5)facing=Math.sign(delta);
      x+=facing*step;steps+=step;
      pose=Math.floor(steps/(area.cat*.085))%4;
      if(Math.abs(aim-x)<.7){if(mode==='exit')chooseOther();else settle();}
    }
    paint(pose);
    if(!reduce.matches)raf=requestAnimationFrame(frame);
  }
  function wake(){
    geometryDirty=true;
    if(!raf&&art.complete&&art.naturalWidth)raf=requestAnimationFrame(frame);
  }
  const ro=new ResizeObserver(wake);
  for (const space of spaces) {
    ro.observe(space.parent);
    for (const bound of [space.leftBound, space.rightBound]) {
      if (bound) ro.observe(document.querySelector(bound));
    }
  }
  ro.observe(document.querySelector('.user'));
  const mo=new MutationObserver(wake);
  for(const node of document.querySelectorAll('dialog,#move-bar,#calendar-view,#list-view,#week-view,body')){
    mo.observe(node,{attributes:true,attributeFilter:['class','hidden','open']});
  }
  window.addEventListener('scroll',wake,{capture:true,passive:true});
  window.addEventListener('resize',wake);
  document.fonts.ready.then(wake);
  document.addEventListener('visibilitychange',wake);
  document.addEventListener('focusin',wake);
  document.addEventListener('focusout',wake);
  reduce.addEventListener('change',()=>{area=null;wake()});
  art.onload=wake;
  art.src = new URL('chinchilla.webp', document.currentScript.src).href;
})();
