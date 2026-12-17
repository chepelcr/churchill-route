import { Rotulos } from "./Rotulos.jsx";
import React from "react";
import {
  AbsoluteFill, Audio, Composition, OffthreadVideo, Sequence, interpolate, registerRoot,
  staticFile, useCurrentFrame, useVideoConfig,
} from "remotion";
import plan from "../public/Segui_el_tambor.json";
import { postal } from "./postal.js";

const gold = "#ffca69", cream = "#fff4d7";
const title = { fontFamily: "sans-serif", color: cream, fontWeight: 800, textAlign: "center" };
const ease = t => (t = Math.min(1, Math.max(0, t)), t * t * (3 - 2 * t));

// Ensayo del gesto en P05. Una sola mano mantiene la esquina hasta soltar la postal.
function Mail() {
  const frame = useCurrentFrame() + plan.sequences[4].from;
  const { x, y, handX, handY, turn, flap, pulse } = postal(frame);
  return <AbsoluteFill style={{ background: "#102839", justifyContent: "center" }}>
    <svg viewBox="0 0 900 950" width="100%" height="100%">
      <defs>
        <linearGradient id="box" x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#dc5240"/><stop offset="1" stopColor="#92233a"/>
        </linearGradient>
        <clipPath id="slot"><rect x="50" y="360" width="800" height="560"/></clipPath>
        <radialGradient id="light"><stop stopColor="#fff8b3"/><stop offset="1" stopColor="#ffcb5d" stopOpacity="0"/></radialGradient>
      </defs>
      <rect x="145" y="215" width="610" height="650" rx="42" fill="url(#box)"/>
      <rect x="113" y="170" width="674" height="106" rx="38" fill="#1a796d"/>
      <path d="M139 255H760" stroke={gold} strokeWidth="11"/>
      {Array.from({length:11}, (_,i)=><circle key={i} cx={180+i*54} cy="214" r="9" fill={cream}/>)}
      <rect x="219" y="321" width="462" height="87" rx="14" fill="#401e29"/>
      <rect x="224" y="322" width="452" height={80-66*flap} rx="9" fill={gold}/>
      <circle cx="450" cy="654" r="95" fill={gold}/>
      <circle cx="450" cy="654" r="79" fill="#bb3431"/>
      <path d="M450 592l17 39 44 5-33 29 10 44-38-23-38 23 10-44-33-29 44-5Z" fill={cream}/>
      <circle cx="450" cy="654" r="212" fill="url(#light)" opacity={pulse}/>
      <g clipPath="url(#slot)">
        <g transform={`translate(${x} ${y}) rotate(${turn})`}>
          <rect x="-176" y="-108" width="352" height="216" rx="12" fill={cream}/>
          <path fill="#379799" d="M-156-88H-12V88H-156Z"/>
          <path d="M-119 69l16-113h38l16 113Z" fill="white"/>
          <path d="M-110-51h52l-26-23Z M-106-24h44v22h-44Z M-112 18h56v23h-56Z" fill="#df483a"/>
          <path stroke="#ad7152" strokeWidth="5" d="M16-2h123 M16 21h123 M16 44h79"/>
          <rect x="93" y="-85" width="60" height="55" fill="#cc4931"/>
        </g>
      </g>
      <g transform={`translate(${handX} ${handY})`}>
        <path d="M410 155L110 0" stroke="#2b8979" strokeWidth="122"/>
        <path d="M120 5l-65-21" stroke={gold} strokeWidth="120"/>
        <path d="M77-32L4-57Q-27-65-25-26L-19 13Q-6 50 50 51L81 41Z" fill="#d6976e"/>
        <rect x="-47" y="-49" width="95" height="41" rx="20" fill="#f5bd8b" transform="rotate(14)"/>
      </g>
    </svg>
  </AbsoluteFill>;
}

function Shot({ shot, clip, rotulos = true }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const size = Math.min(width, height);
  const fade = Math.min(ease(frame / 6), ease((shot.durationInFrames - frame) / 6));
  const counter = plan.drumHits.filter(hit => hit.frame <= shot.from + frame).length;
  const beat = plan.drumHits[counter - 1];
  const accent = beat ? interpolate(shot.from + frame - beat.frame, [0, 5], [1, 0], {extrapolateRight:"clamp"}) : 0;
  const sign = shot.copy.split(" | ");
  return <AbsoluteFill style={{ ...title, background: "#102839", justifyContent: "center", alignItems: "center" }}>
    {clip ? <OffthreadVideo muted src={staticFile(clip)} style={{width,height,objectFit:"cover"}}/> :
      shot.id === "P05" ? <Mail/> : <>
        <div style={{color:gold,fontSize:size*.034,letterSpacing:4}}>{shot.id} · PLAN DE CAPTURA</div>
        <div style={{fontSize:size*.07,margin:"3% 0"}}>{shot.name}</div>
        <div style={{fontSize:size*.035,maxWidth:size*.84,lineHeight:1.4,fontWeight:500}}>{shot.action}</div>
        <div style={{marginTop:48,color:gold,fontSize:size*.035,transform:`scale(${1+accent*.18})`}}>
          {beat && frame + shot.from <= plan.events.finalStrike && (beat.hand === "R" ? "● DERECHA" : "IZQUIERDA ●")}
        </div>
      </>}
    {clip && rotulos && width===1080 && <Rotulos shot={shot}/>}
    {!clip && shot.copy && <div style={{position:"absolute",bottom:"12%",opacity:fade,textShadow:"0 3px 10px #081a26"}}>
      {sign.map((line,i)=><div key={line} style={{fontSize:size*(i ? .043 : .059),color:i===2 ? gold : cream}}>{line}</div>)}
    </div>}
  </AbsoluteFill>;
}

function Villa({ clips = {}, rotulos = true, audio = true }) {
  return <>
    {audio && <Audio src={staticFile(plan.audio)}/>}
    {plan.sequences.map(shot=><Sequence key={shot.id} name={shot.name} from={shot.from} durationInFrames={shot.durationInFrames}>
      <Shot rotulos={rotulos} shot={shot} clip={clips[shot.id]}/>
    </Sequence>)}
  </>;
}
function Buzon() {
  return <><Audio src={staticFile(plan.audio)} trimBefore={plan.sequences[4].from}/><Mail/></>;
}
const clips = folder => Object.fromEntries(plan.sequences.map(({id})=>[id,folder+"/"+id+".mp4"]));
function PlanoSecuencia({ rotulos = true, audio = true }) {
  // La cámara vive en una sola pista. Las secuencias solo controlan la rotulación.
  const titles = [
    {id:"P01", from:0, durationInFrames:63},
    {id:"P03", from:86, durationInFrames:76},
    {id:"P14", from:922, durationInFrames:98},
    {id:"P15", from:1020, durationInFrames:120},
  ];
  return <AbsoluteFill>
    <OffthreadVideo muted src={staticFile("plano.mp4")}/>
    {audio && <Audio src={staticFile(plan.audio)}/>}
    {rotulos && titles.map(shot=><Sequence key={shot.id} from={shot.from} durationInFrames={shot.durationInFrames}>
      <Rotulos shot={shot}/>
    </Sequence>)}
  </AbsoluteFill>;
}

function Root() {
  const format = { fps: plan.fps, durationInFrames: plan.durationInFrames, width: plan.width, height: plan.height };
  return <>
    <Composition id="PlanoSecuencia" component={PlanoSecuencia} {...format} defaultProps={{rotulos:true,audio:true}}/>
    <Composition id="Cine" component={Villa} {...format} defaultProps={{clips:clips("cine"),rotulos:true,audio:true}}/>
    <Composition id="Villa" component={Villa} {...format} defaultProps={{clips:clips("juego"),rotulos:true,audio:true}}/>
    <Composition id="Guion" component={Villa} {...format} defaultProps={{audio:false}}/>
    <Composition id="VillaHorizontal" component={Villa} {...format} {...plan.alternate}/>
    <Composition id="Buzon" component={Buzon} {...format} durationInFrames={plan.sequences[4].durationInFrames}/>
  </>;
}
registerRoot(Root);
