import {WORLD2D as W} from '/src/world2d/index.js';
import {state,pedestrians} from '/src/game/state.js';
import {setupCanvas} from '/src/render/canvas2d.js';
import {setupPerspective} from '/src/render/three/index.js';
import {beginCameraFrame} from '/src/render/camera.js';
import {beginLightFrame} from '/src/render/c2d/lights.js';
import {startExplore} from '/src/game/modes.js';
import {loadProgress} from '/src/game/progress.js';
import {startSeasonUpdates,villa,offset} from '/src/content/seasons.js';
import {advanceParade,parade,updateVisit,visit,wishes} from '/src/game/villa.js';
import {parkWalkFloor} from '/src/game/parkWalk.js';
import {newGait,advanceGait} from '/src/game/gait.js';
import {advanceEntities} from '/src/game/physics.js';
import {maintainStreaming,setSpawnCamera} from '/src/game/spawns.js';
import {DEFAULT_AVATAR} from '/src/avatar/index.js';
import {lookFor} from '/src/avatar/people.js';
import {modelNow} from '/src/avatar/models.js';
import {band,dressForVilla} from '/src/avatar/holiday.js';
import {glide} from "/src/render/cameras/villaTour.js";
import {ringBell} from "/src/game/villa.js";
import {designs} from '/src/domain/villaLights.js';
import {reliefAt} from '/src/render/centroRelief.js';

const dt=1/30, pi=Math.PI;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>(t=clamp(t),t*t*(3-2*t));
const ground=p=>W.groundZAt(p.x,p.y)+reliefAt(p.x,p.y);

export async function setup(){
 const canvas=document.querySelector('canvas');
 setupCanvas(canvas);
 const end=startSeasonUpdates();
 for(let i=0;!villa()&&i<200;i++)await new Promise(r=>setTimeout(r,25));
 if(!villa())throw Error('Falta el catálogo');
 end();
 const pack=villa(),site=W.CENTRO.places.find(p=>p.id==='mora');
 const origin={x:site.ox,y:site.oy,angle:site.ang};
 const find=k=>pack.fixtures.find(p=>p.kind===k);
 const crib=find('nativity'),ride=find('carousel'),shop=find('lantern-workshop'),box=find('christmas-mail');
 state.progress=loadProgress();
 state.player={name:'Puerto',avatar:DEFAULT_AVATAR};
 await W.ready(site.ox,site.oy,2200,2200);
 startExplore({...offset(origin,47,8),weather:'night'});
 state.attract=false;
 state.cam.x=site.ox;state.cam.y=site.oy;
 setSpawnCamera(site.ox,site.oy);maintainStreaming();
 const view=setupPerspective(canvas);
 const screen=document.querySelector('#game-perspective');
 const hero={...offset(origin,0,32),ang:0,ph:0};
 const walk=state.parkWalk={phase:'walking',direct:true,progress:1,actor:hero,
  footHeightM:0,gaitState:newGait(),cameraFacing:0,lookYaw:0,vx:0,vy:0};
 modelNow(DEFAULT_AVATAR);modelNow(dressForVilla(DEFAULT_AVATAR,band,true));
 const bell=find('villa-bell');
 // Estos tres personajes se crean antes del cuadro cero y llegan caminando a su puesto. El del farol y el del
 // buzón llegan en L, como se llega de verdad: por el sendero del frente (el del farol de derecha a izquierda, el
 // del buzón de izquierda a derecha) y después rampa arriba. `route`: los puntos en el marco del puesto (metros) y
 // el cuadro en que pasa por cada uno. Se visten con su ropa: el uniforme de la banda es sólo del tamborilero.
 const role=(id,ref,route,frames)=>{
   const look=lookFor('puerto',`villa-reel:${id}`);
   modelNow(look);
   const at=offset(ref,...route[0]);
   // la misma ropa caminando y tomando el relevo (`_avatar` es la que usa el peatón al dibujarse)
   const p={kind:'paseante',villaGuest:true,persistent:true,reelLead:true,seed:`villa-reel:${id}`,
     x:at.x,y:at.y,ang:ref.angle-pi/2,ph:id.length*1.3,wait:0,look,_avatar:look};
   pedestrians.push(p);
   return {id,ref,route:route.map(q=>offset(ref,...q)),frames,actor:p,look};
 };
 const lanternNPC=role('farol',shop,[[5.2,6],[.55,6],[.59,1.36]],[0,55,110]);
 const mailboxNPC=role('buzon',box,[[-4.6,6],[-.4,6],[-.32,1.84]],[172,224,278]);
 const bellNPC=role('campana',bell,[[-6.8,7.6],[-.38,1.22]],[360,422]);
 // dónde va cada uno en el cuadro f: tramo a tramo, arrancando y llegando suave, y mirando hacia donde camina
 const walkAt=(npc,f)=>{
   const {route:R,frames:F}=npc;
   if(f<=F[0])return {...R[0],ang:Math.atan2(R[1].y-R[0].y,R[1].x-R[0].x)};
   const i=Math.min(F.length-2,F.findLastIndex(t=>t<=f));
   const span=F[i+1]-F[i];
   let k=clamp((f-F[i])/span);
   if(i===0)k=k<.25?2*k*k:k;                 // arranca
   if(i===F.length-2)k=k>.75?1-2*(1-k)**2:k; // llega
   if(i===0&&F.length===2)k=ease((f-F[0])/span);
   const a=R[i],b=R[i+1],seg=Math.atan2(b.y-a.y,b.x-a.x);
   let ang=seg;
   // el giro de la esquina, repartido en un tercio de segundo a cada lado
   if(i>0&&f-F[i]<5){const prev=Math.atan2(a.y-R[i-1].y,a.x-R[i-1].x);ang=prev+Math.atan2(Math.sin(seg-prev),Math.cos(seg-prev))*(.5+(f-F[i])/10);}
   if(i<F.length-2&&F[i+1]-f<5){const next=Math.atan2(R[i+2].y-b.y,R[i+2].x-b.x);ang=seg+Math.atan2(Math.sin(next-seg),Math.cos(next-seg))*(.5-(F[i+1]-f)/10);}
   return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,ang};
 };
 const holiday={gear:{},lanterns:[{...designs[1],id:1,ready:true}],active:null};
 const position=(ref,x,y,z)=>{
   const p=offset(ref,x,z);return [p.x,p.y,ground(ref)+y];
 };
 // Un único spline para toda la película. En cada referencia local los
 // vectores indican desplazamiento lateral, altura y profundidad en metros.
 const key=(f,ref,eye,target,lens)=>[f,...position(ref,...eye),...position(ref,...target),lens];
 const keys=[
   key(0,origin,[-10.18,1.84,35.45],[-9.12,1.59,32],47),
   key(38,origin,[-9.2,1.88,35.68],[-9.12,1.57,32],50),
   key(58,origin,[-8.42,2.75,36.25],[-9.12,1.42,32],54),
   // sin toma aérea al comienzo: del tamborilero se pasa al taller siguiendo al del farol
   key(78,origin,[-8.3,3.4,36.9],[-10.9,1.45,30.6],57),
   key(96,shop,[2.3,3.3,8.6],[.45,1.5,3.4],57),
   key(110,shop,[1.2,3.9,6.6],[.2,1.65,.8],58),
   key(122,shop,[-1.1,3.98,3.73],[.1,1.53,.44],58),
   key(134,shop,[-2.43,2.46,2.57],[.06,1.59,.37],54),
   key(158,shop,[-2.54,2.3,1.65],[.06,1.54,.51],54),
   key(174,shop,[-2.78,3.1,2.44],[.12,1.49,.75],57),
   // por el sendero del frente, con el del buzón entrando de izquierda a derecha (por encima de las farolas)
   key(185,origin,[-7.5,8.6,34.8],[0,1.5,30],60),
   key(196,origin,[-1.5,5.2,36.5],[5.5,1.4,30.2],60),
   key(222,origin,[4.6,3.9,36.4],[11.4,1.4,29.8],58),
   key(250,box,[.4,3.2,8],[-.35,1.5,3.3],57),
   key(278,box,[1.8,3.0,3.2],[0,1.45,.9],56),
   key(300,box,[1.62,2.81,1.59],[0,1.39,.59],55),
   key(315,box,[1.13,2.07,1.38],[.01,1.38,.61],46),
   key(331,box,[1.14,2.01,1.22],[.01,1.34,.42],48),
   key(352,box,[1.05,1.98,1.32],[0,1.32,.36],46),
   key(368,box,[2.6,2.23,2.34],[0,1.17,.35],55),
   key(390,origin,[9.1,8.6,21],[2.6,2,10],62),
   key(412,bell,[3.54,2.63,4.34],[0,1.65,.61],56),
   key(431,bell,[2.96,2.18,3.29],[0,1.66,.51],54),
   key(446,bell,[3.75,3.49,4.95],[0,2,.2],58),
   key(478,origin,[-1,17,15],[0,15.6,0],64),
   key(504,origin,[-12,21,9],[-2,14,-1],67),
   key(533,origin,[-16,14,7],[-18,4,-4],69),
   key(562,ride,[4.2,6,11],[0,4.4,1],72),
   key(590,ride,[-2,4.65,10.3],[0,4,1],72),
   key(611,ride,[-7.7,8,11],[0,4,0],67),
   key(636,origin,[-22,19,12],[-12,4,-4],68),
   key(651,origin,[-19,20,12],[-6,3,13],69),
   key(666,origin,[-12,15,9],[-10,3,28],70),
   key(692,origin,[-.3,6.2,13],[.7,3,34],67),
   key(718,origin,[.35,3.48,23],[.7,4.9,46],65),
   key(744,origin,[2.3,6.72,33],[.7,9.8,46],59),
   key(778,origin,[2.7,16.52,38],[.7,18.32,46],53),
   key(798,origin,[1.9,18.7,39.65],[.7,18.84,46],49),
   key(819,origin,[7,23,43.2],[.7,18.84,46],58),
   // LA ÚNICA TOMA AÉREA: de la estrella se sube por detrás del árbol hasta ver el parque entero y se baja al pesebre
   key(842,origin,[16,44,66],[1,4,-8],66),
   key(868,origin,[24,38,8],[15,3,-38],66),
   key(900,crib,[1,12,13],[0,4,-7.2],61),
   key(928,crib,[.78,5.91,-.72],[-.4,4.1,-6.64],56),
   key(953,crib,[.65,5.61,-3.04],[-.24,3.77,-7.59],54),
   key(991,crib,[.13,5.91,-5.51],[.03,3.42,-8.06],49),
   key(1014,crib,[-.04,6.01,-5.4],[.03,3.44,-8.06],49),
   key(1070,crib,[1.16,6.19,-.38],[.03,4.3,-8.06],53),
   key(1139,crib,[2.13,6.47,3.46],[.03,4.55,-8.06],54)
 ];
 let last=-1;
 const roles=[lanternNPC,mailboxNPC,bellNPC];
 function frame(f){
  const t=f/30;

  const move=(ref,u,v,facing,speed=0)=>{
   Object.assign(walk.actor,offset(ref,u,v),{ang:ref.angle+facing});
   walk.footHeightM=parkWalkFloor(walk.actor.x,walk.actor.y)-ground(walk.actor);
   advanceGait(walk.gaitState,speed*dt,dt,1);
  };
  const settleHero=()=>Object.assign(hero,offset(origin,-7.2,27),{ang:origin.angle-pi/2,ph:hero.ph||0});
  state.villaClock=t;
  state.player.avatar=DEFAULT_AVATAR;
  state.progress.holiday={gear:band,lanterns:[]};
  const progress=(a,b)=>ease((f-a)/(b-a));
  const slide=(a,b)=>clamp((f-a)/(b-a));
  for(const npc of roles){
    Object.assign(npc.actor,walkAt(npc,f));
    npc.actor.baseM=parkWalkFloor(npc.actor.x,npc.actor.y)-ground(npc.actor);
    npc.actor.reach=null;
  }
  const performer=f>=110&&f<203?lanternNPC:f>=278&&f<371?mailboxNPC:f>=422&&f<478?bellNPC:null;
  walk.actor=performer?.actor||hero;
  if(performer)walk.footHeightM=performer.actor.baseM;
  if(performer)state.player.avatar=performer.look;
  // el uniforme de la banda es del tamborilero: quien toma el relevo va con su ropa
  state.progress.holiday=performer===lanternNPC?holiday:performer?{gear:{},lanterns:[]}:{gear:band,lanterns:[]};
  if(f<110){
    // el tamborilero se va hacia el paseo central (a la derecha) mientras la cámara busca el taller
    const d=Math.max(0,t-1.9)*1.43;
    move(origin,-9.12+d,32,pi/2-progress(57,73)*pi/2,d?1.43:0);
  }else if(f<203){
    settleHero();
    if(performer===lanternNPC&&f===110){holiday.active=1;visit(walk,"lantern");}
    if(walk.visit)updateVisit(walk,dt);
  }else if(f<378){
    if(f===203)delete walk.visit;
    if(f===371)delete walk.visit;
    settleHero();
    if(performer===mailboxNPC&&f===278)visit(walk,wishes[0]);
    if(walk.visit&&performer===mailboxNPC)updateVisit(walk,dt);
  }else if(f<838){
    delete walk.visit;
    settleHero();
    if(performer===bellNPC){
      const pull=slide(f,422,430);
      bellNPC.actor.reach={R:[.45,1.78+.62*pull,.28]};
      if(f===429&&!ringBell(walk))throw Error('Campana fuera de alcance del NPC');
    }
    if(f>=435)walk.lights.start=t-18.72*slide(435,790);
  }else{
    walk.actor=hero;state.player.avatar=DEFAULT_AVATAR;
    delete walk.lights;
    const k=slide(868,955);
    move(crib,-1.09+.28*k,-.7-5.09*k,-pi/2,k<1?1.76:0);
  }
  advanceParade(dt,(f-2)/30/.508474);
  // El protagonista ocupa el lugar del tamborilero de la procesión.
  parade.path.length=0;
  advanceEntities(dt,false);
  state.cam.x=walk.actor.x;state.cam.y=walk.actor.y;
  const [x,y,z,a,b,c,fovDeg]=glide(keys,f);
  return {eye:[x,y,z],aim:[a,b,c],fovDeg,up:[0,0,1],free:1};
 }
 const draw=(f,shot)=>{
  beginLightFrame();
  const cam=beginCameraFrame();
  // El pase a pie usa la capa de perspectiva completa sin el tinte del mapa.
  // Reservar el espacio de los actores sin sacar al público de la simulación.
  const extras=[];
  for(let i=pedestrians.length-1;i>=0;i--){
    const p=pedestrians[i];
    if(p===state.parkWalk?.actor||(!p.reelLead&&[crib,shop,box,bell].some(q=>Math.hypot(p.x-q.x,p.y-q.y)<(q===crib?39:10))))
      extras.push([i,pedestrians.splice(i,1)[0]]);
  }
  try{return view.draw(cam,1,dt,shot,f*dt,0)}
  finally{for(const [i,p] of extras.reverse())pedestrians.splice(i,0,p)}

 };
 const first=frame(0);last=0;
 for(let i=0;i<10;i++){draw(0,first);await new Promise(r=>setTimeout(r,10));}
 console.log('ready',screen.width,screen.height,pedestrians.length);
 return f=>{
   let shot=first;
   if(f<last)throw Error('Usar cuadros en orden');
   for(let i=last+1;i<=f;i++)shot=frame(i);
   last=f;
   if(!draw(f,shot))throw Error('Faltan mosaicos');
   return screen.toDataURL('image/jpeg',.97).split(',')[1];
 };
}
