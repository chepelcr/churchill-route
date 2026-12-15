import {WORLD2D as W} from '/src/world2d/index.js';
import {state,pedestrians} from '/src/game/state.js';
import {setupCanvas,render as overlay} from '/src/render/canvas2d.js';
import {setupPerspective} from '/src/render/three/index.js';
import {beginCameraFrame} from '/src/render/camera.js';
import {beginLightFrame} from '/src/render/c2d/lights.js';
import {startExplore} from '/src/game/modes.js';
import {loadProgress} from '/src/game/progress.js';
import {startSeasonUpdates,villa,offset} from '/src/content/seasons.js';
import {advanceParade,updateVisit,visit,wishes} from '/src/game/villa.js';
import {parkWalkFloor} from '/src/game/parkWalk.js';
import {newGait,advanceGait} from '/src/game/gait.js';
import {advanceEntities} from '/src/game/physics.js';
import {maintainStreaming,setSpawnCamera} from '/src/game/spawns.js';
import {DEFAULT_AVATAR} from '/src/avatar/index.js';
import {modelNow} from '/src/avatar/models.js';
import {band,dressForVilla} from '/src/avatar/holiday.js';
import {parkWalkPose} from "/src/render/cameras/index.js";
import {ringBell} from "/src/game/villa.js";
import {designs} from '/src/domain/villaLights.js';
import {reliefAt} from '/src/render/centroRelief.js';

const dt=1/30, pi=Math.PI, ppm=W.PX_PER_M;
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
 console.log('tramos',pack.fixtures.filter(p=>p.reverse).map(p=>[p.id,p.waveStart]).join(' / '));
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
 const walk=state.parkWalk={phase:'walking',side:1,progress:1,actor:{...offset(origin,0,32),ang:0,ph:0},
  footHeightM:0,gaitState:newGait(),cameraFacing:0,lookYaw:0,vx:0,vy:0};
 modelNow(DEFAULT_AVATAR);modelNow(dressForVilla(DEFAULT_AVATAR,band,true));
 const bell=find('villa-bell');
 const girl={...DEFAULT_AVATAR,hair:{style:'curly',color:'#392029'},top:{id:'jacket',color:'#038a89'},bottom:{id:'jeans',color:'#172e53'},skin:'#cf895d',accessories:[{id:'santa',color:'#c82032'}]};
 modelNow(girl);
 const holiday={gear:{},lanterns:[{...designs[1],id:1,ready:true}],active:null};
 const final=document.createElement('canvas');
 final.width=canvas.width;final.height=canvas.height;
 const ctx=final.getContext('2d');
 const position=(ref,x,y,z)=>{
   const p=offset(ref,x,z);return [p.x,p.y,ground(ref)+y];
 };
 let last=-1;
 function frame(f){
  const t=f/30;
  const camera=(ref,eye,aim,fovDeg)=>({eye:position(ref,...eye),aim:position(ref,...aim),fovDeg});
  const move=(ref,u,v,facing,speed=0)=>{
   Object.assign(walk.actor,offset(ref,u,v),{ang:ref.angle+facing});
   walk.footHeightM=parkWalkFloor(walk.actor.x,walk.actor.y)-ground(walk.actor);
   advanceGait(walk.gaitState,speed*dt,dt,1);
  };
  state.villaClock=t;
  const drummer=f<185||f>=810;
  state.player.avatar=drummer?DEFAULT_AVATAR:girl;
  state.progress.holiday=drummer?{gear:band,lanterns:[]}:holiday;
  const progress=(a,b)=>ease((f-a)/(b-a));
  const slide=(a,b)=>clamp((f-a)/(b-a));
  let shot;
  if(f<124){
    const d=Math.max(0,t-2.1)*1.54, x=-9.12-d, k=progress(0,63), m=slide(63,124);
    move(origin,x,32,pi,d?1.54:0);
    shot=f<63?camera(origin,[x-1.62-1.02*k,1.96-.16*k,32.28-.43*k],[x-.47,1.27+.36*k,32],47+6*k)
     :camera(origin,[x-3.54,1.44+.55*m,30.85+1.97*m],[x,1.28,32],50);
  }else if(f<185){
    const k=slide(124,185);
    move(origin,-12.25-3*k,32,pi,1.5);
    shot=camera(origin,[-20+8*k,17-4*k,38-9*k],[0,10,0],59);
  }else if(f<246){
    const k=progress(185,245);
    move(shop,0.53,2.66-1.26*k,-pi/2,0.99*Math.sin(pi*k));
    holiday.active=f>=224?1:null;
    shot=camera(shop,[-1.8-.73*k,2.49,5.47-2.15*k],[0,1.43,.68],56);
  }else if(f<338){
    if(f===246){move(box,-.32,1.84,-pi/2); visit(walk,wishes[0]);}
    if(walk.visit) updateVisit(walk,dt);
    const k=progress(246,294),j=progress(315,337);
    shot=camera(box,[2.79-1.2*k+.67*j,2.53-.47*k,3.22-1.8*k+1.52*j],[0,1.31,.61],55-9*k+8*j);
  }else if(f<399){
    delete walk.visit;
    const k=slide(338,399);
    move(origin,-6,32,0);
    shot=camera(ride,[1.12-3.22*k,2.94+1.9*k,-11.7-4.5*k],[0,1.95+2.35*k,-3.35+2*k],75);
  }else if(f<810){
    const k=progress(399,429);
    move(bell,-.38,1.83-.61*k,-pi/2);
    if(f===429&&!ringBell(walk))throw Error('Campana fuera de alcance');
    shot=camera(bell,[3.92-.75*k,2.95-.81*k,4.6-1.04*k],[0,1.71,.58],55);
    if(f>=435){
      walk.lights.start=t-18.72*slide(435,810);
      shot=parkWalkPose(beginCameraFrame(),walk,false,dt).pose;
    }
  }else{
    delete walk.lights;
    const k=slide(810,887),m=progress(887,947),u=progress(948,1139);
    const x=-.92+.28*k,z=-1.1-4.78*k;
    move(crib,x,z,-pi/2,k<1?1.86:0);
    const y=parkWalkFloor(walk.actor.x,walk.actor.y)-ground(crib);
    if(f<887)shot=camera(crib,[x+3.93-1.4*k,y+2.12,z+2.46-.67*k],[x,y+1.4,z-.32],57);
    else if(f<948)shot=camera(crib,[x+.61-.23*m,y+2.35-.42*m,z-2.87+.92*m],[x,y+1.88-.55*m,z-.48],54-5*m);
    else shot=camera(crib,[.22+1.91*u,6.15+.32*u,-5.26+8.72*u],[.03,3.37+1.18*u,-8.06],49+5*u);
  }
  advanceParade(dt,(f-2)/30/.508474);
  advanceEntities(dt,false);
  state.cam.x=walk.actor.x;state.cam.y=walk.actor.y;
  return shot;
 }
 const draw=(f,shot)=>{
  beginLightFrame();
  const cam=beginCameraFrame();
  if(!view.draw(cam,1,dt,shot,f*dt,1))return false;
  ctx.drawImage(screen,0,0);
  state.attract=true;
  overlay(f*dt,cam,{screenOnly:true});
  state.attract=false;
  ctx.drawImage(canvas,0,0);
  return true;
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
   return final.toDataURL('image/jpeg',.97).split(',')[1];
 };
}
