// Cache the fine strands as vector paths so the fur stays sharp at any zoom.
const coats = new Map();
function coat(ctx, outline, x, y, density) {
  if (!coats.has(outline)) {
    const edge=document.createElementNS('http://www.w3.org/2000/svg','path');
    edge.setAttribute('d',outline);
    const length=edge.getTotalLength(), layers=[new Path2D(),new Path2D(),new Path2D()];
    const rim=[new Path2D(),new Path2D(),new Path2D()];
    let seed=913;
    function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
    for(let i=0;i<density;i++){
      const pos=(i+.4*rand())/density*length;
      const a=edge.getPointAtLength(pos), b=edge.getPointAtLength(Math.min(length,pos+.2));
      const mag=Math.hypot(a.x-x,a.y-y)||1, nx=(a.x-x)/mag,ny=(a.y-y)/mag;
      const spread=.35+1.6*rand();
      const layer=i%3;
      const dx=nx*.65,dy=ny*.38+.7;
      rim[layer].moveTo(a.x-nx*2,a.y-ny*2);
      rim[layer].quadraticCurveTo(b.x+.4*dx,b.y+.6*dy,a.x+dx*spread,a.y+dy*spread);
      const depth=.09+rand()*.86;
      const sx=x+(a.x-x)*depth, sy=y+(a.y-y)*depth;
      layers[layer].moveTo(sx,sy);
      layers[layer].quadraticCurveTo(sx+dx*1.4,sy+dy,sx+dx*3.2,sy+dy*(2+2*rand()));
    }
    coats.set(outline,{rim,layers,clip:new Path2D(outline)});
  }
  const cache=coats.get(outline);
  for(let i=0;i<3;i++){
    ctx.strokeStyle=['#e1d8d1','#efe9e1','#fffdf8'][i];ctx.lineWidth=[.65,.55,.45][i];ctx.stroke(cache.rim[i]);
  }
  ctx.save();ctx.clip(cache.clip);
  for(let i=0;i<3;i++){
    ctx.strokeStyle=['rgba(135,119,128,.12)','rgba(255,254,246,.47)','rgba(201,190,186,.21)'][i];
    ctx.lineWidth=[.37,.58,.5][i];ctx.stroke(cache.layers[i]);
  }
  ctx.restore();
}
// Coordinates are in illustration units, with the ground at y=94.
export function drawCat(ctx, { posture, clock, stride, walking, turn, from, blend }) {
  const mix = (a,b,t) => a+(b-a)*t;
  const ink='#605255', cream='#fffdf8', pale='#efece7', shade='#b8aeb5';
  function path(d, fill, stroke, width=1) {
    const p=new Path2D(d);
    if(fill){ctx.fillStyle=fill;ctx.fill(p);}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke(p);}
  }
  function fur(d,x,y,density,paint) {
    path(d,paint,'#c2b5b9',.45);
    coat(ctx,d,x,y,density);
  }
  function light(x,y,r,edge=shade){
    const g=ctx.createRadialGradient(x,y,1,x+4,y+5,r);
    g.addColorStop(0,'#fffefb');g.addColorStop(.30,'#fffdf6');g.addColorStop(.61,'#ede6e0');g.addColorStop(.83,'#d3c9cc');g.addColorStop(1,edge);return g;
  }
  function oval(x,y,rx,ry,fill,rotation=0){
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,rotation,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();
  }
  const poses={
    walk:[0,0,0,0],sit:[1,0,0,0],wash:[1,0,0,1],loaf:[.22,1,0,0],
    sleep:[.63,1,1,0],side:[0,1,.75,0],stretch:[0,.48,0,0],roll:[.1,1,.65,0]
  };
  const weight=key=>mix(from===key?1:0,posture===key?1:0,blend);
  const [sit,lie,closed,wash]=(poses[posture]||poses.walk).map((v,i)=>mix((poses[from]||poses.walk)[i],v,blend));
  const stretch=weight('stretch'),curl=weight('sleep'),roll=weight('roll'),side=weight('side');
  const sway=Math.sin(clock*2.1), grooming=(1+Math.sin(clock*4.2))*.5;
  const walk=walking?1:0,bob=walk*(.5+.5*Math.cos(stride*2))*1.6;
  const hx=104-14*sit+9*lie-24*curl+6*roll+4*stretch;
  const hy=40-10*sit+22*lie+7*roll+4*side+13*stretch+bob+wash*grooming*5;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  const shadow=ctx.createRadialGradient(0,0,2,0,0,55);
  shadow.addColorStop(0,'rgba(81,54,61,.22)');shadow.addColorStop(.7,'rgba(89,64,65,.07)');shadow.addColorStop(1,'rgba(89,64,65,0)');
  ctx.save();ctx.translate(76,94);ctx.scale(1,.083);oval(0,0,55,55,shadow);ctx.restore();
  if(turn<0){ctx.translate(150,0);ctx.scale(-1,1);}
  // The plume pivots at the rump, settling along the ground for resting poses.
  ctx.save();ctx.translate(44+7*sit,69+lie*8);
  ctx.rotate((-.56*sit-1.02*lie)+.125*Math.sin(clock*1.8));
  fur('M8 6 C-1 17 -22 11 -28 0 Q-39 -14 -30 -31 L-31 -37 L-27 -34 Q-25 -48 -16 -50 Q-7 -53 -5 -45 L-3 -47 Q1 -41 -4 -31 Q-15 -15 -7 -8 Q-2 -3 4 -8 Z',-16,-17,255,light(-23,-26,31));
  path('M-26 -9 Q-32 -24 -22 -36 M-22 -11 Q-25 -24 -17 -35 M-16 -7 Q-19 -15 -14 -25',null,'#f7f3ec',1.15);ctx.restore();
  function leg(x,phase,back,front) {
    const wave=Math.sin(stride+phase), reach=walk*7.7*wave+front*(stretch*11+lie*5);
    const lift=walk*5.4*Math.max(0,Math.cos(stride+phase));
    const foot=93-lift-(back?1.9:0)-lie*(3+roll*15),root=x+(front?-sit*9:sit*4)+lie*(front?8:-5);
    ctx.save();ctx.translate(root,foot);ctx.rotate(roll*(front?-.8:.85));
    path('M-7 -23 Q-7 -13 '+(reach-4)+' -4 Q'+(reach-6)+' 0 '+reach+' 0 Q'+(reach+11)+' 1 '+(reach+10)+' -3 Q'+(reach+10)+' -6 '+(reach+5)+' -7 L8 -23 Z',back?'#d7d0cd':light(0,-16,25),'#c2b9b7',.75);
    ctx.restore();
  }
  leg(46,Math.PI,1,0);leg(89,.48,1,1);
  leg(44,0,0,0);
  if(wash<.62)leg(86,Math.PI+.35,0,1);
  ctx.save();ctx.translate(68+3*sit,65+4*sit+11*lie-4*stretch+bob);
  ctx.rotate(-.17*sit+.10*stretch+.08*roll);ctx.scale(1-.12*sit+.08*lie,1+.14*sit-.32*lie+.016*sway);
  fur('M-39 3 C-42 -16 -28 -31 -6 -30 C14 -30 30 -22 39 -12 Q46 0 38 15 L40 14 Q36 23 25 25 L26 27 Q18 28 12 26 Q-3 30 -17 26 L-17 28 Q-27 26 -32 20 Q-40 15 -39 3Z',0,0,460,light(-15,-17,44));
  path('M-29 -11 Q-25 -23 -12 -25 M-32 -4 Q-31 -14 -24 -18 M-22 12 q4 8 12 8',null,'#f9f6ef',1.05);
  ctx.restore();
  if(roll>.02){
    ctx.save();ctx.globalAlpha=roll;ctx.translate(71,74);ctx.rotate(-.16);
    oval(0,0,23,14,light(-7,-5,25));
    for(const [x,y] of [[-17,-10],[9,-12]]){
      oval(x,y,6,9,light(x-2,y-3,10),-.18);oval(x,y+1,2.8,3.2,'#d6a4aa');
      for(const dx of [-2.9,0,2.9])oval(x+dx,y-3.5,.8,1.2,'#dcb4b6');
    }
    ctx.restore();
  }
  if(sit>.01 && lie<.99){
    ctx.save();ctx.globalAlpha=sit*(1-lie);
    for(const [x,rx] of [[47,10],[77,7.3]]){
      oval(x,90.8,rx,4.1,light(x-2,87.7,11));
      path('M'+(x+1)+' 90.6 q1.8 1 1.7 2.6 M'+(x+4)+' 90.5 q1.4 1 1.2 2.3',null,'#c6b8b7',.55);
    }
    ctx.restore();
  }
  // Soft chest ruff, sculpted cheeks and ears have their own lighting.
  ctx.save();ctx.translate(hx,hy);ctx.rotate(-.07+.045*Math.sin(clock*.92)+wash*(.12+.16*grooming)+curl*.58+side*.45+roll*1.03);
  ctx.save();ctx.scale(1,1-.64*lie);
  fur('M-20 1 C-34 10 -30 27 -26 34 L-23 32 Q-24 39 -18 43 L-15 40 Q-13 45 -5 47 L-6 43 Q4 47 11 42 L13 44 Q23 38 23 29 L26 29 Q30 14 19 4Z',0,23,300,light(-7,13,30));
  for(const [x,y] of [[-18,24],[-8,33],[5,29],[14,23]])path('M'+x+' '+y+' q1 5 4 7 q0 -3 2 -5',null,'#e3dcd6',.75);
  ctx.restore();ctx.scale(1.05,1.03);
  // The ears share the outer head silhouette; the inner shell sits in recess.
  fur('M-29 -2 Q-30 -12 -25 -16 Q-27 -30 -24 -36 Q-22 -39 -8 -27 Q1 -30 11 -26 Q22 -37 26 -35 Q29 -31 25 -16 Q31 -8 29 2 L32 3 L28 6 Q31 18 14 23 Q-4 32 -21 21 Q-29 18 -31 12 L-33 11 L-29 8 Q-32 5 -29 -2Z',0,1,380,light(-10,-12,38,'#b9aeb1'));
  path('M-22 -32 Q-22 -25 -20 -19 Q-16 -23 -12 -24 Z','#e5bbbd');path('M22 -31 L14 -24 Q20 -22 22 -19 Z','#e5bbbd');
  path('M-22 -29 L-21 -22 M21 -28 L20 -23',null,'#f5dbd8',1.5);
  const blink=Math.max(0,(Math.cos(clock*1.53+.8)-.988)/.012),eyeOpen=Math.max(.03,1-closed-blink-wash*grooming*.42);
  for(const [x,y,rx] of [[-8,-4,5.9],[15,-5,5.4]]){
    if(eyeOpen<.22){path('M'+(x-rx)+' '+y+' q'+rx+' 4 '+(2*rx)+' -1',null,ink,1.75);continue;}
    ctx.save();ctx.translate(x,y);ctx.scale(1,eyeOpen);
    oval(0,0,rx+1,6.55,'#74665f');oval(0,0,rx,5.85,'#a4b198');oval(.55,.1,rx*.68,5.35,'#302d2a');
    oval(-1.25,-2.3,1.65,1.7,'#fffef6');oval(2.55,2.15,.65,.72,'#e2ebd5');ctx.restore();
  }
  for(const [sx,sy] of [[-12,6],[-13,8],[-10,9],[14,6],[16,8]])oval(sx,sy,.55,.5,'#ae9697');
  oval(-2,8,8,5.2,light(-4,6,11));oval(10,7,7,5,light(10,5,11));
  path('M1 4 Q5 2 9 3.9 Q10 5 6 7.5 Q4 8 1 5.4Z','#c78990','#a5797a',.65);
  path('M5.6 7.7 l-.2 2 q-2.5 2.5 -5 .9 M5.4 9.7 q2 2.5 4.5 .5',null,'#887477',.9);
  if(wash>.6&&grooming<.4)oval(4,12,2,1.7,'#dc9ca4');
  for(const [x,y] of [[-16,8],[-17,12],[17,7],[18,10]]){
    const sign=x<0?-1:1;path('M'+x+' '+y+' q'+(sign*9)+' -2 '+(sign*19)+' 0',null,'#ad9e9b',.65);
  }
  if(wash>.02){
    ctx.save();ctx.translate(-8,35);ctx.rotate(wash*(.25+.36*grooming));ctx.translate(0,-wash*(5+12*grooming));
    path('M-5 6 Q-13 -4 -9 -15 Q-8 -21 -3 -20 Q2 -23 6 -17 Q10 -12 7 -5 L5 5Z',light(-3,-12,20),'#bdb2b2',.9);ctx.restore();
  }
  ctx.restore();ctx.restore();
}
