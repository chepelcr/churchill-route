#!/usr/bin/env python3
"""«Hacia Belén va una burra», grabada: la canción entera para los parlantes de la villa y la versión corta del nacimiento.

    python3 tools/nacimiento/belen.py TimGM6mb.sf2 public/audio

Se graba como «El Tamborilero» (`tools/villa-reel/musica.py`): un MIDI tocado por FluidSynth con TimGM6mb (viene también en
`pip install pretty_midi`), más los cascabeles, que esa fuente no trae y se arman aquí. Hacen falta fluidsynth, ffmpeg, mido
y numpy. La partitura es la del registro (`audio.json → villa.songs.burra`): melodía, segunda voz, campanitas y tubos.

La corta va a 184, compás por compás como la función (`simulation.json → nativityShow`). La entera va al paso del desfile de la
villa, un compás cada dos golpes del tamborilero (`tamborilero.beatS`): entrada, tres vueltas de copla y estribillo que van
sumando instrumentos, y un final que se apaga solo.
"""
import json
import os
import subprocess
import sys
import tempfile

import mido
import numpy as np

SR, TPB = 48000, 480
A = json.load(open("src/assets/audio.json", encoding="utf-8"))["villa"]["songs"]
SONG = A["burra"]
PART = {p["voice"]: p.get("bars") for p in SONG["parts"]}
NOTE = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
# instrumento → (canal, programa GM, volumen, lugar en el estéreo)
BAND = {"clarinet": (0, 71, 100, 52), "flute": (1, 73, 100, 74), "violin": (2, 48, 82, 40), "trumpet": (3, 56, 78, 84), "horn": (4, 60, 88, 88),
        "bells": (5, 9, 92, 70), "handbell": (6, 10, 100, 36), "tubular": (7, 14, 112, 80), "bass": (8, 32, 108, 64), "guitar": (10, 24, 92, 46),
        "choir": (11, 52, 62, 64), "oboe": (12, 68, 92, 56), "strings": (13, 48, 64, 64)}
rng = np.random.default_rng(24)


def midi(name):
    return 12 * (int(name[-1]) + 1) + NOTE[name[0]] + (name[1] == "b") * -1


def notes(bar):
    """(tiempo, duración, nota) de un compás escrito como en el registro."""
    at = 0
    for tok in bar.split():
        n, d = tok.split(":")
        dur = 4 / float(d.rstrip("."))  * (1.5 if d.endswith(".") else 1)
        if n != "r":
            yield at, dur, midi(n)
        at += dur


class Score:
    def __init__(self):
        self.ev, self.shakes = [], []

    def note(self, who, beat, dur, n, vel):
        ch = 9 if who == "drum" else BAND[who][0]
        t = max(0, beat * TPB + rng.normal(0, 4))
        self.ev += [(t, 1, ch, n, int(np.clip(vel + rng.normal(0, 3), 1, 127))), (t + dur * TPB * 0.94, 0, ch, n, 0)]

    def line(self, who, bar, text, vel, octave=0):
        for at, dur, n in notes(text):
            self.note(who, bar * 3 + at, dur, n + 12 * octave, vel + (6 if at == 0 else 0))

    def rhythm(self, bar, chord, guitar=0, bass=0, drum=0, tamb=0, sleigh=0, pad=0, choir=0):
        root = midi(chord)
        triad = [root + 12, root + 16, root + 19] if root >= 58 else [root + 12, root + 16, root + 19, root + 24]
        if bass:
            self.note("bass", bar * 3, 1.6, root - 12, bass)
            self.note("bass", bar * 3 + 2, 0.8, root - 5 if root < 60 else root - 17, bass - 14)
        for k in (1, 2):
            if guitar:                      # rasgueo en el segundo y el tercer tiempo
                for i, n in enumerate(triad):
                    self.note("guitar", bar * 3 + k + i * 0.018, 0.8, n, guitar - 6 * (k == 2))
        for who, vel, up in (("strings", pad, 0), ("choir", choir, 0)):
            if vel:
                for n in triad[:3]:
                    self.note(who, bar * 3, 3, n + up, vel)
        if drum:
            for at, n, v in ((0, 41, 0), (1, 45, -22), (1.5, 45, -30), (2, 41, -16)):
                self.note("drum", bar * 3 + at, 0.3, n, drum + v)
        if tamb:
            for i in range(6):
                self.note("drum", bar * 3 + i / 2, 0.2, 54, tamb - (0 if i in (0, 3) else 20))
        if sleigh:
            self.shakes += [(bar * 3 + i / 2, sleigh * (1 if i % 2 == 0 else 0.55)) for i in range(6)]

    def play(self, sf2, bpm, seconds, out, rms):
        f = mido.MidiFile(type=0, ticks_per_beat=TPB)
        tr = mido.MidiTrack(); f.tracks.append(tr)
        for ch, prog, vol, pan in BAND.values():
            tr += [mido.Message("program_change", channel=ch, program=prog), mido.Message("control_change", channel=ch, control=7, value=vol),
                   mido.Message("control_change", channel=ch, control=10, value=pan), mido.Message("control_change", channel=ch, control=91, value=62)]
        tr += [mido.Message("control_change", channel=9, control=7, value=104), mido.Message("control_change", channel=9, control=91, value=50)]
        events = [(t, 2, on, ch, n, v) for t, on, ch, n, v in self.ev]
        events += [(b * TPB, 0, mido.bpm2tempo(k), 0, 0, 0) for b, k in [(0, bpm)]]
        last = 0
        for t, kind, a, ch, n, v in sorted(events, key=lambda e: (round(e[0]), e[1], e[2])):
            t = round(t); dt, last = t - last, t
            tr.append(mido.MetaMessage("set_tempo", tempo=a, time=dt) if kind == 0 else mido.Message("note_on" if a else "note_off", channel=ch, note=n, velocity=v, time=dt))
        with tempfile.TemporaryDirectory() as d:
            f.save(f"{d}/a.mid")
            subprocess.run(["fluidsynth", "-ni", "-q", "-g", "0.7", "-o", "synth.chorus.active=0", "-o", "synth.reverb.room-size=0.62", "-o", "synth.reverb.level=0.5",
                            "-F", f"{d}/a.raw", "-T", "raw", "-O", "float", "-r", str(SR), sf2, f"{d}/a.mid"], check=True)
            x = np.fromfile(f"{d}/a.raw", "<f4").reshape(-1, 2).astype(float)
            N = int(seconds * SR); x = np.pad(x, ((0, max(0, N - len(x))), (0, 0)))[:N]
            x *= 0.13 / np.sqrt((x[:int(N * 0.9)] ** 2).mean())
            for i, (beat, k) in enumerate(self.shakes):
                s, p = shake(i % 5) * k * 0.05, int(beat * 60 / bpm * SR)
                if p < N:
                    m = min(len(s), N - p); x[p:p + m] += s[:m]
            # un compresor suave: los golpes no tapan la melodía
            env = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(2400) / 2400, "same")) + 1e-6
            x *= np.minimum(1, (0.16 / env) ** 0.4)[:, None]
            x *= np.minimum(1, np.arange(N, 0, -1) / (SR * 1.2))[:, None]
            # al nivel de las otras canciones de la villa (`rms`); sólo se doblan los picos
            x *= rms / x[:int(N * 0.85)].std(); x = np.where(np.abs(x) > 0.6, np.sign(x) * (0.6 + 0.35 * np.tanh((np.abs(x) - 0.6) / 0.35)), x)
            x.astype("<f4").tofile(f"{d}/m.raw")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", f"{d}/m.raw", "-c:a", "libvorbis", "-q:a", "4", out], check=True)
        print(out, f"{seconds:.1f} s", os.path.getsize(out) // 1024, "KB")


_shakes = {}


def shake(k):
    """Una sacudida del mango: veintidós cascabelitos, cada uno a su nota y a su instante."""
    if k not in _shakes:
        r, n = np.random.default_rng(100 + k), int(SR * 0.45)
        out, t = np.zeros((n, 2)), np.arange(n) / SR
        for _ in range(22):
            at, hz, side = 0.07 * r.random() ** 1.6, 3100 + 2900 * r.random(), r.random()
            u = np.maximum(0, t - at)
            for ratio, level, dur in ((1, 1, 0.32), (1.53, 0.7, 0.2), (2.31, 0.4, 0.11)):
                v = np.sin(2 * np.pi * hz * ratio * u) * np.exp(-6.9 * u / dur) * level * (t >= at)
                out[:, 0] += v * (1 - 0.7 * side); out[:, 1] += v * (0.3 + 0.7 * side)
        _shakes[k] = out / np.abs(out).max() * 4
    return _shakes[k]


M, C = SONG["bars"], SONG["chords"]


def show(sf2, out):
    """La función: 32 compases a 184. El estribillo —el Niño— entra en el 14 y se repite en el Faro, en el 22."""
    s = Score()
    for b in range(32):
        birth, faro = b >= 14, b >= 22
        if b < 30:
            s.rhythm(b, C[b], guitar=66 if 2 <= b else 0, bass=86 if 2 <= b else 0, drum=(98 if birth else 78) if b >= 6 else 0, tamb=(92 if faro else 74) if birth else 0,
                     pad=72 if birth else 48, choir=84 if birth else 0, sleigh=1.0 if birth else 0.8)
        s.line("bells", b, PART["bells"][b], 78, 1); s.line("tubular", b, PART["tubular"][b], 112 if b in (0, 13, 14, 22, 30, 31) else 92)
        s.line("handbell", b, PART["handbell"][b], 70, 1)
        if b < 14: s.line("clarinet", b, M[b], 104)
        s.line("flute", b, M[b], 102, 1)
        if b >= 6: s.line("violin", b, M[b], 96 if birth else 78, 1 if birth else 0)
        if birth: s.line("horn", b, PART["horn"][b], 92)
        if b >= 13: s.line("oboe", b, M[b], 86)
        if faro: s.line("trumpet", b, M[b], 96)
    for n in (39, 51, 58, 63, 67, 70, 75): s.note("strings", 31 * 3, 4, n + 12 * (n < 45), 84); s.note("choir", 31 * 3, 4, n + 12 * (n < 50), 70)
    # la campana mayor dobla, cada vez más lejos (los mismos segundos de `nativityShow.strikes`)
    for i in range(5): s.note("tubular", (30.33 + 1.3 * i) * SONG["bpm"] / 60, 6, 51, 118 * 0.78 ** i); s.note("tubular", (30.33 + 1.3 * i) * SONG["bpm"] / 60, 6, 63, 92 * 0.78 ** i)
    s.play(sf2, SONG["bpm"], 40, out, 0.2)


def whole(sf2, out):
    s, bar = Score(), 0
    beat_s = A["tamborilero"]["beatS"]; bpm = 60 * 3 / (2 * beat_s)
    # la entrada: los tubos anuncian y la guitarra pone el paso
    for i, (tub, bel) in enumerate((("Eb4:2.", PART["bells"][15]), ("Bb3:2.", PART["bells"][14]), ("Eb4:2.", PART["bells"][15]), ("Bb3:2.", PART["bells"][14]))):
        s.rhythm(bar, ("Eb4", "Bb3")[i % 2], guitar=66, bass=80 if i > 1 else 0, sleigh=0.9, pad=44)
        s.line("tubular", bar, tub, 108); s.line("bells", bar, bel, 74, 1)
        if i == 3: s.line("clarinet", bar, "r:2 Bb3:4", 96)
        bar += 1
    for turn in range(3):
        for b in range(2, 29):
            chorus, second = b >= 14, b >= 22
            text = M[b] if b < 28 else "Eb4:2 r:4"
            s.rhythm(bar, C[b], guitar=70, bass=88, drum=(94 if chorus else 78) if turn or chorus else 0, tamb=(86 if second or turn == 2 else 70) if chorus else 0,
                     pad=0 if turn == 0 and not chorus else 60, choir=(80 if turn == 2 else 60) if chorus and turn else 0, sleigh=1.0 if chorus else 0.75)
            lead = ["clarinet", "oboe", "flute"][turn]
            s.line(lead, bar, text, 104, 1 if lead == "flute" else 0)
            if chorus:
                s.line("flute" if lead != "flute" else "oboe", bar, text, 98, 1 if lead != "flute" else 0)
                if turn or second: s.line("violin", bar, text, 92, 1)
                s.line("horn", bar, PART["horn"][b], 78 + 6 * turn)
                s.line("bells", bar, PART["bells"][b], 76, 1)
                if turn: s.line("tubular", bar, PART["tubular"][b], 94)
                if turn == 2: s.line("handbell", bar, PART["handbell"][b], 72, 1)
                if turn == 2 and second: s.line("trumpet", bar, text, 94)
            else:
                if turn: s.line("bells" if turn == 1 else "handbell", bar, PART["bells"][b], 62, 1)
                if turn == 2: s.line("violin", bar, text, 84)
            bar += 1
        if turn == 2: break
        # el puente: las campanitas repiten la última frase y entra la copla que sigue
        for i, b in enumerate((24, 25, 26, 27)):
            s.rhythm(bar, C[b], guitar=68, bass=82, drum=72, sleigh=0.9, pad=44)
            s.line("bells", bar, M[b], 88, 2); s.line("handbell", bar, M[b], 78, 1); s.line("tubular", bar, PART["tubular"][b], 90)
            if i == 3: s.line(["oboe", "flute"][turn], bar, "r:2 Bb3:4", 92, turn)
            bar += 1
    # el final: la frase una vez más, más despacio, y el acorde de campanas
    end = bar
    for b in (24, 25, 26, 27):
        s.rhythm(bar, C[b], guitar=64, bass=84, drum=84, sleigh=0.8, pad=62, choir=74)
        s.line("flute", bar, M[b], 100, 1); s.line("violin", bar, M[b], 88, 1); s.line("trumpet", bar, M[b], 80); s.line("tubular", bar, PART["tubular"][b], 98)
        bar += 1
    for n in (51, 58, 63, 67, 70, 75): s.note("strings", bar * 3, 5, n, 80); s.note("choir", bar * 3, 5, n, 66)
    s.note("bass", bar * 3, 5, 39, 92); s.note("drum", bar * 3, 1, 41, 96); s.shakes += [(bar * 3 + i / 4, 1 - i / 14) for i in range(12)]
    for i, n in enumerate((63, 70, 75, 79, 82, 87)): s.note("tubular", bar * 3 + i * 0.5, 4, n if n < 80 else n - 12, 100 - 6 * i); s.note("bells", bar * 3 + i * 0.5, 3, n + 12, 80 - 5 * i)
    # y la campana mayor se queda doblando, cada vez más lejos
    for i in range(1, 9):
        for n, v in ((51, 116), (63, 90)): s.note("tubular", (bar + i * 1.25) * 3, 7, n, v * 0.78 ** i)
    s.play(sf2, bpm, (bar * 3 + 39) * 60 / bpm, out, 0.165)
    print("compases", bar + 1, "del final:", end)


if __name__ == "__main__":
    sf2, folder = sys.argv[1:3]
    show(sf2, f"{folder}/Hacia_Belen_nacimiento.ogg")
    whole(sf2, f"{folder}/Hacia_Belen_va_una_burra.ogg")
