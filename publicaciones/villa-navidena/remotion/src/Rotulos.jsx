import React from "react";
import { AbsoluteFill, staticFile, useCurrentFrame } from "remotion";

const navy = "#0c2033", cream = "#fff6dc", gold = "#ffca62", aqua = "#54f5de";
const ease = n => (n = Math.min(1,Math.max(0,n)), n*n*(3-2*n));
const line = (copy, y, size, color, space = false) => <div style={{
  position:"absolute", top:y, left:"50%", transform:"translate(-50%,-50%)",
  color, fontFamily:space?"SpaceGrotesk":"Bungee", fontSize:size,
  lineHeight:1.1, whiteSpace:"nowrap", paintOrder:"stroke fill",
  WebkitTextStroke:(space?3:10)+"px "+navy, textShadow:"0 6px 0 "+navy,
}}>{copy}</div>;

export function Rotulos({shot}) {
  const frame = useCurrentFrame();
  const id = shot.id;
  if (!["P01","P03","P14","P15"].includes(id)) return null;
  const opacity = ease((frame-(id==="P01"?3:0))/8) * (id==="P15"?1:ease((shot.durationInFrames-frame)/7));
  return <AbsoluteFill style={{opacity, fontWeight:400, background:id==="P14"?"none":
    "linear-gradient(to bottom, transparent 59%, rgba(6,16,36,.95) 94%)"}}>
    <style>{`@font-face{font-family:Bungee;src:url("${staticFile("fonts/Bungee.ttf")}")} @font-face{font-family:SpaceGrotesk;src:url("${staticFile("fonts/Space.ttf")}")}`}</style>
    {id==="P01" && <>{line("¿OÍS ESO,",1404,87,cream)}{line("PUNTARENAS?",1514,108,gold)}
      {[222,858].map(x=><span key={x} style={{position:"absolute",left:x-18,top:1375,fontSize:42,color:cream}}>✦</span>)}</>}
    {id==="P03" && <>{line("PARQUE",1385,55,aqua)}{line("MORA Y CAÑAS",1480,99,cream)}</>}
    {id==="P14" && <div style={{position:"absolute",top:173,left:265,width:550,height:74,
      borderRadius:40,background:"#061628c9",font:"30px SpaceGrotesk",lineHeight:"74px",color:cream}}>
      <span style={{color:gold}}>✦</span>　ADELANTO · 25 DE DICIEMBRE</div>}
    {id==="P15" && <>{line("VILLA NAVIDEÑA",1384,82,cream)}{line("DEL PUERTO",1478,99,gold)}
      {line("Vení a vivir la Navidad.",1572,50,cream,true)}{line("churchill.jcampos.dev",1651,48,aqua,true)}</>}
  </AbsoluteFill>;
}
