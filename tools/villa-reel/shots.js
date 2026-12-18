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
import {DEFAULT_AVATAR, normalizeAvatar} from '/src/avatar/index.js';
import {nativityProfile} from '/src/avatar/costumes.js';
import {NATIVITY} from '/src/domain/nativity.js';
import materials from '/src/assets/materials.json';
import {lookFor} from '/src/avatar/people.js';
import {modelNow} from '/src/avatar/models.js';
import {band,dressForVilla} from '/src/avatar/holiday.js';
import {glide} from "/src/render/cameras/villaTour.js";
import {ringBell,updateBell} from "/src/game/villa.js";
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
 if(!crib?.infant)throw Error('Falta el Niño Dios en la captura del 25 de diciembre');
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
 for(const {role} of NATIVITY.figures) {
   const profile=nativityProfile(role,materials.seasons.nativity.people);
   if(profile) modelNow(normalizeAvatar(profile));
 }
 const bell=find('villa-bell');
 // Estos tres personajes llegan caminando tranquilos a su puesto. El del farol y el del buzón llegan en L, como se
 // llega de verdad: por el sendero del frente (el del farol de derecha a izquierda, el del buzón de izquierda a
 // derecha) y después rampa arriba. `route`: los puntos en el marco del puesto (metros); `arrive`: el cuadro en que
 // llegan, que es cuando empieza lo que hacen. Caminan a `PASO` con un arranque y una llegada suaves de `SUAVE`
 // segundos, así que salen tanto antes como pida su recorrido (antes del cuadro 0 si hace falta). Iban a 2,4–5,4 m/s
 // para llegar a tiempo desde donde estaban parados, y se veían trotando o corriendo. Se visten con su ropa: el
 // uniforme de la banda es sólo del tamborilero.
 const PASO=1.5, SUAVE=0.7;
 const role=(id,ref,route,arrive)=>{
   const look=lookFor('puerto',`villa-reel:${id}`);
   modelNow(look);
   const pts=route.map(q=>offset(ref,...q));
   const lens=pts.slice(1).map((q,i)=>Math.hypot(q.x-pts[i].x,q.y-pts[i].y)/W.PX_PER_M);
   const length=lens.reduce((a,b)=>a+b,0), duration=length/PASO+SUAVE;
   const at=pts[0];
   // la misma ropa caminando y tomando el relevo (`_avatar` es la que usa el peatón al dibujarse)
   const p={kind:'paseante',villaGuest:true,persistent:true,reelLead:true,seed:`villa-reel:${id}`,
     x:at.x,y:at.y,ang:ref.angle-pi/2,ph:id.length*1.3,wait:0,look,_avatar:look};
   pedestrians.push(p);
   return {id,ref,route:pts,lens,length,duration,start:arrive-duration*30,actor:p,look};
 };
 const lanternNPC=role('farol',shop,[[5.2,6],[.55,6],[.59,1.36]],110);
 const mailboxNPC=role('buzon',box,[[-4.6,6],[-.4,6],[-.32,1.84]],278);
 const bellNPC=role('campana',bell,[[-6.8,7.6],[-.41,.92]],411);
 // el punto a `s` metros del recorrido
 const along=(npc,s)=>{
   const {route:R,lens}=npc;
   s=Math.max(0,Math.min(npc.length,s));
   for(let i=0;i<lens.length;i++){
     if(s<=lens[i]||i===lens.length-1){const k=lens[i]?Math.min(1,s/lens[i]):0,a=R[i],b=R[i+1];return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k};}
     s-=lens[i];
   }
 };
 // dónde va cada uno en el cuadro f: velocidad pareja con arranque y llegada suaves (un trapecio), mirando hacia
 // donde camina; en las esquinas el rumbo sale de los puntos 0,4 m antes y después, así el giro se reparte
 const walkAt=(npc,f)=>{
   const t=Math.max(0,Math.min(npc.duration,(f-npc.start)/30)), T=npc.duration, v=npc.length/(T-SUAVE), ta=SUAVE;
   const s=t<ta?v*t*t/(2*ta):t>T-ta?npc.length-v*(T-t)**2/(2*ta):v*ta/2+v*(t-ta);
   const p=along(npc,s), q0=along(npc,Math.max(0,s-0.4)), q1=along(npc,Math.min(npc.length,s+0.4));
   const ang=Math.hypot(q1.x-q0.x,q1.y-q0.y)>1e-6?Math.atan2(q1.y-q0.y,q1.x-q0.x)
     :Math.atan2(npc.route[1].y-npc.route[0].y,npc.route[1].x-npc.route[0].x);
   return {x:p.x,y:p.y,ang};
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
   key(405,bell,[3.95,3.81,4.45],[-.14,1.66,.45],59),
   key(413,bell,[3.82,2.35,3.22],[-.18,1.58,.53],56),
   key(423,bell,[3.53,2.06,2.95],[-.14,1.61,.46],53),
   key(435,bell,[3.32,1.99,2.8],[-.12,1.57,.45],54),
   key(448,bell,[3.8,2.65,3.27],[-.12,1.7,.44],56),
   key(472,origin,[-1,17,15],[0,15.6,0],64),
   key(493,origin,[-12,21,9],[-2,14,-1],67),
   key(516,origin,[-16,14,7],[-18,4,-4],69),
   key(539,ride,[4.2,6,11],[0,4.4,1],72),
   key(562,ride,[-2,4.65,10.3],[0,4,1],72),
   key(578,ride,[-7.7,8,11],[0,4,0],67),
   key(598,origin,[-22,19,12],[-12,4,-4],68),
   key(610,origin,[-19,20,12],[-6,3,13],69),
   key(622,origin,[-12,15,9],[-10,3,28],70),
   key(643,origin,[-.3,6.2,13],[.7,3,34],67),
   key(664,origin,[.35,3.48,23],[.7,4.9,46],65),
   key(685,origin,[2.3,6.72,33],[.7,9.8,46],59),
   key(712,origin,[2.7,16.52,38],[.7,18.32,46],53),
   key(728,origin,[1.9,18.7,39.65],[.7,18.84,46],49),
   key(745,origin,[7,23,43.2],[.7,18.84,46],58),
   // LA ÚNICA TOMA AÉREA: de la estrella se sube por detrás del árbol hasta ver el parque entero y se baja al pesebre
   key(773,origin,[10,66,82],[1,3,-3],65),
   key(792,origin,[12,69,84],[1,3,-4],65),
   key(830,origin,[16,69,83],[1,3,-5],65),
   key(855,origin,[18,65,76],[2,3,-7],65),
   key(879,origin,[25,42,16],[14,3,-36],65),
   key(908,crib,[1,12,13],[0,4,-7.2],61),
   key(932,crib,[.78,5.91,-.72],[-.4,4.1,-6.64],56),
   key(953,crib,[.65,5.61,-3.04],[-.24,3.77,-7.59],54),
   key(982,crib,[.13,5.91,-5.51],[.03,3.42,-8.06],49),
   key(1020,crib,[-.04,6.01,-5.4],[.03,3.44,-8.06],49),
   key(1070,crib,[.64,6.06,-1.43],[.03,3.61,-8.06],54),
   // Abrir la toma para dejar aire sobre las alas y espacio para el título al pie.
   key(1139,crib,[1.05,6.25,2.55],[-.14,4.55,-8.06],56),
   key(1215,crib,[.92,6.12,4.95],[-.14,4.71,-8.06],55),
   key(1261,crib,[.9,6.12,5.07],[-.14,4.73,-8.06],55)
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
  const performer=f>=110&&f<203?lanternNPC:f>=278&&f<371?mailboxNPC:f>=411&&f<472?bellNPC:null;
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
  }else if(f<870){
    delete walk.visit;
    settleHero();
    if(performer===bellNPC){
      if(f===411&&!ringBell(walk))throw Error('Campana fuera de alcance del NPC');
      updateBell(walk);
      if(f>=447)bellNPC.actor.ang=bell.angle-pi/2;
    }
    if(f>=447)walk.lights.start=t-(1.2+17.52*slide(447,724));
  }else{
    walk.actor=hero;state.player.avatar=DEFAULT_AVATAR;
    delete walk.lights;
    const k=slide(868,955);
    move(crib,-1.42-.42*k,-.7-4.98*k,-pi/2+.62*progress(944,973),k<1?1.76:0);
    // Se detienen las baquetas antes de inclinarse hacia el Niño.
    walk.drumBeat = Math.min(f,1110)/15;
    walk.gaitState.bow = .82*progress(1120,1157)*(1-progress(1181,1222));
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
    const foreground=f<110 && Math.hypot(p.x-hero.x,p.y-hero.y)<5*W.PX_PER_M;
    if(p===state.parkWalk?.actor||(!p.reelLead&&(foreground||[crib,shop,box,bell].some(q=>Math.hypot(p.x-q.x,p.y-q.y)<(q===crib?39:10)))))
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
