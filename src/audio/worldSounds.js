// Muestras mono cortas. Se descargan una vez al necesitarlas, fuera del arranque,
// y se reutilizan incluso al cambiar de vehículo. Las voces sintéticas cubren la carga.
const root = import.meta.env?.BASE_URL || "/";
export function worldSounds(ctx, busOf) {
  const clips = new Map();
  function load(key) {
    if (clips.has(key)) return clips.get(key);
    const clip = {};
    clips.set(key, clip);
    fetch(root + "audio/sfx/" + key + ".mp3").then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.arrayBuffer();
    }).then((data) => ctx.decodeAudioData(data)).then((buffer) => {
      clip.buffer = buffer;
    }).catch(() => { /* sin red o sin códec: siguen los efectos sintetizados */ });
    return clip;
  }
  function loop(key, bus, level, rate = 1, ease = 0.09) {
    const clip = level > 0.0001 ? load(key) : clips.get(key);
    if (!clip?.buffer) return false;
    if (!clip.source && level > 0.0001) {
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = clip.buffer;
      source.loop = true;
      source.playbackRate.value = rate;
      gain.gain.value = 0;
      source.connect(gain).connect(busOf(bus));
      source.start();
      Object.assign(clip, { source, gain, level: 0, rate });
    }
    if (!clip.source) return false;
    const now = ctx.currentTime;
    if (Math.abs(rate - clip.rate) > 0.005) {
      clip.source.playbackRate.setTargetAtTime(rate, now, 0.055);
      clip.rate = rate;
    }
    if (Math.abs(level - clip.level) > 0.0005 || (!level && clip.level)) {
      clip.gain.gain.setTargetAtTime(level, now, ease);
      clip.level = level;
    }
    if (!level) {
      clip.source.stop(now + 5 * ease);
      clip.source = null;
    }
    return !!level;
  }
  function release(level) {
    const buffer = load("aire").buffer;
    if (!buffer) return;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = level * 0.32;
    source.connect(gain).connect(busOf("rides"));
    source.start();
  }
  return {
    engine(type, speed, rpm, boost) {
      const rate = (0.73 + rpm * 0.84) * (boost ? 1.14 : 1);
      const level = speed > 0.02 ? 0.13 + speed * 0.13 : 0;
      const bike = loop("moto", "engine", type === "bike" ? level : 0, rate);
      const car = loop("carro", "engine", type === "car" ? level : 0, rate);
      return bike || car;
    },
    coaster(train) {
      const { level = 0, S } = train || {};
      if (level) load("aire");
      loop("rieles", "rides", S ? level * S.roll * 0.29 : 0, S ? (0.61 + S.pitch * 0.73) * (S.bend ?? 1) : 1);
      loop("cadena", "rides", S ? level * S.drive * 0.39 : 0, S ? (S.chainRate ?? 1) * (S.bend ?? 1) : 1, 0.04);
      if (S?.release && level > 0.02) release(level);
    },
    island: (level) => loop("isla", "isle", level * 0.075, 1, 0.4),
    sea: (level) => loop("olas", "waves", level * 0.14, 1, 0.14),
    quiet() { for (const key of clips.keys()) loop(key, null, 0, 1, 0.035); },
    playing() { return [...clips].filter(([, q]) => q.source).map(([id]) => id); },
  };
}
