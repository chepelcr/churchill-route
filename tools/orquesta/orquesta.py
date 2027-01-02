"""LA ORQUESTA — las canciones del juego, tocadas con instrumentos de verdad.

    python3 tools/orquesta/orquesta.py <carpeta> [id,id…] [--wav] [--papeles] [--fichas]

La PARTITURA es la misma que toca el sintetizador: `src/assets/audio.json` (`voices.dj.party.songs` y `radio.songs`): tono, acordes, líneas
escritas, patrones y arreglo. Aquí se ORQUESTA: qué sección toca cada línea, a cuántas voces, quién contesta, quién dobla y cómo crece. Cada
instrumento se graba aparte con FluidSynth (muestras de instrumentos reales: FluidR3, MuseScore General y TimGM6mb, libres), se sienta en su lugar
del escenario y suena en la misma sala. Es el método de «El Año Viejo» (`tools/fin-de-ano/musica.py`).

Las de la cimarrona («El Torito» y «La Avispa») están escritas nota por nota, en `cimarrona.py`.

El compás 1 cae en la muestra 0 y cada compás dura exactamente 240/bpm s: el juego las mezcla por compases (`src/audio/recorded.js`). Nada es al
azar: los descuidos de tiempo y de fuerza salen de una semilla por canción. Hace falta fluidsynth, ffmpeg, numpy, scipy y mido.

LOS PAPELES (`<id>.json`, al lado de la grabación) son esas mismas notas, instrumento por instrumento: con ellos tocan los músicos de la tarima
(`src/domain/band.js`), así que la mano cae en el golpe que se oye. Se escriben con cada grabación; `--papeles` los saca sin volver a grabar.

LA FICHA DE LA MESA (`<id>.mesa.bin`, sólo las que toca la orquesta en la tarima): qué parte de la grabación es de cada músico, para oír a cada quien desde su
puesto (`desk`, más abajo). `--fichas` las saca sin tocar las grabaciones.
"""
import json
import os
import subprocess
import sys
import tempfile
import zlib
from concurrent.futures import ThreadPoolExecutor

import mido
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

GAME = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))      # es un generador de sonido del juego, no del mundo
SR, TPB, TAIL = 48000, 480, 2.4
TIM = "/usr/share/sounds/sf2/TimGM6mb.sf2"
FLU = "/usr/share/sounds/sf2/FluidR3_GM.sf2"
MUS = "/usr/share/sounds/sf3/MuseScore_General.sf3"

# instrumento → (fuente, programa GM, lugar −1…1, nivel, cuánta sala, brillo). Un programa negativo es percusión: −1 la batería común, −(n + 1) el juego n
BAND = {
    "tpt1": (TIM, 56, -0.28, 0.92, 0.26, .5), "tpt2": (TIM, 56, -0.5, 0.62, 0.3, .4), "tbn": (TIM, 57, 0.42, 0.72, 0.26, .4), "tbn2": (TIM, 57, 0.62, 0.5, 0.28, .3),
    "alto": (TIM, 65, 0.25, 0.62, 0.24, .2), "tenor": (TIM, 66, 0.48, 0.54, 0.24, .2), "clar": (TIM, 71, 0.15, 0.5, 0.3, 0), "flute": (FLU, 73, -0.2, 0.42, 0.34, .2),
    "picc": (TIM, 72, 0.3, 0.26, 0.34, 0), "tuba": (TIM, 58, 0.0, 0.95, 0.1, 0), "horn": (MUS, 60, 0.3, 0.42, 0.4, 0),
    "marimba": (MUS, 12, -0.18, 0.8, 0.26, .5), "marimba2": (MUS, 12, 0.2, 0.7, 0.28, .4), "steel": (FLU, 114, 0.2, 0.42, 0.3, 0),
    "accordion": (FLU, 21, 0.06, 0.74, 0.2, .15), "piano": (MUS, 0, 0.3, 0.55, 0.16, .2), "guitar": (MUS, 24, -0.38, 0.55, 0.16, .3), "lead_gtr": (MUS, 24, -0.1, 0.7, 0.28, .3),
    "uke": (FLU, 24, -0.35, 0.5, 0.14, .5), "banjo": (FLU, 105, 0.36, 0.42, 0.14, .2), "strings": (MUS, 48, -0.1, 0.5, 0.42, .1), "violins": (MUS, 48, -0.35, 0.44, 0.42, .2),
    "bass": (MUS, 32, 0.0, 0.9, 0.04, 0), "ebass": (MUS, 33, 0.0, 0.95, 0.04, 0), "timp": (MUS, 47, 0.1, 0.5, 0.3, 0),
    # la percusión, cada quien en su puesto
    "kit": (FLU, -1, 0.0, 0.9, 0.12, .3), "congas": (TIM, -1, -0.3, 0.55, 0.14, .3), "guiro": (TIM, -1, 0.34, 0.27, 0.12, .5), "bell": (TIM, -1, 0.18, 0.3, 0.14, 0),
    "shakers": (FLU, -1, 0.3, 0.3, 0.12, .5), "claps": (FLU, -1, 0.05, 0.36, 0.3, .2), "timbal": (TIM, -1, -0.12, 0.6, 0.2, .3), "cymbal": (FLU, -1, 0.0, 0.42, 0.3, .2), "bongo": (FLU, -1, -0.25, 0.5, 0.16, .3),
    # la de la cimarrona, que va marchando: el redoblante, el bombo y los platillos de mano
    "redob": (MUS, -57, -0.1, 0.74, 0.16, .2), "bombo": (MUS, -60, 0.08, 0.66, 0.12, 0), "platos": (MUS, -59, 0.24, 0.4, 0.3, .1),
}
# QUIÉN SUENA DÓNDE EN LA TARIMA: cada músico (`feriaAssets.json → dj.view3d.band.players`, por su `id`) con los instrumentos de la grabación que suenan
# en su puesto cuando no los está tocando otro (`seats`): las cuerdas, que no las toca nadie, salen de al lado del acordeón.
SPOTS = {
    "marimba": ("marimba", "steel"), "marimba2": ("marimba2",), "trompeta": ("tpt1",), "trompeta2": ("tpt2", "horn"), "trombon": ("tbn", "tbn2"),
    "clarinete": ("clar", "flute", "picc"), "alto": ("alto",), "tenor": ("tenor",), "acordeon": ("accordion", "piano", "strings", "violins"), "guitarra": ("guitar", "lead_gtr", "uke", "banjo"),
    "susafon": ("tuba", "bass", "ebass", "timp"), "bateria": ("kit", "bombo", "platos", "cymbal"), "redoblante": ("redob", "timbal", "bell", "claps"), "congas": ("congas", "bongo"), "guiro": ("guiro", "shakers"),
}
SPOT_OF = {who: spot for spot, names in SPOTS.items() for who in names}


def seats(ev):
    """Del puesto de quién sale cada instrumento de esta canción: de quien se ve tocándolo (`domain/band.js → partOf`: su primera lectura con notas)."""
    band = json.load(open(os.path.join(GAME, "src", "render", "c2d", "feriaAssets.json"), encoding="utf-8"))["dj"]["view3d"]["band"]["players"]
    out = {}
    for p in band:
        reads = [{k: v for piece in p["pieces"].values() for k, v in piece.items()}] if "pieces" in p else p["reads"]
        for r in reads:
            mine = [k for k in r if ev.get(k)]
            if mine:
                for k in mine: out.setdefault(k, p["id"])
                break
    return {**SPOT_OF, **out}


# hasta dónde sube cada quien sin chillar (nota MIDI): lo que se pase va una octava abajo
TOP = {"tpt1": 84, "tpt2": 81, "tbn": 70, "tbn2": 67, "alto": 82, "tenor": 75, "clar": 89, "accordion": 90, "flute": 96, "picc": 100, "marimba": 93, "marimba2": 90, "violins": 93, "lead_gtr": 84, "steel": 86}
WIND = {"tpt1", "tpt2", "tbn", "tbn2", "alto", "tenor", "clar", "flute", "picc", "horn"}


class Sheet:
    """Los papeles de la banda: lo que toca cada instrumento, en negras desde el compás 1 (compases de cuatro)."""
    def __init__(self, name, bpm, bars=0):
        self.bpm, self.beat, self.bars = bpm, 60 / bpm, bars
        self.rng = np.random.default_rng(zlib.crc32(name.encode()))
        self.ev = {k: [] for k in BAND}

    def note(self, who, bar, at, n, dur, vel, scoop=0, loose=0.005, fall=0, swell=None):
        """`scoop`: entra por debajo y sube; `fall`: se cae al final; `swell`: (desde, hasta) de 0 a 127, cómo crece o se apaga una nota larga."""
        t = bar * 4 + at + self.rng.normal(0, loose) / self.beat
        v = int(np.clip(vel + self.rng.normal(0, 3.5), 8, 127))
        self.ev[who].append((max(0, t), dur, int(n), v, scoop, fall, swell))


class Song(Sheet):
    def __init__(self, doc, bpm):
        super().__init__(doc["id"], doc.get("bpm", bpm), sum(s["bars"] for s in doc["arrangement"]))
        self.d = doc
        self.steps = doc.get("steps", 16)
        self.q = 4 / self.steps                      # negras por paso
        self.scale, self.root, self.prog = doc["scale"], doc["root"], doc["progression"]
        self.tracks = {t["id"]: t for t in doc["tracks"]}
        self.index = {t["id"]: i for i, t in enumerate(doc["tracks"])}

    # ---- leer la partitura -------------------------------------------------------------------------------------------
    def pitch(self, deg, octave=0):
        n = len(self.scale)
        return self.root + 12 * octave + self.scale[deg % n] + 12 * (deg // n)

    def chord(self, bar): return [self.prog[bar % len(self.prog)] + k for k in (0, 2, 4)]

    def hits(self, tid, bar):
        """[(negra dentro del compás, letra, pasos que dura)] de la pista en ese compás."""
        t = self.tracks[tid]
        every = self.d.get("fillEvery", 8)
        pats = t["patterns"]
        p = t["fill"] if "fill" in t and bar % every == every - 1 else pats[(bar // 4) % len(pats)]
        out, sw = [], self.d.get("swing", 0)
        for i, ch in enumerate(p):
            if ch in ".-": continue
            n = 1
            while i + n < len(p) and p[i + n] == "-": n += 1
            out.append(((i + (sw if i % 2 and self.steps == 16 else 0)) * self.q, ch, n * self.q))
        return out

    def line(self, tid, bar):
        """La línea escrita de ese compás: [(negra, grado, dura)]."""
        t = self.tracks[tid]
        row = t["notes"][bar % len(t["notes"])]
        return [(at, row[i % len(row)], d) for i, (at, _, d) in enumerate(self.hits(tid, bar))]

    # ---- escribir ------------------------------------------------------------------------------------------------------
    def under(self, deg, bar, k=1):
        """La voz que va `k` puestos por debajo: del acorde si la nota es del acorde, y si es de paso, a la tercera."""
        n, ch = len(self.scale), {c % len(self.scale) for c in self.chord(bar)}
        d = deg
        if deg % n in ch:
            for _ in range(k):
                d -= 1
                while d % n not in ch: d -= 1
            return d
        return deg - 2 * k

    def sing(self, who, tid, bar, vel, octave=None, voice=0, up=0, gate=None, orn=True, roll=False, cut=1):
        """Un instrumento canta la línea `tid`: con su fraseo (crece hacia el medio de la frase de cuatro compases), sus acentos y sus adornos."""
        t = self.tracks[tid]
        o = (t.get("octave", 0) if octave is None else octave) + up
        arch = 6 * np.sin(np.pi * ((bar % 4) + .5) / 4)
        L = self.line(tid, bar)
        for i, (at, deg, dur) in enumerate(L):
            d = self.under(deg, bar, voice) if voice else deg
            strong = at % 1 < .01
            v = vel + arch + (5 if strong else -3) + (4 if dur >= 1 else 0)
            g = gate if gate else (.93 if dur >= .75 else .82)
            p = self.pitch(d, o)
            while p > TOP.get(who, 127): p -= 12
            if roll and dur >= .9:                 # el trémolo de la marimba: dos baquetas que se alternan y crecen
                n = max(3, int(dur * self.beat / .068))
                for k in range(n): self.note(who, bar, at + dur * .96 * k / n, p, .22, v - 20 + 12 * np.sin(np.pi * k / n) + (6 if k == 0 else 0), loose=.003)
                continue
            if orn and who in ("accordion", "clar", "lead_gtr", "flute") and dur >= .75 and voice == 0:
                self.note(who, bar, at - .09, self.pitch(d - 1, o), .09, v - 22, loose=.002)      # el mordente de quien adorna
            self.note(who, bar, at, p, dur * g * cut, v, scoop=who in WIND and dur >= .75, fall=who.startswith("tpt") and dur >= .75 and i == len(L) - 1)

    def block(self, who, bar, at, degs, octave, dur, vel, spread=0):
        for i, d in enumerate(degs): self.note(who, bar, at + i * spread, self.pitch(d, octave), dur, vel - 2 * i, loose=.004)

    def near(self, degs, low):
        """El acorde en la posición más cerrada desde la nota MIDI `low` hacia arriba: así las voces caminan y no brincan."""
        out = []
        for d in degs:
            p = self.pitch(d)
            while p < low: p += 12
            while p >= low + 12: p -= 12
            out.append(p)
        return sorted(out)

    def voices(self, who, bar, at, low, dur, vel, n=3, spread=0, loose=.004):
        for i, p in enumerate(self.near(self.chord(bar), low)[:n]):
            self.note(who[i % len(who)] if isinstance(who, (list, tuple)) else who, bar, at + i * spread, p, dur, vel, loose=loose)

    # ---- la base ---------------------------------------------------------------------------------------------------------
    def bassline(self, tid, bar, who="bass", vel=96, gate=.86):
        t = self.tracks[tid]
        ch = self.chord(bar)
        H = self.hits(tid, bar)
        for i, (at, c, d) in enumerate(H):
            p = self.pitch(ch[1] if c == "3" else ch[0], t.get("octave", 0)) + (7 if c == "5" else 12 if c == "8" else 0)
            while p < 29: p += 12
            while p > 52: p -= 12
            self.note(who, bar, at, p, d * gate, vel + (8 if at < .01 else 0))

    def drums(self, play, bar, k, fill, first):
        H = lambda tid: self.hits(tid, bar) if tid in play and tid in self.tracks else []
        for at, c, _ in H("kick"): self.note("kit", bar, at, 36, .4, (92 if at % 2 < .01 else 78) * k)
        for at, c, _ in H("tarola"): self.note("kit", bar, at, 38, .3, 92 * k)
        for at, c, _ in H("redoble"): self.note("kit", bar, at, 38, .2, (62 if at % 1 < .01 else 40) * k)
        for at, c, _ in H("platillo"): self.note("cymbal", bar, at, 51, .5, (78 if at % 1 < .01 else 54) * k)
        for at, c, _ in H("clap") + H("palmas"): self.note("claps", bar, at, 39, .2, 86 * k); self.note("claps", bar, at + .02, 39, .2, 60 * k)
        for at, c, _ in H("guacharaca"): self.note("guiro", bar, at, 74 if c == "X" else 73, .45 if c == "X" else .15, (92 if c == "X" else 70) * k)
        for at, c, _ in H("maraca"): self.note("shakers", bar, at, 70, .15, (84 if at % 1 < .01 else 58) * k)
        for at, c, _ in H("tumba"): self.note("congas", bar, at, {"x": 64, "o": 63, "s": 62}[c], .3, {"x": 92, "o": 96, "s": 84}[c] * k)
        for at, c, _ in H("bombo"): self.note("kit", bar, at, 41 if c == "x" else 45, .4, (96 if c == "x" else 76) * k)
        for at, c, _ in H("bongo"): self.note("bongo", bar, at, 61 if c == "x" else 60, .3, (88 if c == "x" else 70) * k)
        for at, c, _ in H("cencerro"): self.note("bell", bar, at, 56, .2, (92 if c == "X" else 62) * k)
        for at, c, _ in H("clave"): self.note("bell", bar, at, 75, .2, 84 * k)
        for at, c, _ in H("platos"): self.note("cymbal", bar, at, 57, .8, 70 * k)
        if first and bar: self.note("cymbal", bar, 0, 49, 3, 100 * k)
        if fill:                                  # el repique que avisa lo que viene
            n = 8 if self.steps == 16 else 6
            for i in range(n):
                self.note("timbal", bar, 2 + 2 * i / n, (66, 66, 65, 66, 65, 65, 66, 65)[i], .2, 64 + 7 * i)
            for i in range(12): self.note("cymbal", bar, 2 + i / 6, 49 if i % 2 else 57, .3, 16 + 4 * i, loose=.002)

    def brass_swell(self, bar, low):
        """Los metales sostienen el acorde y crecen hacia el cambio."""
        for who, p in zip(("tbn2", "tbn", "tpt2"), self.near(self.chord(bar), low)): self.note(who, bar, 2, p, 1.9, 84)

    def ending(self, bar):
        """«Pa, pa-pam»: el cierre de la banda entera en la tónica."""
        ton = [0, 2, 4]
        for at, d in ((0, .4), (1, .35), (1.5, 3.2)):
            v = 100 if at < 1.5 else 112
            P = {"tpt1": 76, "tpt2": 69, "tbn": 57, "tbn2": 50, "alto": 69, "tenor": 60}
            for who, low in P.items():
                if self.ev[who]: self.note(who, bar, at, self.near(ton, low)[0], d, v, scoop=d > 1)
            for who, low, n in (("piano", 60, 3), ("marimba", 72, 3), ("accordion", 64, 3), ("strings", 60, 3), ("guitar", 52, 3), ("lead_gtr", 64, 1), ("clar", 76, 1)):
                if self.ev[who]:
                    for p in self.near(ton, low)[:n]: self.note(who, bar, at, p, d, v - 8)
            for who in ("bass", "ebass", "tuba"):
                if self.ev[who]:
                    p = self.pitch(0)
                    while p > 43: p -= 12
                    self.note(who, bar, at, p, d, v)
            self.note("kit", bar, at, 36, .5, v); self.note("timbal", bar, at, 66, .3, v - 10)
        self.note("cymbal", bar, 1.5, 49, 4, 112)


# ---- las orquestaciones -------------------------------------------------------------------------------------------------
# Cada una recibe la canción, el compás, qué pistas suenan en esa parte y por cuál vuelta de la parte va (0, 1…)

def cumbia(s, bar, play, part, turn, k):
    if "bajo" in play: s.bassline("bajo", bar, "ebass", 92 * k)
    mel, ans = "melodia" in play, "respuesta" in play
    if "compas" in play:                          # el contratiempo: piano, guitarra y la segunda fila de metales muy corta
        for at, _, d in s.hits("compas", bar):
            s.voices("piano", bar, at, 62, .34, 74 * k); s.voices("guitar", bar, at, 52, .3, 70 * k, spread=.012)
    if "colchon" in play:
        s.voices(("strings", "strings", "violins"), bar, 0, 57, 3.9, 70 * k); s.voices(("horn",), bar, 0, 52, 3.8, 58 * k, n=2)
    if part == 0 and turn >= 4 and not mel:        # la entrada: la marimba arma el acorde antes que nadie
        for i, at in enumerate((0, .5, 1.5, 2, 3, 3.5)): s.note("marimba", bar, at, s.near(s.chord(bar), 64)[(0, 1, 2, 1, 2, 0)[i]], .4, 74 + 2 * turn)
    if part == 1:                                 # el tema se asoma en la marimba, con las cañas debajo
        for i, at in enumerate((0, .5, 1, 1.5, 2, 2.5, 3, 3.5)):
            s.note("marimba", bar, at, s.near(s.chord(bar), 67)[(0, 1, 2, 1, 2, 1, 0, 1)[i]], .4, 80 if i % 2 == 0 else 68)
        if bar % 2: s.voices(("alto", "tenor", "tenor"), bar, 2.5, 60, .3, 80); s.voices(("alto", "tenor", "tenor"), bar, 3.5, 60, .4, 86)
    if mel:
        if part == 2:
            s.sing("accordion", "melodia", bar, 92); s.sing("accordion", "melodia", bar, 74, voice=1)
            if turn >= 4: s.sing("marimba", "melodia", bar, 84, roll=True)
        elif part == 3:                            # el bajón: clarinete y marimba, las cuerdas abajo
            s.sing("clar", "melodia", bar, 88); s.sing("marimba", "melodia", bar, 86, roll=True); s.sing("marimba2", "melodia", bar, 72, voice=1, roll=True)
        elif turn < 8:
            s.sing("accordion", "melodia", bar, 96); s.sing("accordion", "melodia", bar, 78, voice=1); s.sing("clar", "melodia", bar, 80); s.sing("marimba", "melodia", bar, 86, roll=True)
        else:                                      # la vuelta grande: las trompetas se llevan la melodía y los saxos la visten
            s.sing("tpt1", "melodia", bar, 104); s.sing("tpt2", "melodia", bar, 92, voice=1); s.sing("alto", "melodia", bar, 92); s.sing("tenor", "melodia", bar, 86, voice=2)
            s.sing("accordion", "melodia", bar, 84); s.sing("marimba", "melodia", bar, 84, roll=True)
    if ans:
        if part == 4 and turn >= 8:
            s.sing("tbn", "respuesta", bar, 104); s.sing("tbn2", "respuesta", bar, 94, voice=1)
        else:
            s.sing("tpt1", "respuesta", bar, 98); s.sing("tpt2", "respuesta", bar, 90, voice=1); s.sing("tbn", "respuesta", bar, 92, voice=2)
    if part == 4 and turn in (7, 15): s.brass_swell(bar, 55)
    if part == 5 and turn < 4:                     # la salida: una última vuelta de marimba y se queda el ritmo
        for i, at in enumerate((0, 1.5, 2, 3.5)): s.note("marimba", bar, at, s.near(s.chord(bar), 64)[i % 3], .4, 76 - 6 * turn)


def swing(s, bar, play, part, turn, k):
    if "bajo" in play: s.bassline("bajo", bar, "bass", 98 * k, .92)
    if "piano" in play:
        for at, _, d in s.hits("piano", bar): s.voices("piano", bar, at, 60, .36, 80 * k); s.voices("guitar", bar, at, 52, .2, 60 * k, spread=.01)
    if part == 0 and turn >= 4:
        for at, d in ((.5, .3), (1.5, .3), (2.5, .3), (3, .5)): s.voices(("tbn2", "tbn", "tenor"), bar, at, 53, d, 66 + 5 * (turn - 4))
    if "saxo" in play:                             # los saxos en bloque, a tres voces; en la última vuelta entran las trompetas
        big = part == 4 and turn >= 8
        s.sing("alto", "saxo", bar, 98); s.sing("tenor", "saxo", bar, 90, voice=1); s.sing("clar", "saxo", bar, 82, voice=0 if big else 2)
        if big: s.sing("tpt1", "saxo", bar, 100, up=0); s.sing("tpt2", "saxo", bar, 88, voice=1); s.sing("piano", "saxo", bar, 76, up=1)
        elif part == 4 or turn >= 8: s.sing("marimba", "saxo", bar, 84, roll=True, up=1)
    if "metales" in play:
        o = s.tracks["metales"].get("octave", 0) - (1 if s.pitch(6, 2) > 82 else 0)
        s.sing("tpt1", "metales", bar, 106, octave=o, cut=.85); s.sing("tpt2", "metales", bar, 96, octave=o, voice=1, cut=.85); s.sing("tbn", "metales", bar, 98, octave=o, voice=2, cut=.85); s.sing("tbn2", "metales", bar, 92, octave=o - 1, cut=.85)
    if part == 3: s.voices(("tenor", "alto", "clar"), bar, 0, 57, 1.9, 62)
    if part == 4 and turn in (7, 15): s.brass_swell(bar, 55)


def calipso(s, bar, play, part, turn, k):
    if "quijongo" in play: s.bassline("quijongo", bar, "bass", 98 * k)
    if "ukelele" in play:
        for at, _, d in s.hits("ukelele", bar): s.voices("uke", bar, at, 67, .22, 78 * k, spread=.014)
    if "banjo" in play:
        ch = s.near(s.chord(bar), 62)
        for i, (at, _, d) in enumerate(s.hits("banjo", bar)): s.note("banjo", bar, at, (ch + [ch[0] + 12])[(0, 2, 1, 3, 2, 1)[i % 6]], .4, 82 if at % 1 < .01 else 68)
    if part == 0 and turn >= 4:
        for i, (at, _, d) in enumerate(s.hits("maraca", bar)): s.note("banjo", bar, at, s.near(s.chord(bar), 62)[i % 3], .35, 54 + 5 * (turn - 4))
    if "voz" in play:
        s.sing("steel", "voz", bar, 92); s.sing("marimba", "voz", bar, 92, roll=True)
        if part == 2 and turn >= 8 or part == 4: s.sing("marimba2", "voz", bar, 80, voice=1, roll=True); s.sing("flute", "voz", bar, 78)
        if part == 4 and turn >= 8: s.sing("alto", "voz", bar, 88, up=-1); s.sing("clar", "voz", bar, 80, voice=1)
    if "coro" in play:                             # los metales del tajamar: suaves en el bajón, abiertos al final
        v = 84 if part == 3 else 98
        s.sing("tpt1", "coro", bar, v, up=-1 if s.pitch(7, 2) > 84 else 0); s.sing("tpt2", "coro", bar, v - 8, voice=1, up=-1 if s.pitch(7, 2) > 84 else 0); s.sing("tbn", "coro", bar, v - 6, voice=2, up=-1)
    if part == 3: s.voices(("strings", "violins"), bar, 0, 59, 3.9, 62)
    if part == 4 and turn in (7, 15): s.brass_swell(bar, 55)


def tambito(s, bar, play, part, turn, k):
    if "bajo" in play: s.bassline("bajo", bar, "bass", 98 * k)
    if "guitarra" in play:
        for i, (at, _, d) in enumerate(s.hits("guitarra", bar)):
            s.voices("guitar", bar, at, 52, .28, (80 if i % 2 == 0 else 66) * k, spread=.016 if i % 2 == 0 else -.012)
    if part == 0 and turn >= 4:
        for i in range(12): s.note("marimba", bar, i / 3, s.near(s.chord(bar), 62)[(0, 1, 2)[i % 3]], .28, (70 if i % 3 == 0 else 56) + 4 * (turn - 4))
    if "marimba" in play:                          # la marimba de verdad: cuatro manos, a dos voces y con trémolo en lo que se queda
        s.sing("marimba", "marimba", bar, 98, roll=True); s.sing("marimba2", "marimba", bar, 88, voice=1, roll=True)
        if part >= 2 and turn >= 8: s.sing("marimba2", "marimba", bar, 74, up=-1, roll=True)
        if part == 4 and turn >= 8: s.sing("clar", "marimba", bar, 84); s.sing("flute", "marimba", bar, 76)
    if "trompeta" in play:
        lift = 1 if s.pitch(7, 1) < 70 else 0
        s.sing("tpt1", "trompeta", bar, 98, up=lift); s.sing("tpt2", "trompeta", bar, 90, voice=1, up=lift); s.sing("tbn", "trompeta", bar, 86, voice=2, up=lift - 1 if lift else 0)
    if part == 3: s.voices(("strings", "violins"), bar, 0, 57, 3.9, 64)
    if part == 4 and turn in (7, 15): s.brass_swell(bar, 55)


def bolero(s, bar, play, part, turn, k):
    if "bajo" in play: s.bassline("bajo", bar, "bass", 90 * k, .95)
    if "guitarra" in play:
        ch = s.near(s.chord(bar), 52)
        for i, (at, _, d) in enumerate(s.hits("guitarra", bar)): s.note("guitar", bar, at, (ch + [ch[0] + 12])[(0, 1, 2, 3, 2, 1, 2, 1)[i % 8]], .6, 78 if i % 4 == 0 else 62)
    if "colchon" in play: s.voices(("strings", "violins", "violins"), bar, 0, 57, 4.0, 70 * k); s.voices(("horn",), bar, 0, 50, 3.9, 56, n=1)
    if "melodia" in play:
        if part == 1 and turn < 8: s.sing("lead_gtr", "melodia", bar, 96); s.sing("lead_gtr", "melodia", bar, 80, voice=1)
        elif part == 1: s.sing("marimba", "melodia", bar, 94, roll=True); s.sing("marimba2", "melodia", bar, 82, voice=1, roll=True)
        elif turn < 8: s.sing("tpt1", "melodia", bar, 84, gate=.97); s.sing("violins", "melodia", bar, 84, up=1, gate=1)
        else: s.sing("marimba", "melodia", bar, 96, roll=True); s.sing("marimba2", "melodia", bar, 84, voice=1, roll=True); s.sing("violins", "melodia", bar, 82, up=1, gate=1); s.sing("flute", "melodia", bar, 76)
    if "respuesta" in play:
        s.sing("clar", "respuesta", bar, 78); s.sing("tenor", "respuesta", bar, 70, voice=1)


STYLES = {"cumbia": cumbia, "swing": swing, "calipso": calipso, "tambito": tambito, "bolero": bolero}


def write(s):
    bar = 0
    for part, sec in enumerate(s.d["arrangement"]):
        for turn in range(sec["bars"]):
            last = turn == sec["bars"] - 1
            if s.d.get("ends") and bar == s.bars - 1: s.ending(bar); break
            k = (.82 + .04 * min(turn, 4)) if part == 0 else .9 if part == 3 else 1.0
            play = set(sec["play"])
            # entre dos canciones que se mezclan no suenan dos bajos: el que sale calla a la mitad y ahí entra el otro
            if not s.d.get("ends"):
                if part == 0 and turn < 4 or part == len(s.d["arrangement"]) - 1 and turn >= 4: play -= {"bajo", "quijongo"}
            s.drums(play, bar, k, last and part < len(s.d["arrangement"]) - 1, turn == 0)
            STYLES[s.d["rhythm"]](s, bar, play, part, turn, k)
            bar += 1


# ---- el sonido ------------------------------------------------------------------------------------------------------------
def render(s, who, seconds, folder):
    """Un instrumento solo, sin sala."""
    sf, prog, *_ = BAND[who]
    f, tr = mido.MidiFile(type=0, ticks_per_beat=TPB), mido.MidiTrack()
    f.tracks.append(tr); ch = 9 if prog < 0 else 0
    tr.append(mido.MetaMessage("set_tempo", tempo=round(60e6 / s.bpm)))
    if prog != -1: tr.append(mido.Message("program_change", channel=ch, program=prog if prog >= 0 else -prog - 1))
    tr.append(mido.Message("control_change", channel=ch, control=7, value=110))
    ev = []
    bend = lambda t, v: ev.append((t, 0, mido.Message("pitchwheel", channel=ch, pitch=int(v))))
    for t, d, n, v, scoop, fall, swell in s.ev[who]:
        if swell:
            for k in range(25): ev.append((t - .002 + d * .96 * k / 24, 0, mido.Message("control_change", channel=ch, control=11, value=int(swell[0] + (swell[1] - swell[0]) * (k / 24) ** 1.3))))
            ev.append((t + d + .02, 0, mido.Message("control_change", channel=ch, control=11, value=127)))
        ev += [(t, 2, mido.Message("note_on", channel=ch, note=n, velocity=v)), (t + d * .98, 1, mido.Message("note_off", channel=ch, note=n))]
        if scoop:                                  # entra un pelo por debajo y sube; lo largo termina con vibrato
            bend(t - .001, -2600)
            for k in range(1, 5): bend(t + .035 * k, -2600 * (1 - k / 4) ** 2)
            if d * s.beat > .45:
                T = np.arange(.28 / s.beat, d * .9, .03 / s.beat)
                for x in T: bend(t + x, 420 * min(1, (x - T[0]) * s.beat / .25) * np.sin(2 * np.pi * 5.4 * x * s.beat))
                bend(t + d * .93, 0)
        if fall:
            for k in range(1, 5): bend(t + d * (.86 + .03 * k), -1500 * k / 4)
            bend(t + d * .985, 0)
    last = 0
    for t, _, m in sorted(ev, key=lambda e: (round(max(0, e[0]) * TPB), e[1])):
        at = round(max(0, t) * TPB); tr.append(m.copy(time=at - last)); last = at
    f.save(f"{folder}/{who}.mid")
    subprocess.run(["fluidsynth", "-ni", "-q", "-g", "0.5", "-o", "synth.chorus.active=0", "-o", "synth.reverb.active=0", "-F", f"{folder}/{who}.raw", "-T", "raw", "-O", "float",
                    "-r", str(SR), sf, f"{folder}/{who}.mid"], check=True, stderr=subprocess.DEVNULL)
    x = np.fromfile(f"{folder}/{who}.raw", "<f4").reshape(-1, 2).astype(float).mean(1); N = int(seconds * SR)
    return np.pad(x, (0, max(0, N - len(x))))[:N]


def eq(x, kind, hz): return sosfilt(butter(2, hz, kind, fs=SR, output="sos"), x, axis=0)


# CÓMO SUENA LA MESA: cuánta energía (dB sobre el total) lleva cada octava en «El Año Viejo», la mezcla que ya gustó. Cada canción se arrima a
# esa curva un 70 %, sin pasar de 6 dB: así todas suenan de la misma orquesta, con aire arriba y sin nariz en el medio.
CURVE = [(30, 80, -8.3), (80, 160, -8.2), (160, 320, -10.0), (320, 640, -8.8), (640, 1250, -7.8), (1250, 2500, -8.1), (2500, 5000, -9.9), (5000, 10000, -12.5), (10000, 16000, -21.8)]


def voice_of_the_desk(y):
    """La mano de la mesa para esta mezcla: lo que le hace a ella y a cada pista suelta."""
    m, n = y.mean(1), 8192
    P = np.mean([np.abs(np.fft.rfft(m[i:i + n] * np.hanning(n))) ** 2 for i in range(0, len(m) - n, n * 4)], 0); F = np.fft.rfftfreq(n, 1 / SR); T = P.sum()
    at = [np.sqrt(a * b) for a, b, _ in CURVE]
    db = [np.clip(.7 * (want - 10 * np.log10(P[(F >= a) & (F < b)].sum() / T)), -6, 6) for a, b, want in CURVE]
    N = len(y) + 4096; f = np.fft.rfftfreq(N, 1 / SR)
    g = 10 ** (np.interp(np.log(np.maximum(f, 1)), np.log(at), db) / 20)
    return lambda x: np.fft.irfft(np.fft.rfft(x, N, axis=0) * (g[:, None] if x.ndim > 1 else g), N, axis=0)[:len(x)]


def room(seconds=1.35):
    n = int(SR * seconds); r = np.random.default_rng(7); t = np.arange(n) / SR
    ir = r.normal(size=(n, 2)) * np.exp(-6.9 * t / seconds)[:, None]
    ir = eq(eq(ir, "low", 5600), "high", 240); ir = np.vstack([np.zeros((int(.016 * SR), 2)), ir])
    return ir / np.sqrt((ir ** 2).sum(0))


def mix(s, out, rms=.155, stems=None, sheet=None):
    """La canción entera en `out` (sin él, sólo su ficha), y en `sheet` la ficha con que el juego la reparte entre los músicos (`desk`)."""
    seconds = s.bars * 4 * s.beat + TAIL
    with tempfile.TemporaryDirectory() as d:
        names = [k for k in BAND if s.ev[k]]
        with ThreadPoolExecutor(4) as pool: parts = dict(zip(names, pool.map(lambda k: render(s, k, seconds, d), names)))
        N = int(seconds * SR); dry, send, solos, seat = np.zeros((N, 2)), np.zeros((N, 2)), {}, seats(s.ev)
        for who, x in parts.items():
            sf, prog, pan, level, wet, edge = BAND[who]
            loud = np.sqrt((x[np.abs(x) > 1e-3] ** 2).mean()) if (np.abs(x) > 1e-3).any() else 1
            # lo percutido dura un instante: se mide por sus golpes y no por su silencio
            x = x / loud * (.1 if prog >= 0 else .115) * level
            if edge: x = x + edge * eq(x, "high", 2600)
            if who not in ("bass", "ebass", "tuba", "kit", "timp"): x = eq(x, "high", 130)
            a = (pan + 1) * np.pi / 4; y = np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.3
            if sheet: solos[seat[who]] = solos.get(seat[who], 0) + x * 1.3
            if stems is not None: stems[who] = float(np.sqrt((y ** 2).mean()))
            dry += y; send += y * wet
        y = dry + fftconvolve(send, room(), axes=0)[:N] * .9
        if sheet: desk(sheet, y.mean(1), solos)
        if not out: return
        y = eq(y, "high", 32); hand = voice_of_the_desk(y); y = hand(y)
        env = np.sqrt(np.convolve((y ** 2).mean(1), np.ones(4800) / 4800, "same")) + 1e-6
        mid = np.sqrt((y ** 2).mean())
        ride = np.clip((mid / env) ** .22, .7, 1.5)             # la mesa empareja un poco, sin aplastar
        ride = ride * np.minimum(1, np.arange(N, 0, -1) / (SR * .8)); y *= ride[:, None]
        gain = rms / np.sqrt((y[:int(N * .95)] ** 2).mean()); y *= gain
        y = np.where(np.abs(y) > .6, np.sign(y) * (.6 + .32 * np.tanh((np.abs(y) - .6) / .32)), y) * .88
        y.astype("<f4").tofile(f"{d}/m.raw")
        codec = ["-c:a", "pcm_s16le"] if out.endswith(".wav") else ["-ar", "44100", "-c:a", "libvorbis", "-q:a", "2"]
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", f"{d}/m.raw", *codec, out], check=True)
    print(f"{os.path.basename(out)}  {seconds:.1f} s  {os.path.getsize(out) // 1024} KB  pico {np.abs(y).max():.2f}", flush=True)


# LA FICHA DE LA MESA (`<id>.mesa.bin`): por músico, por banda y por instante, qué parte de lo que suena es suya. Con ella el juego parte la MISMA grabación
# y pone a cada quien en su puesto (`src/audio/unmix.js`), sin bajar una pista por instrumento. Lo suyo se mide seco y el total con su sala: lo que
# sólo es eco no es de nadie y se queda en los parlantes. La mesa (`voice_of_the_desk`, la dinámica) no la cambia: le hace lo mismo a todos.
DESK_BANDS, DESK_SIZE, DESK_HOP = 24, 1024, 1024
DESK_DB = [4, 2.5, 1, -.5, -2, -4, -6, -8.5, -11.5, -15, -20, None]      # los escalones, en decibeles sobre lo que suena (4: uno solo, tirado a un lado)


def desk_bands():
    """El centro de cada banda en Hz, repartidos como los oye el oído, y cuánto le toca a cada raya: el mismo reparto con que el juego los junta."""
    erb = lambda f: 21.4 * np.log10(1 + .00437 * f)
    hz = (10 ** (np.linspace(erb(60), erb(15000), DESK_BANDS) / 21.4) - 1) / .00437
    f = np.fft.rfftfreq(DESK_SIZE, 1 / SR)
    return hz, np.stack([np.interp(f, hz, np.eye(DESK_BANDS)[b]) for b in range(DESK_BANDS)])


def desk(out, whole, solos):
    """`whole`: la mezcla en mono, con su sala; `solos`: { músico: lo suyo, seco }."""
    hz, W = desk_bands(); hop = DESK_SIZE // 2; win = np.sin(np.pi * np.arange(DESK_SIZE) / DESK_SIZE)
    frames = len(whole) // DESK_HOP + 1

    def power(x):                                 # por banda, alrededor de cada cuadro (centrado en `cuadro · DESK_HOP`): él, y la mitad de cada vecino
        x = np.lib.stride_tricks.sliding_window_view(np.pad(x, (DESK_SIZE, DESK_SIZE + DESK_HOP)), DESK_SIZE)[:(2 * frames + 1) * hop:hop]
        P = np.concatenate([(np.abs(np.fft.rfft(x[a:a + 2048] * win, axis=1)) ** 2) @ W.T for a in range(0, len(x), 2048)])
        return P[:-2:2] * .25 + P[1:-1:2] * .5 + P[2::2] * .25
    total = power(whole) + 1e-7; steps = np.array([-29 if q is None else q for q in DESK_DB], float)
    who = [k for k in SPOTS if k in solos]
    rows = [np.abs(10 * np.log10(power(solos[k]) / total + 1e-6)[..., None] - steps).argmin(-1).astype(np.uint8).T for k in who]      # [banda][cuadro]
    head = json.dumps({"rate": SR / DESK_HOP, "frames": frames, "hz": [round(float(h), 1) for h in hz], "who": who, "levels": DESK_DB}, separators=(",", ":")).encode()
    raw = len(head).to_bytes(4, "little") + head + np.stack(rows).tobytes()
    with open(out, "wb") as f: f.write(zlib.compress(raw, 9))
    print(f"{os.path.basename(out)}  {len(who)} músicos  {os.path.getsize(out) // 1024} KB", flush=True)


TICS = 48                                         # en cuántas partes va la negra de un papel: a 125 por minuto, diez milésimas de segundo


def papers(out, bpm, beats, ev):
    """Escribe los papeles de una canción: por instrumento, [cuánto después de la anterior, cuánto dura, nota MIDI] de corrido, en tics.
    `ev`: {instrumento: [(negra desde el primer sonido de la grabación, negras que dura, nota, …)]}."""
    parts = {}
    for who, notes in ev.items():
        row, last = [], 0
        for t, d, n in sorted((round(max(0, e[0]) * TICS), max(1, round(e[1] * TICS)), int(e[2])) for e in notes):
            row += [t - last, d, n]; last = t
        if row: parts[who] = row
    with open(out, "w", encoding="utf-8") as f: json.dump({"bpm": bpm, "beats": beats, "tics": TICS, "parts": parts}, f, separators=(",", ":"))
    print(f"{os.path.basename(out)}  {sum(len(p) for p in parts.values()) // 3} notas  {os.path.getsize(out) // 1024} KB", flush=True)


def songs():
    doc = json.load(open(os.path.join(GAME, "src", "assets", "audio.json"), encoding="utf-8"))
    dj = doc["voices"]["dj"]
    # («El Año Viejo» tiene su propio estudio, `tools/fin-de-ano/musica.py`)
    return {d["id"]: (d, dj["bpm"]) for d in dj["party"]["songs"] + doc["radio"].get("songs", []) if "tracks" in d or "score" in d}, dj["orchestra"]["playlist"]


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    folder, (every, stage) = args[0], songs()
    ids = args[1].split(",") if len(args) > 1 else list(every)
    for i in ids:
        if every[i][0].get("score") == "cimarrona":      # la que está escrita nota por nota
            import cimarrona
            s = cimarrona.SCORES[i]()
        else: s = Song(*every[i]); write(s)
        sheet = f"{folder}/{i}.mesa.bin" if i in stage else None
        if "--fichas" in sys.argv:
            if sheet: mix(s, None, sheet=sheet)
            continue
        papers(f"{folder}/{i}.json", s.bpm, s.bars * 4, s.ev)
        if "--papeles" in sys.argv: continue
        stems = {} if "--stems" in sys.argv else None
        mix(s, f"{folder}/{i}.{'wav' if '--wav' in sys.argv else 'ogg'}", stems=stems, sheet=sheet)
        if stems: print("   ", " ".join(f"{k}:{v * 1000:.0f}" for k, v in sorted(stems.items(), key=lambda e: -e[1])))
