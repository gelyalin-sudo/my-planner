// Each tile retains the original fur alpha. All walks share a ground line.
const atlas = new Image();
atlas.decoding = 'async';
atlas.src = new URL('chinchilla-life.webp', import.meta.url).href;
let fallback;
export const catReady = atlas.decode().catch(async () => {
  fallback = (await import('./cat-drawing.js')).drawCat;
});

const STILL = {sit: 6, stretch: 9, loaf: 10, sleep: 11, side: 12, roll: 14};
const WASH = [6, 7, 7, 8, 8, 7, 8, 6];
const PIVOT = [15, 16, 17, 18, 19, 20];
const RISE = [15, 16];
const CELL_WIDTH = 600, CELL_HEIGHT = 400, COLUMNS = 4;
let priorPose = '', lastTile = 0, previousTile = 0, changedAt = 0;

function tileFor({posture, stride, clock, poseTime}) {
  if (posture === 'walk') return Math.floor(stride * 6 / (2*Math.PI)) % 6;
  if (posture === 'wash') return WASH[Math.floor(poseTime / .39) % WASH.length];
  if (posture === 'turn' || posture === 'rise') {
    const sequence = posture === 'turn' ? PIVOT : RISE;
    return sequence[Math.min(sequence.length-1, Math.floor(poseTime / .145))];
  }
  // The matching pair of side-lying portraits lets the cat close its eyes.
  if (posture === 'side' && clock % 4.9 > 4.2) return 13;
  return STILL[posture] ?? 6;
}

function contactShadow(ctx, x, radius, opacity) {
  ctx.save();
  ctx.translate(x,94);
  ctx.scale(radius,3);
  const gradient=ctx.createRadialGradient(0,0,0,0,0,1);
  gradient.addColorStop(0,'rgba(73,58,59,'+opacity+')');
  gradient.addColorStop(1,'rgba(73,58,59,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

export function drawCat(ctx, state) {
  if (fallback) {
    const posture = ['rise','turn'].includes(state.posture) ? 'sit' : state.posture;
    fallback(ctx,{...state,posture,from:posture});
    return;
  }
  const {posture, turn, clock, walking} = state;
  const tile = tileFor(state);
  if (tile !== lastTile || posture !== priorPose) {
    previousTile=lastTile; lastTile=tile; changedAt=clock; priorPose=posture;
  }
  const motionAllowed = !state.still;
  const mix = motionAllowed ? Math.min(1, (clock-changedAt)/(walking ? .032 : .075)) : 1;
  const breathing = motionAllowed && ['sit','sleep','loaf','side','roll'].includes(posture)
    ? .35*Math.sin(clock*(posture==='sleep'?1.75:2.25)) : 0;
  ctx.save();
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  if(turn<0){ctx.translate(150,0);ctx.scale(-1,1);}
  contactShadow(ctx, walking?83:76, walking?56:42, walking?.15:.2);
  function draw(tileIndex, opacity) {
    ctx.globalAlpha=opacity;
    // All frames meet the same baseline, including during quiet breathing.
    ctx.drawImage(atlas,(tileIndex%COLUMNS)*CELL_WIDTH,Math.floor(tileIndex/COLUMNS)*CELL_HEIGHT,
      CELL_WIDTH,CELL_HEIGHT,0,-4-breathing,150,100+breathing);
  }
  if (mix<1 && previousTile!==tile) draw(previousTile,1-mix);
  draw(tile,previousTile===tile?1:mix);
  ctx.restore();
}
