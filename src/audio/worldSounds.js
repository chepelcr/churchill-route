// Vite incluye los MP3 en el juego, también en el APK. El inventario y las
// pruebas de Node importan este módulo sin Vite ni un dispositivo de audio.
const packed = import.meta.env?.MODE
  ? import.meta.glob("./sfx/*.mp3", { eager: true, query: "?inline", import: "default" })
  : {};

// Cada efecto se decodifica una sola vez, la primera vez que se necesita.
async function decode(ctx, key) {
  const url = packed["./sfx/" + key + ".mp3"];
  const base64 = url.slice(url.indexOf(",") + 1);
  if (Uint8Array.fromBase64) return ctx.decodeAudioData(Uint8Array.fromBase64(base64).buffer);
  const raw = atob(base64), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return ctx.decodeAudioData(bytes.buffer);
}

export function worldSounds(ctx, busOf) {
  const clips = new Map();
  function load(key) {
    if (clips.has(key)) return clips.get(key);
    const clip = {};
    clips.set(key, clip);
    decode(ctx, key).then((buffer) => {
      clip.buffer = buffer;
    }).catch(() => { /* Sin códec, se conserva sólo el efecto sintetizado. */ });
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
    if (!clip.level || Math.abs(level - clip.level) > 0.0005 || !level) {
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
    if (!buffer) return false;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = level * 0.32;
    source.connect(gain).connect(busOf("rides"));
    source.start();
    return true;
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
      // Cada archivo puede llegar o fallar por separado.
      const roll = loop("rieles", "rides", S ? level * S.roll * 0.29 : 0, S ? (0.61 + S.pitch * 0.73) * (S.bend ?? 1) : 1);
      const chain = loop("cadena", "rides", S ? level * S.drive * 0.39 : 0, S ? (S.chainRate ?? 1) * (S.bend ?? 1) : 1, 0.04);
      return { roll, chain, release: !!S?.release && level > 0.02 && release(level) };
    },
    island: (level) => loop("isla", "isle", level * 0.075, 1, 0.4),
    sea: (level) => loop("olas", "waves", level * 0.14, 1, 0.14),
    quiet() { for (const key of clips.keys()) loop(key, null, 0, 1, 0.035); },
    playing() { return [...clips].filter(([, q]) => q.source).map(([id]) => id); },
  };
}
