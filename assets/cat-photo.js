// The motion strip contains registered in-between photos for each stride
// and pivot. Resting portraits retain their original higher resolution.
function sheet(name) {
  const img=new Image();
  img.decoding='async';
  img.src=new URL(name,import.meta.url).href;
  return img;
}
const portraits=sheet('chinchilla-life.webp');
const motion=sheet('chinchilla-motion.webp');
let hasMotion=false,fallback;
// The resting portrait can appear while the larger in-between strip loads.
export const catReady=portraits.decode().catch(async()=>{
  fallback=(await import('./cat-drawing.js')).drawCat;
});
motion.decode().then(()=>{hasMotion=true;},()=>{});

const STILL={sit:6,stretch:9,loaf:10,sleep:11,side:12,roll:14};
const WASH=[6,7,7,8,8,7,8,6];
const photo=i=>({img:portraits,w:600,h:400,col:i%4,row:Math.floor(i/4)});
const inbetween=(row,col)=>({img:motion,w:360,h:240,row,col});
function sprite({posture,stride,pivot,poseTime,clock}) {
  if(posture==='leap'){
    // Reach out with the forepaws, then gather them before contact.
    const i=Math.round(12*(.5-.5*Math.cos(Math.PI*poseTime)));
    return hasMotion?inbetween(Math.floor(i/6),i%6):photo(Math.round(i/6));
  }
  if(posture==='walk'){
    const i=Math.floor(stride*36/(2*Math.PI))%36;
    return hasMotion?inbetween(Math.floor(i/6),i%6):photo(Math.floor(i/6));
  }
  if(posture==='pivot'){
    const i=Math.round((pivot-15)*6);
    return hasMotion&&i<30?inbetween(6+Math.floor(i/6),i%6):photo(15+Math.round(i/6));
  }
  if(posture==='wash')return photo(WASH[Math.floor(poseTime/.42)%WASH.length]);
  if(posture==='side' && clock%4.9>4.2)return photo(13);
  return photo(STILL[posture]??6);
}

let previous,last,group='',changedAt=0;
function shadow(ctx,amount,walking) {
  if(!amount)return;
  ctx.save();ctx.translate(75,94);ctx.scale(walking?48:32,2.4);
  const gradient=ctx.createRadialGradient(0,0,0,0,0,1);
  gradient.addColorStop(0,'rgba(73,58,59,'+(amount*.16)+')');
  gradient.addColorStop(1,'transparent');
  ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
export function drawCat(ctx,state) {
  const {posture,turn,clock,walking}=state;
  if(fallback){
    const pose=posture==='pivot'?'sit':posture==='leap'?'walk':posture;
    fallback(ctx,{...state,posture:pose,from:pose,blend:1});return;
  }
  const frame={...sprite(state),turn};
  const key=posture+turn+(posture==='wash'||posture==='side'?':'+frame.row+','+frame.col:'');
  if(key!==group){previous=last;changedAt=clock;group=key;}
  last=frame;
  const t=state.still||!previous?1:Math.min(1,(clock-changedAt)/.22);
  const mix=t*t*(3-2*t);
  const breath=!walking&&!state.still&&posture!=='pivot'&&posture!=='leap'?.32*Math.sin(clock*(posture==='sleep'?1.75:2.25)):0;
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  shadow(ctx,state.shadow,walking||posture==='leap');
  if(state.compression){
    ctx.translate(0,94);ctx.scale(1,1-state.compression);ctx.translate(0,-94);
  }
  function draw(f,alpha) {
    ctx.save();ctx.globalAlpha=alpha;
    if(f.turn<0){ctx.translate(150,0);ctx.scale(-1,1);}
    ctx.drawImage(f.img,f.col*f.w,f.row*f.h,f.w,f.h,0,-4-breath,150,100+breath);
    ctx.restore();
  }
  if(mix<1)draw(previous,1-mix);
  // Premultiplied interpolation keeps white fur opaque through a pose change.
  if(mix>0){if(mix<1)ctx.globalCompositeOperation='lighter';draw(frame,mix);}
  ctx.restore();
}
