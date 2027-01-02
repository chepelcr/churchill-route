#!/usr/bin/env python3
"""«El Año Viejo» (Crescencio Salcedo), en arreglo propio para la banda del Puerto: la corta de la función del Faro y la larga de
los parlantes de la explanada.

    python3 tools/fin-de-ano/musica.py public/audio [corta|larga] [--papeles] [--fichas]

La larga también la toca la orquesta en la tarima de la feria: con ella salen sus papeles (`--papeles`: sólo ellos) y la ficha con que el
juego pone a cada instrumento en el lugar de su músico (`--fichas`: sólo ella; `tools/orquesta/orquesta.py → desk`).

Hacen falta fluidsynth, ffmpeg, mido, numpy y scipy, y TimGM6mb (`apt install timgm6mb-soundfont`): el mismo set de instrumentos de
«Seguí el tambor» (`tools/villa-reel/musica.py`). POCAS TROMPETAS Y LIMPIAS: una lleva la melodía, otra la acompaña bajito y el trombón la
dobla una octava abajo, que es lo que le da el color de bronce. Cada sección de la banda se toca aparte y se mezcla aquí: las trompetas a la
izquierda, saxos y trombones a la derecha, que es lo que sale por cada torre de parlantes del Faro.

A 160 cada compás de cuatro dura 1,5 s exactos. Las dos EMPIEZAN EN LA PRIMERA NOTA DE LAS TROMPETAS, sin introducción: la anacrusa de
la fanfarria es el segundo 0 y su primer compás cae en 0,56 s (`start`: el segundo de un compás).
"""
import os
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

import mido
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR, TPB, BPM = 48000, 480, 160
BEAT = 60 / BPM
TIM = "/usr/share/sounds/sf2/TimGM6mb.sf2"
NOTE = {n: i for i, n in enumerate("C Db D Eb E F Gb G Ab A Bb B".split())}
rng = np.random.default_rng(2027)

# sección → (fuente, programa GM, lugar −1…1, nivel, cuánta sala)
BAND = {
    "tpt1": (TIM, 56, -0.3, 1.35, 0.26), "tpt2": (TIM, 56, -0.6, 0.5, 0.3), "tbn": (TIM, 57, 0.4, 0.9, 0.24), "tbn2": (TIM, 57, 0.7, 0.55, 0.26),
    "alto": (TIM, 65, 0.35, 0.6, 0.24), "tenor": (TIM, 66, 0.6, 0.5, 0.24), "clar": (TIM, 71, 0.2, 0.5, 0.3), "picc": (TIM, 72, 0.3, 0.26, 0.34),
    "tuba": (TIM, 58, 0.0, 1.0, 0.1), "bass": (TIM, 32, 0.0, 0.95, 0.05), "piano": (TIM, 0, 0.3, 0.45, 0.16), "glock": (TIM, 9, -0.3, 0.26, 0.4),
    "drum": (TIM, -1, 0.0, 1.0, 0.14), "latin": (TIM, -1, 0.0, 0.8, 0.14),
}


# cuánto sube cada uno en la fanfarria, y cuánto baja lo demás
LEAD_K, REST_K = {"tpt1": 1.1, "tpt2": .5, "tbn": .6, "tuba": 0, "bass": 0}, -0.25


def midi(name):
    return 12 * (int(name[-1]) + 1) + NOTE[name[:-1]]


# LAS MELODÍAS, en do menor: «tiempo:nota[:dura]», con el tiempo en negras desde el compás en que cae (negativo: la anacrusa)
FANFARE = [  # las trompetas, a dos voces: la de arriba y la de abajo
    "-1.5:G4:.45 -1:C5:.45 -.5:D5:.45 0:Eb5:.9 1:C5:.5 2:Eb5:.9 3:D5:.45 3.5:F5:.8",
    ".5:D5:.5 2.5:G4:.45 3:B4:.45 3.5:D5:.45",
    "0:F5:.4 .5:F5:.4 1:F5:.4 1.5:F5:.4 2:F5:.9 3:Eb5:.45 3.5:G5:.8",
    ".5:Eb5:.5 2.5:G4:.45 3:C5:.45 3.5:D5:.45",
    "0:Eb5:.9 1:C5:.5 2:Eb5:.9 3:D5:.45 3.5:F5:.8",
    ".5:D5:.5 2.5:G4:.45 3:B4:.45 3.5:D5:.45",
    "0:F5:.4 .5:F5:.4 1:F5:.4 1.5:F5:.4 2:F5:1.3 3.5:D5:.4",
]
UNDER = [
    "-1.5:Eb4:.45 -1:G4:.45 -.5:B4:.45 0:C5:.9 1:G4:.5 2:C5:.9 3:B4:.45 3.5:D5:.8",
    ".5:B4:.5 2.5:D4:.45 3:G4:.45 3.5:B4:.45",
    "0:D5:.4 .5:D5:.4 1:D5:.4 1.5:D5:.4 2:D5:.9 3:C5:.45 3.5:Eb5:.8",
    ".5:C5:.5 2.5:Eb4:.45 3:G4:.45 3.5:B4:.45",
    "0:C5:.9 1:G4:.5 2:C5:.9 3:B4:.45 3.5:D5:.8",
    ".5:B4:.5 2.5:D4:.45 3:G4:.45 3.5:B4:.45",
    "0:D5:.4 .5:D5:.4 1:D5:.4 1.5:D5:.4 2:D5:1.3 3.5:B4:.4",
]
STABS = {"tpt1": "Eb5", "tpt2": "G4", "tbn": "C4", "tbn2": "G3", "alto": "Eb5", "tenor": "C5"}
VERSE = ["-2:C5:.45 -1.5:C5:.45 0:Eb5:1.3 1.5:C5:.5 2:G4:.8 3:G4:.45 3.5:F4:.45", ".5:D4:.9 2:B4:.4 2.5:B4:.4 3:B4:.4 3.5:B4:.4",
         "0:D5:1.3 1.5:B4:.5 2:G4:.8 3:G4:.45 3.5:F4:.45", ".5:Eb4:1.1"]                     # yo no olvido al año viejo…
VERSE2 = ["-2:C5:.45 -1.5:C5:.45 0:Eb5:1.3 1.5:G4:.5 2:G4:.8 3:G4:.45 3.5:F4:.45"] + VERSE[1:]
CHORUS = ["-1:C5:.45 -.5:C5:.45 0:Eb5:.9 1:C5:.45 1.5:C5:.45 2:F5:.9 3:Eb5:.45 3.5:Eb5:.45", "0:D5:.9 1:B4:.45 1.5:B4:.45 2:D5:.9 3:B4:.45 3.5:B4:.45",
          "0:D5:.9 1:B4:.8 3.5:C5:.45", ".5:Eb5:.45 1:D5:.45 1.5:C5:.45 2:Eb5:.9"]           # me dejó una chiva, una burra negra…
BRIDGE = ["0:Eb4:.45 .5:G4:.45 1:C5:.8 3:D5:.4 3.5:D5:.4", "0:D4:.45 .5:G4:.45 1:B4:.8 3:B4:.8", "0:D4:.45 .5:G4:.45 1:B4:.8 3:Eb5:.4 3.5:Eb5:.4", "0:Eb4:.45 .5:G4:.45 1:C5:.8"]
REPLY = ["2:Eb4:.4 2.5:Eb4:.4 3:G4:.4 3.5:Eb4:.4", "2:D4:.4 2.5:D4:.4 3:F4:.4 3.5:D4:.4", "2:D4:.4 2.5:D4:.4 3:F4:.4 3.5:D4:.4", "2:Eb4:.4 2.5:G4:.4 3:C5:.8"]
MONTUNO = {"C": "0:C4 1:Eb4 2:G3 2.5:C4 3.5:Eb4", "G": "0:B3 1:D4 2:G3 2.5:B3 3.5:F4"}
CYCLE = ["C", "G", "G", "C"]     # el acorde de cada compás de una frase
VOICING = {"C": ("C4", "Eb4", "G4"), "G": ("B3", "D4", "F4")}


class Score:
    def __init__(self):
        self.ev = {k: [] for k in BAND}; self.front = []

    def note(self, who, beat, n, dur, vel, scoop=0, loose=0.006):
        t = max(0, (beat * BEAT + rng.normal(0, loose)) / BEAT)
        self.ev[who].append((t, dur, n if isinstance(n, int) else midi(n.strip()), int(np.clip(vel + rng.normal(0, 3), 1, 127)), scoop))

    def line(self, who, bar, text, vel, up=0, scoop=False):
        for tok in text.split():
            at, n, *d = tok.split(":")
            at = float(at); hard = at % 1 == 0 or at % 4 == 3.5
            self.note(who, bar * 4 + at, midi(n) + 12 * up, float(d[0]) if d else 0.45, vel + (5 if hard else 0), scoop and float(d[0] if d else 0) >= 0.8)

    # ---- la base ------------------------------------------------------------------------------------------------
    def groove(self, bar, chord=None, k=1.0, bell=False, montuno=0, pads=0, fill=False, kick=True):
        b = bar * 4
        for at, v in ((0, 84), (.5, 46), (1, 92), (1.5, 74), (2, 84), (2.5, 46), (3, 92), (3.5, 74)):
            self.note("latin", b + at, 70, .2, v * k); self.note("drum", b + at, 69, .2, v * .8 * k)
        for at, n, d, v in ((0, 74, .5, 80), (1, 73, .2, 84), (1.5, 73, .2, 74), (2, 74, .5, 80), (3, 73, .2, 84), (3.5, 73, .2, 74)):   # el güiro
            self.note("drum", b + at, n, d, v * .8 * k)
        for at, n, v in ((0, 62, 86), (.5, 62, 52), (1, 63, 96), (1.5, 62, 58), (2, 64, 108), (2.5, 62, 52), (3, 64, 102), (3.5, 63, 82)):
            self.note("drum", b + at, n, .3, v * k); self.note("latin", b + at, n, .3, v * .7 * k)
        if kick:
            for at, n, v in ((0, 41, 78), (2, 36, 116), (2, 41, 112), (3, 41, 96)):
                self.note("drum", b + at, n, .5, v * k)
        if bell:
            for at, v in ((0, 104), (1, 76), (1.5, 88), (2, 104), (3, 84), (3.5, 88)): self.note("latin", b + at, 56, .2, v * .8 * k)
        else:
            for at, v in ((0, 80), (2, 80)): self.note("latin", b + at, 56, .2, v * k)
        for at in ((0, 1.5, 3) if bar % 2 == 0 else (1, 2)): self.note("latin", b + at, 75, .2, 84 * k)
        if fill:                         # el repique de timbal que avisa lo que viene
            for i, at in enumerate((2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75)):
                self.note("latin", b + at, 65 if i < 5 else 66, .2, 78 + 6 * i); self.note("drum", b + at, 65 if i % 3 else 66, .2, 74 + 6 * i)
        if not chord: return
        root = {"C": ("C2", "G2", "G1"), "G": ("D2", "G2", "G1")}[chord]
        for at, n, d, v in ((0, root[0], 1.5, 112), (2, root[1], .8, 100), (3, root[2], .8, 106)):
            self.note("tuba", b + at, n, d, v * min(1, k)); self.note("bass", b + at, n, d, v * min(1, k))
        if montuno:
            for tok in MONTUNO[chord].split():
                at, n = tok.split(":")
                for o in (0, 12): self.note("piano", b + float(at), midi(n) + o, .5, montuno)
        if pads:                         # los contratiempos de los bajos de la banda
            for at in (1, 1.5, 3) if bar % 2 else (1, 3, 3.5):
                for who, n in zip(("tbn", "tbn2", "tenor"), VOICING[chord]): self.note(who, b + at, n, .3, pads)

    # ---- las partes ---------------------------------------------------------------------------------------------
    def fanfare(self, bar, big=False):
        """Las trompetas a todo dar, ocho compases; `big`: la segunda vez, con todo lo demás encima."""
        self.front.append((bar, bar + 8))
        for i in range(7):
            top, low = FANFARE[i], UNDER[i]
            self.line("tpt1", bar + i, top, 116, scoop=True); self.line("tpt2", bar + i, low, 100, scoop=True); self.line("tbn", bar + i, top, 108, -1, True)
            if big:
                self.line("clar", bar + i, top, 92, 1); self.line("picc", bar + i, top, 92, 1); self.line("glock", bar + i, top, 86, 1)
        for i in range(8):
            self.groove(bar + i, CYCLE[i % 4], 1.05 if big else 1, bell=True, montuno=74, fill=i == 3 or i == 7)
            self.crash(bar + i, 104 if i % 4 == 0 else 0)
            if i % 4 in (1, 3) and i < 7:            # los saxos contestan en el hueco
                self.line("alto", bar + i, "1:Eb5:.3 1.5:C5:.3 2:G4:.3" if i % 4 == 3 else "1:D5:.3 1.5:B4:.3 2:G4:.3", 96)
                self.line("clar", bar + i, "1:Eb5:.3 1.5:C5:.3 2:G4:.3" if i % 4 == 3 else "1:D5:.3 1.5:B4:.3 2:G4:.3", 92, 1)

    def crash(self, bar, v, at=0):
        if v: self.note("drum", bar * 4 + at, 49, 3, v); self.note("latin", bar * 4 + at, 57, 3, v * .8)

    def stabs(self, bar, last=False):
        """El «pa, pa-pam» con que cierra la fanfarria; `last`: el último golpe se queda sonando."""
        self.front.append((bar, bar + (4 if last else .55)))
        for at, d in ((0, .45), (1, .35), (1.5, 7 if last else .6)):
            for who, n in STABS.items(): self.note(who, bar * 4 + at, n, d, 120, d > .5)
            if last:
                for who, n in (("tpt1", "C6"), ("picc", "C6"), ("clar", "G5"), ("glock", "C6")): self.note(who, bar * 4 + at, n, d, 112)
            for n in ("C2", "C3"): self.note("tuba", bar * 4 + at, n, min(d, 3), 116); self.note("bass", bar * 4 + at, n, d, 112)
            for n in (36, 41): self.note("drum", bar * 4 + at, n, 1, 122)
            self.note("latin", bar * 4 + at, 66, .5, 112)
        self.crash(bar, 116, 1.5)

    def sing(self, bar, text, leads, under=None, vel=108):
        for i, t in enumerate(text):
            for who, up in leads: self.line(who, bar + i, t, vel, up, who.startswith("tpt"))
            if under: self.line(under, bar + i, t, vel - 14, -1)


def verse(s, bar, lead, second=False, out=False):
    """Una frase de la copla: cinco compases contando la anacrusa, que cae en `bar`. `out`: el último compás anuncia la fanfarria."""
    s.sing(bar + 1, VERSE2 if second else VERSE, lead)
    for i in range(4):
        last = out and i == 3
        s.groove(bar + 1 + i, CYCLE[i], 1 if last else .88, bell=last, montuno=70, pads=84, fill=last)


def chorus(s, bar, lead, reply, big=False):
    s.sing(bar, CHORUS, lead)
    for i in range(4):
        s.groove(bar + i, CYCLE[i], 1, bell=True, montuno=78, pads=0 if reply else 84, fill=i == 3)
        if reply:
            for who in reply: s.line(who, bar + i, REPLY[i], 92)
    if big: s.crash(bar, 104)


PICKUP = 1.5                       # las tres corcheas de trompeta con que arranca todo, en negras
def start(bar): return (bar * 4 - (4 - PICKUP)) * BEAT


def entrance(s):
    """El arranque: las trompetas solas a todo dar, con un redoble por debajo, y la banda entera cae en el compás 1."""
    for i in range(12): s.note("drum", 4 - PICKUP + i / 8, 38, .1, 62 + 5 * i)
    for n in (36, 41): s.note("drum", 4, n, 1, 122)


# ---- el sonido ------------------------------------------------------------------------------------------------------
def render(who, events, seconds, folder):
    sf, prog, pan, level, wet = BAND[who]
    f, tr = mido.MidiFile(type=0, ticks_per_beat=TPB), mido.MidiTrack()
    f.tracks.append(tr); drum = prog < 0; ch = 9 if drum else 0
    tr.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(BPM)))
    if not drum: tr.append(mido.Message("program_change", channel=ch, program=prog))
    tr.append(mido.Message("control_change", channel=ch, control=7, value=110))
    ev = []
    for t, d, n, v, scoop in events:
        ev += [(t, 2, mido.Message("note_on", channel=ch, note=n, velocity=v)), (t + d * .96, 1, mido.Message("note_off", channel=ch, note=n))]
        if scoop:                        # el ataque de la trompeta: entra un pelo por debajo y sube
            ev += [(t - .001, 0, mido.Message("pitchwheel", channel=ch, pitch=-3600))] + [(t + .04 * k, 0, mido.Message("pitchwheel", channel=ch, pitch=int(-3600 * (1 - k / 4) ** 2))) for k in range(1, 5)]
    last = 0
    for t, _, m in sorted(ev, key=lambda e: (round(max(0, e[0]) * TPB), e[1])):
        at = round(max(0, t) * TPB); tr.append(m.copy(time=at - last)); last = at
    f.save(f"{folder}/{who}.mid")
    subprocess.run(["fluidsynth", "-ni", "-q", "-g", "0.5", "-o", "synth.chorus.active=0", "-o", "synth.reverb.active=0", "-F", f"{folder}/{who}.raw", "-T", "raw", "-O", "float",
                    "-r", str(SR), sf, f"{folder}/{who}.mid"], check=True)
    x = np.fromfile(f"{folder}/{who}.raw", "<f4").reshape(-1, 2).astype(float); N = int(seconds * SR)
    x = np.pad(x, ((0, max(0, N - len(x))), (0, 0)))[:N]
    return x


def eq(x, kind, hz): return sosfilt(butter(2, hz, kind, fs=SR, output="sos"), x, axis=0)


def room(seconds=1.5):
    n = int(SR * seconds); r = np.random.default_rng(7); t = np.arange(n) / SR
    ir = r.normal(size=(n, 2)) * np.exp(-6.9 * t / seconds)[:, None]
    ir = eq(eq(ir, "low", 5200), "high", 260); ir = np.vstack([np.zeros((int(.018 * SR), 2)), ir])
    return ir / np.sqrt((ir ** 2).sum(0))


# DE QUIÉN ES CADA GOLPE en la tarima: las dos pistas de percusión traen de todo, y allá cada cosa la toca alguien
HITS = {"bateria": (35, 36, 37, 38, 40, 41, 43, 45, 49, 57), "congas": (62, 63, 64), "redoblante": (56, 65, 66, 75), "guiro": (69, 70, 73, 74)}


def mix(s, bars, tail, out, rms, fade, sheet=None):
    """La canción en `out` (sin él, sólo su ficha), y en `sheet` la ficha de la mesa (`orquesta.desk`)."""
    cut = int(((4 - PICKUP) * BEAT - .012) * SR); seconds = bars * 4 * BEAT + tail
    with tempfile.TemporaryDirectory() as d:
        names = [k for k in BAND if s.ev[k]]
        with ThreadPoolExecutor(4) as pool: parts = dict(zip(names, pool.map(lambda k: render(k, s.ev[k], seconds, d), names)))
        N = int(seconds * SR); dry, send, solos, seat = np.zeros((N, 2)), np.zeros((N, 2)), {}, orchestra().seats(s.ev) if sheet else {}
        mine = lambda who, x: solos.__setitem__(who, solos.get(who, 0) + x[cut:])
        # LAS TROMPETAS MANDAN donde tocan la fanfarria (`front`): ellas suben y lo demás les hace campo
        lead = np.zeros(N)
        for a, b in s.front: lead[max(0, int((a * 4 - PICKUP) * BEAT * SR) - 900):int(b * 4 * BEAT * SR)] = 1
        lead = np.convolve(lead, np.ones(1800) / 1800, "same")
        for who, x in parts.items():
            sf, prog, pan, level, wet = BAND[who]
            push = 1 + LEAD_K.get(who, REST_K) * lead
            if prog >= 0:
                x = x.mean(1); loud = np.sqrt((x[np.abs(x) > 1e-4] ** 2).mean()); x = x / loud * .1 * level
                if who in ("tpt1", "tpt2", "tbn", "tbn2"):
                    x = x + .6 * eq(x, "high", 2400)      # el filo del metal
                a = (pan + 1) * np.pi / 4; y = np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.3
                if sheet: mine(seat[who], x * 1.3 * push)
            else:
                k = .088 * level / np.sqrt((x ** 2).mean()); tap = lambda x: x * k + 1.1 * eq(x * k, "high", 3600)
                y = tap(x)
                for spot, hits in HITS.items() if sheet else ():
                    ev = [e for e in s.ev[who] if e[2] in hits]
                    if ev: mine(spot, tap(render(who, ev, seconds, d)).mean(1) * 2 ** .5 * push)
            y *= push[:, None]
            dry += y; send += y * wet
        y = dry + fftconvolve(send, room(), axes=0)[:N] * .9
        y = y[cut:]; N = len(y); seconds = N / SR
        if sheet: orchestra().desk(sheet, y.mean(1), solos)
        if not out: return
        y = eq(y, "high", 34); y = y + .45 * eq(y, "low", 160) - .3 * (eq(y, "low", 2000) - eq(y, "low", 800)) + 1.1 * eq(y, "high", 4200)      # cuerpo abajo, aire arriba y menos nariz
        env = np.sqrt(np.convolve((y ** 2).mean(1), np.ones(3600) / 3600, "same")) + 1e-6
        y *= np.minimum(1, (.16 / env) ** .55)[:, None]
        y *= np.minimum(1, np.arange(N, 0, -1) / (SR * fade))[:, None]
        y *= rms / np.sqrt((y[:int(N * .85)] ** 2).mean())
        y = np.where(np.abs(y) > .6, np.sign(y) * (.6 + .32 * np.tanh((np.abs(y) - .6) / .32)), y)
        y *= .86                         # el códec se pasa un pelo de los picos
        y.astype("<f4").tofile(f"{d}/m.raw")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", f"{d}/m.raw", "-c:a", "libvorbis", "-q:a", "5", out], check=True)
    print(out, f"{seconds:.2f} s", os.path.getsize(out) // 1024, "KB")


def short(out):
    """La función y el reel. Trompetas 0 (compás 1: 0,56); copla 12,56; trompetas con todo 20,06; golpe final 32,06."""
    s = Score(); entrance(s)
    s.fanfare(1); s.stabs(9)
    s.groove(9, None, .85); verse(s, 9, (("alto", 0), ("tpt2", 0), ("clar", 1)), out=True)
    s.fanfare(14, big=True); s.stabs(22, last=True)
    mix(s, 23, 3, out, .2, 2.4)


def orchestra():
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "orquesta"))
    import orquesta
    return orquesta


def papers(s, bars, out):
    """Los papeles de la banda (`tools/orquesta/orquesta.py → papers`), para los músicos de la tarima: la grabación arranca en la anacrusa."""
    first = 4 - PICKUP - .012 / BEAT
    orchestra().papers(out, BPM, bars * 4 - first, {who: [(t - first, d, n) for t, d, n, *_ in ev] for who, ev in s.ev.items()})


def long(out):
    """Los parlantes: la canción dando vueltas. Termina en su golpe y vuelve a arrancar en las trompetas."""
    s = Score(); entrance(s); b = 1
    sax, tpt, all_ = (("alto", 0), ("tenor", 0), ("clar", 1)), (("tpt1", 0),), (("tpt1", 0), ("alto", 0), ("clar", 1), ("picc", 1))
    def close():
        nonlocal b
        b += 8; s.stabs(b); s.groove(b, None, .88)
    s.fanfare(b); close()
    verse(s, b, sax); b += 4; verse(s, b, sax, True); b += 5
    chorus(s, b, sax, ("tpt2",)); b += 4; chorus(s, b, tpt, ("tbn", "tenor")); b += 4
    s.fanfare(b); close(); b += 1
    for turn in range(2):                # el baile: piano, percusión y los metales contestándose
        for i in range(4):
            s.groove(b + i, CYCLE[i], 1, bell=True, montuno=92, fill=i == 3)
            for who in (("tbn", "tbn2") if turn == 0 else ("tpt1", "tbn")): s.line(who, b + i, BRIDGE[i], 106, -1 if who.startswith("tbn") else 0, True)
            if turn: s.line("picc", b + i, REPLY[i], 88, 1); s.line("alto", b + i, REPLY[i], 92)
        b += 4
    chorus(s, b, all_, ("tbn",), True); b += 4; chorus(s, b, all_, ("tbn", "tenor"), True); b += 4
    s.fanfare(b, big=True); close()
    verse(s, b, all_, out=True); b += 5
    s.fanfare(b, big=True); b += 8; s.stabs(b, last=True)
    if "--fichas" not in sys.argv: papers(s, b + 1, out.replace(".ogg", ".json"))
    if "--papeles" not in sys.argv: mix(s, b + 1, 3, None if "--fichas" in sys.argv else out, .165, 2.4, out.replace(".ogg", ".mesa.bin"))


if __name__ == "__main__":
    folder, *which = [a for a in sys.argv[1:] if not a.startswith("--")]
    which = which or ["corta", "larga"]
    if "corta" in which: short(f"{folder}/El_ano_viejo_faro.ogg")
    if "larga" in which: long(f"{folder}/El_ano_viejo.ogg")
