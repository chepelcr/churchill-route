import React from "react";
import { Audio, Video } from "@remotion/media";
import { AbsoluteFill, Composition, Sequence, interpolate, registerRoot, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { BrandMark, BrandWaves, Ferry } from "../public/brand/remotion.jsx";
import route from "./reel-30-portones.json";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
const routeCopy = [
  ["Entrá por", "Avenida 2"],
  ["Salí por", "Calle 13"],
  ["Volvé a entrar por", "el Paseo"],
  ["Salí otra vez por", "Avenida 2"],
];

function Footage({ name, trimBefore = 0, rate = 1 }) {
  const { fps } = useVideoConfig();
  return <Video src={staticFile(`video/reel-30/${name}.mp4`)} trimBefore={Math.round(trimBefore * fps)} playbackRate={rate}
    muted premountFor={fps} objectFit="cover" style={{ width: "100%", height: "100%" }} />;
}

function Caption({ title, caption, top = false }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = interpolate(frame, [0, 0.16 * fps], [0, 1], clamp);
  return <div style={{ position: "absolute", left: 84, right: 103, ...(top ? { top: 220 } : { bottom: 300 }),
    padding: "20px 29px", borderLeft: "8px solid var(--lrc-gold)", background: "#081d30eb", borderRadius: "0 15px 15px 0",
    opacity: enter, translate: `0 ${(1 - enter) * 25}px` }}>
    <div style={{ font: "58px/1.06 var(--lrc-font-display)", color: "var(--lrc-text)" }}>{title}</div>
    <div style={{ marginTop: 10, font: "700 42px/1.13 var(--lrc-font-body)", color: "var(--lrc-gold)" }}>{caption}</div>
  </div>;
}

function Hook() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ferryX = interpolate(frame, [0, 1.36 * fps], [0, 320], clamp);
  return <AbsoluteFill>
    <Footage name="clinica-adoquin" trimBefore={0.3} rate={1.3} />
    <AbsoluteFill style={{ background: "linear-gradient(165deg,#051929ed 2%,#06263890 45%,#06263830 78%)" }} />
    <div style={{ position: "absolute", left: 84, top: 176 }}>
      <BrandMark studio size={88} />
    </div>
    <div style={{ position: "absolute", left: 82, right: 110, top: 594,
      color: "var(--lrc-text)", font: "112px/0.98 var(--lrc-font-display)", textShadow: "0 8px 40px #071928" }}>
      Dos cuadras.<br /><span style={{ color: "var(--lrc-gold)" }}>Tres portones.</span>
    </div>
    <div style={{ position: "absolute", left: 84, top: 875, width: 420, height: 5, background: "#bcf0e8a6" }}>
      <div style={{ position: "absolute", bottom: 12, translate: `${ferryX}px ${3 * Math.sin(frame * 0.36)}px`,
        scale: "1.9", transformOrigin: "left bottom" }}><Ferry /></div>
    </div>
  </AbsoluteFill>;
}

function GateRun() {
  const { fps } = useVideoConfig();
  const at = (seconds) => Math.round(seconds * fps);
  return <AbsoluteFill>
    <Footage name="clinica-portones-15s" />
    {routeCopy.map(([caption, name], i) => <Sequence key={i} name={`${caption} ${name}`}
      from={at(route.labels[i])} durationInFrames={at((route.labels[i + 1] ?? 15) - route.labels[i])} premountFor={fps}>
      <div style={{ position: "absolute", left: 84, top: 212, padding: "17px 28px 20px", color: "var(--lrc-text)",
        background: "#081d30ed", borderRadius: 14, borderBottom: "6px solid var(--lrc-gold)" }}>
        <div style={{ font: "700 37px var(--lrc-font-body)", color: "var(--lrc-gold)" }}>{caption}</div>
        <div style={{ font: "61px var(--lrc-font-display)" }}>{name}</div>
      </div>
    </Sequence>)}
  </AbsoluteFill>;
}

function Closing() {
  return <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%,var(--lrc-harbor-light),var(--lrc-harbor))" }}>
    <BrandWaves opacity={0.75} />
    <div style={{ position: "absolute", left: 84, right: 104, top: 610 }}>
      <BrandMark size={120} />
      <div style={{ marginTop: 38, color: "var(--lrc-text)", font: "84px/1.04 var(--lrc-font-display)" }}>
        Date una vuelta<br />por el <span style={{ color: "var(--lrc-gold)" }}>puerto.</span>
      </div>
      <div style={{ color: "var(--lrc-ice)", marginTop: 32, font: "700 51px var(--lrc-font-body)" }}>churchill.jcampos.dev</div>
    </div>
  </AbsoluteFill>;
}

function Reel() {
  const { fps } = useVideoConfig();
  const at = (seconds) => Math.round(seconds * fps);
  return <AbsoluteFill style={{ background: "var(--lrc-harbor)" }}>
    <Sequence name="Dos cuadras, tres portones" durationInFrames={at(1.4)} premountFor={fps}><Hook /></Sequence>
    <Sequence name="La Municipalidad de norte a sur" from={at(1.4)} durationInFrames={at(2.1)} premountFor={fps}>
      <Footage name="muni-norte-sur" trimBefore={0.15} rate={1.8} />
      <Caption title="La Municipalidad" caption="El antiguo OIJ" />
    </Sequence>
    <Sequence name="Entrada al túnel y salida por Avenida 2" from={at(3.5)} durationInFrames={at(5.6)} premountFor={fps}>
      <Footage name="muni-tunel" rate={1.50} />
      <Caption title="Bajo la Municipalidad" caption="El túnel del antiguo OIJ" top />
    </Sequence>
    <Sequence name="La Clínica de oeste a este" from={at(9.1)} durationInFrames={at(1.6)} premountFor={fps}>
      <Footage name="clinica-lateral" rate={2.2} />
      <Caption title="Clínica San Rafael" caption="El muro de colores del Paseo" />
    </Sequence>
    <Sequence name="Arcos y piso de la galería" from={at(10.7)} durationInFrames={at(1.5)} premountFor={fps}>
      <Footage name="clinica-galeria" trimBefore={0.35} rate={1.58} />
      <Caption title="Bajo la teja" caption="Arcos y piso de mosaico" top />
    </Sequence>
    <Sequence name="Adoquín de Calle 9" from={at(12.2)} durationInFrames={at(0.8)} premountFor={fps}>
      <Footage name="clinica-adoquin" trimBefore={0.2} rate={1.6} />
      <Caption title="Calle 9" caption="Adoquín hexagonal" top />
    </Sequence>
    <Sequence name="Cuatro cruces en una toma" from={at(13)} durationInFrames={at(15)} premountFor={fps}><GateRun /></Sequence>
    <Sequence name="Cierre junto al mar" from={at(28)} durationInFrames={at(2)} premountFor={fps}><Closing /></Sequence>
    <Sequence name="Música tropical" durationInFrames={at(28.1)} premountFor={fps}>
      <Audio src={staticFile("musica/tropical-reel-30.wav")} trimBefore={at(3)} premountFor={fps}
        volume={(f) => interpolate(f / fps, [0, 0.12, 26.8, 28.1], [0, 0.8, 0.8, 0], clamp)} />
    </Sequence>
    <Sequence name="Oleaje" from={at(27.4)} durationInFrames={at(2.6)} premountFor={fps}>
      <Audio src={staticFile("musica/olas-revision.wav")} trimBefore={at(2.4)} premountFor={fps}
        volume={(f) => interpolate(f / fps, [0, 0.6, 2.15, 2.6], [0, 1, 1, 0], clamp)} />
    </Sequence>
  </AbsoluteFill>;
}

registerRoot(() => <Composition id="ClinicaMunicipalidad30" component={Reel} durationInFrames={900} fps={30} width={1080} height={1920} />);
