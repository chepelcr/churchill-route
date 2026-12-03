import React from "react";
import { Audio, Video } from "@remotion/media";
import {
  AbsoluteFill, Composition, Freeze, Sequence, interpolate, registerRoot, staticFile,
  useCurrentFrame, useVideoConfig,
} from "remotion";
import { BrandEndLink, BrandReveal, BrandSignature, BrandSubtitle, BrandWash } from "../public/brand/remotion.jsx";

const introFrames = 130;
const rideFrames = 770;
const turnFrame = 848;
const waveFrames = 49;
const cocalWaveStart = 58;
const cocalFullCover = 150;
const cocalEnd = 193;
const cocalAudioFrames = 147;
const outroFrames = waveFrames + cocalEnd - cocalFullCover;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };

function Place({ title, detail }) {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const opacity = interpolate(frame, [0, fps * 0.17, durationInFrames - fps * 0.19, durationInFrames - 1],
    [0, 1, 1, 0], clamp);
  return <div style={{ position: "absolute", top: 209, left: 72, maxWidth: 895, opacity,
    translate: `0 ${(1 - opacity) * 14}px`, background: "var(--lrc-harbor)", borderLeft: "7px solid var(--lrc-gold)",
    borderRadius: "0 14px 14px 0", padding: "17px 27px", color: "var(--lrc-text)" }}>
    <div style={{ font: "46px/1.10 var(--lrc-font-display)" }}>{title}</div>
    {detail && <div style={{ marginTop: 9, font: "700 32px/1.1 var(--lrc-font-body)", color: "var(--lrc-gold)" }}>{detail}</div>}
  </div>;
}

function CocalEnd() {
  return <>
    <style>{".ocean-wash{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}"}</style>
    <BrandWash />
    <BrandReveal delay={110} distance={32} style={{ position: "absolute", left: 76, top: 547 }}>
      <BrandSignature layout="stack" style={{ color: "var(--lrc-text-muted)", fontSize: 27, marginBottom: 19 }} />
      <div style={{ font: "84px/1.07 var(--lrc-font-display)", color: "var(--lrc-text)" }}>
        Nos vemos<br /><span style={{ color: "var(--lrc-gold)" }}>en el puerto.</span>
      </div>
      <BrandEndLink style={{ marginTop: 45 }} />
      <BrandSubtitle style={{ fontSize: 30, fontWeight: 700, marginTop: 15 }}>Enlace en el perfil</BrandSubtitle>
    </BrandReveal>
  </>;
}

function Ride() {
  const { fps } = useVideoConfig();
  const at = seconds => Math.round(seconds * fps);
  const technoStart = at(11.45);
  const technoFade = turnFrame - introFrames - technoStart;
  const technoFrames = technoFade + at(0.48);
  return <AbsoluteFill>
    <Video src={staticFile("video/reel-30/recorrido-continuo.mp4")} muted premountFor={fps}
      style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    <Sequence name="Entrada desde Calle 11" from={at(0.25)} durationInFrames={at(4.8)} premountFor={fps}>
      <Place title="Bajo la Municipalidad" detail="De Calle 11 a Avenida 2" />
    </Sequence>
    <Sequence name="Clínica · Avenida 2" from={at(6.35)} durationInFrames={at(2.25)} premountFor={fps}>
      <Place title="Clínica San Rafael" detail="Entrá por Avenida 2" />
    </Sequence>
    <Sequence name="Clínica · Calle 13" from={at(9.6)} durationInFrames={at(1.55)} premountFor={fps}>
      <Place title="Calle 13" detail="Salí por el segundo portón" />
    </Sequence>
    <Sequence name="Clínica · El Paseo" from={at(12.6)} durationInFrames={at(1.77)} premountFor={fps}>
      <Place title="Paseo de los Turistas" detail="Volvé a entrar" />
    </Sequence>
    <Sequence name="Clínica · Regreso a Avenida 2" from={at(15.35)} durationInFrames={at(1.4)} premountFor={fps}>
      <Place title="Avenida 2" detail="De vuelta al puerto" />
    </Sequence>
    <Sequence name="Vuelta nocturna por Calle 9" from={at(19.8)} durationInFrames={at(2.55)} premountFor={fps}>
      <Place title="Calle 9 de noche" detail="La Municipalidad y la Clínica" />
    </Sequence>
    <Sequence name="Radio de la mañana · Bits" durationInFrames={at(14.1)} premountFor={fps}>
      <Audio src={staticFile("musica/radio-8bit.m4a")} trimBefore={at(4)} premountFor={fps}
        volume={f => interpolate(f / fps, [0, 0.2, 11.45, 14.1], [0, 0.78, 0.78, 0], clamp)} />
    </Sequence>
    <Sequence name="Radio de noche · Tecno" from={technoStart} durationInFrames={technoFrames} premountFor={fps}>
      <Audio src={staticFile("musica/techno.wav")} trimBefore={at(3)} premountFor={fps}
        volume={f => interpolate(f, [0, at(2.65), technoFade, technoFrames - 1],
          [0, 0.81, 0.81, 0], clamp)} />
    </Sequence>
  </AbsoluteFill>;
}

function Outro() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // La ola termina de cubrir la calle antes del último cuadro de la captura.
  const endCardFrame = frame < waveFrames
    ? Math.round(interpolate(frame, [0, waveFrames], [cocalWaveStart, cocalFullCover], clamp))
    : cocalFullCover + frame - waveFrames;
  return <AbsoluteFill>
    <Freeze frame={endCardFrame}>
      <CocalEnd />
    </Freeze>
    <Audio src={staticFile("musica/cierre-cocal-completo.wav")}
      trimBefore={cocalAudioFrames - outroFrames} premountFor={fps}
      volume={f => interpolate(f, [0, 10], [0, 1], clamp)} />
  </AbsoluteFill>;
}

function Reel() {
  const { fps } = useVideoConfig();
  return <AbsoluteFill style={{ background: "var(--lrc-harbor)" }}>
    <Sequence name="Intro original · Cómo entrar y recorrer" durationInFrames={introFrames} premountFor={fps}>
      <Video src={staticFile("video/reel-30/intro-recorrer.mp4")} premountFor={fps}
        style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    </Sequence>
    <Sequence name="Recorrido continuo · mañana a noche" from={introFrames} durationInFrames={rideFrames} premountFor={fps}>
      <Ride />
    </Sequence>
    <Sequence name="Cierre · Nos vemos en el puerto" from={turnFrame}
      durationInFrames={outroFrames} premountFor={fps}>
      <Outro />
    </Sequence>
  </AbsoluteFill>;
}

registerRoot(() => <Composition id="ClinicaMunicipalidad30" component={Reel}
  durationInFrames={turnFrame + outroFrames} fps={30} width={1080} height={1920} />);
