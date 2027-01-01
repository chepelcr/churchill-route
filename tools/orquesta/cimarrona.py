"""LA CIMARRONA — «El Torito» y «La Avispa», escritas nota por nota para la banda del pueblo con marimba.

Se graban con `orquesta.py` (`pnpm audio:orchestra el_torito,la_avispa`), con sus mismos instrumentos y su misma sala. Aquí están los PAPELES:

* «El Torito» es la partitura popular guanacasteca para piano (sol mayor, 2/4), copiada compás por compás: `MANO` es la mano derecha y `BAJO` la
  izquierda. La partitura escribe en dos lo que la marimba toca en seis; en una grabación vieja de marimba se midió dónde cae de verdad cada
  figura (`PASO`), y así la toca la banda. La primera nota larga es de la trompeta: la anacrusa, que arranca sola, y la blanca del compás 17.
* «La Avispa» sale de una secuencia MIDI, con su tempo y su paso de cumbia, un semitono abajo (fa mayor, que es donde soplan cómodos los metales).

Notas: `nombre+nombre:figura`; la figura es 1, 2, 4, 8 o 16, con punto si lo lleva, `t` si es de tresillo, `_` para sumar dos y `~` si va ligada
a la corchea que sigue. `r` es silencio. Cada compás se comprueba al leerlo: si no suma lo suyo, no se graba.
"""
from orquesta import TOP, WIND, Sheet

STEP = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
FIG = {"1": 4, "2": 2, "4": 1, "8": .5, "16": .25}


def midi(n):
    k = 1 if "#" in n else -1 if "b" in n else 0
    return 12 * (int(n[-1]) + 1) + STEP[n[0]] + k


def figure(f):
    if "_" in f: return sum(figure(x) for x in f.split("_"))
    k = 1.5 if f.endswith(".") else 2 / 3 if f.endswith("t") else 1
    return FIG[f.rstrip(".t")] * k


def read(text, length):
    """[(dónde, cuánto dura, [notas de arriba abajo])] de un compás escrito."""
    out, at = [], 0
    for tok in text.split():
        n, f = tok.split(":"); tie = f.endswith("~"); d = figure(f.rstrip("~"))
        if n != "r": out.append((at, d + .5 * tie, sorted((midi(x) for x in n.split("+")), reverse=True)))
        at += d
    assert abs(at - length) < 1e-6, f"el compás no suma {length}: {text} ({at})"
    return out


class Band(Sheet):
    """La banda con sus papeles en la mano. `beats`: cuántas negras tiene un compás escrito; `scale`: la escala, para la voz que falte."""
    def __init__(self, name, bpm, bars, beats, scale):
        super().__init__(name, bpm, bars)
        self.beats, self.scale = beats, scale
        self.feel = lambda figs: (lambda x: x)

    def below(self, n, k):
        """`n` bajada `k` grados de la escala."""
        for _ in range(k):
            n -= 1
            while n % 12 not in self.scale: n -= 1
        return n

    def voice(self, notes, k):
        """La voz `k` de un acorde escrito (0 la de arriba); si no está, la tercera por debajo."""
        near = [n for n in notes if notes[0] - n <= 9]
        return near[k] if k < len(near) else self.below(near[-1], 2 * (k - len(near) + 1))

    def sing(self, who, m, text, vel, k=0, up=0, gate=None, swell=None, trill=0):
        """`who` toca la voz `k` de ese compás escrito: los acentos van creciendo hacia el último golpe, como los da la marimba."""
        L = read(text, self.beats) if isinstance(text, str) else text
        warp = self.feel(L)
        for i, (at, d, notes) in enumerate(L):
            n = self.voice(notes, k) + 12 * up
            while n > TOP.get(who, 127): n -= 12
            a, b = warp(at), warp(min(at + d, self.beats)) + max(0, at + d - self.beats)
            g = gate or (.74 if d == 2 / 3 else .8 if d <= .5 else .94)
            v = vel + 7 * (a % self.beats) / self.beats - 2
            if trill and d >= .75:                   # el zumbido: la nota y su vecina, muy rápido
                n2, N = n + trill, max(4, round((b - a) * self.beat / .062))
                for j in range(N): self.note(who, m * self.beats / 4, a + (b - a) * .97 * j / N, n2 if j % 2 else n, (b - a) / N * 1.1, v - 10 + 10 * j / N, loose=.002)
                continue
            self.note(who, m * self.beats / 4, a, n, (b - a) * g, v, scoop=who in WIND and d >= .75, fall=who.startswith("tpt") and d >= 1 and i == len(L) - 1, swell=swell if d >= 1 else None)

    def mallets(self, who, m, text, vel, up=0, n=3, gate=1.0):
        """La marimba: las notas escritas con una baqueta cada una; lo largo, en trémolo, que nace suave y crece."""
        L = read(text, self.beats); warp = self.feel(L)
        for at, d, notes in L:
            a, b = warp(at), warp(min(at + d, self.beats)) + max(0, at + d - self.beats)
            notes = [x + 12 * up for x in notes[:n]]; v = vel + 7 * (a % self.beats) / self.beats - 2
            if d >= .9:
                N = max(4, round((b - a) * self.beat / .066)); pair = notes if len(notes) > 1 else [notes[0], notes[0]]
                for j in range(N): self.note(who, m * self.beats / 4, a + (b - a) * .96 * j / N, pair[j % len(pair)], .2, v - 16 + 14 * j / N + (8 if j == 0 else 0), loose=.003)
            else:
                for j, x in enumerate(notes): self.note(who, m * self.beats / 4, a, x, max(.22, (b - a) * gate), v - 7 * j, loose=.004)

    def roll(self, m, a, b, v0, v1):
        """Redoble apretado del redoblante, de `v0` a `v1`."""
        N = max(3, round((b - a) * self.beat / .088))
        for j in range(N): self.note("redob", m * self.beats / 4, a + (b - a) * j / N, 48, .2, v0 + (v1 - v0) * j / N, loose=.003)


# ---- «El Torito» ------------------------------------------------------------------------------------------------------------
MANO = {
    1: "B3+G4:8 B3+G4:16 D4+A4:16 G4+B4:8 A4+C5:8", 2: "B4+D5:4t B4+D5:4t B4+D5:4t", 3: "B4+D5:8t C5:8t B4:8t A4:8 G4:8", 4: "D4+G4+B4:4t D4+G4+B4:4t D4+G4+B4:4t",
    5: "D4+G4+B4:8 E4+C5:16 D4+B4:16 C4+A4:8 B3+G4:8", 6: "D4+F#4+B4:4t D4+F#4+A4:4t D4+F#4+A4:4t", 7: "C4+F#4+A4:8 B4:16 A4:16 D4+G4:8 D4+F#4:8",
    "8a": "C4+A4:4t B3+G4:4t D4:4t", "8b": "C4+A4:4t B3+G4:8t_8 r:8",
    9: "r:8 G4+E5:16 B4+D5:16 G4+E5:8 B4+D5:8", 10: "D5+F#5:16 D5+F#5:8 C#5+G5:16 C5+F#5+A5:8 C5+F#5+A5:8",
    11: "r:8 C5+E5:16 F#4+D5:16 C5+E5:8 F#4+D5:8", 12: "B4+G5:16 B4+G5:8 D5+A5:16 G5+B5:8 D5+G5+B5:8",
    16: "B4+G5:8 B4+G5:16 D5+A5:16 G5+B5:8 D5+G5+B5:8", 17: "G4:4 A4:16 B4:16 C5:16 D5:16", 18: "G4+C5+E5:4. E5:8", 19: "G4+G5:8. E5+G5:16 D5+F#5:8 C5+E5:8",
    20: "B4+D5:4t B4+G5:4t D5+F#5:4t", 21: "C5+E5:8. B4+D5:16 A4+C5:8 G4+B4:8", 22: "F#4+A4:4t A4+F#5:4t G4+E5:4t", 23: "F#4+D5:8. E4+C5:16 D4+B4:8 C4+A4:8",
    "24a": "B3+G4:4 r:8 D4:8", "24b": "B3+G4:4 G4+B4+G5:8 r:8",
}
SOL, RE = "G2:8. D3:16 G3+B3:8 D3:8", "D2:8. D3:16 F#3+A3+C4:8 D3:8"
BAJO = {
    1: SOL, 2: "G2:4t B2:4t D3:4t", 3: SOL, 4: "G2:4t B2:4t D3:4t", 5: SOL, 6: "D2+D3:4t F#2+F#3:4t A2+A3:4t", 7: "D2+D3:8. D3:16 F#3+C4:8 D3:8", "8a": "G2:4t B2:4t D3:4t", "8b": SOL,
    9: SOL, 10: "A2:8. D3:16 F#3+C4:8 D3:8", 11: RE, 12: SOL, 16: "G2:8. F#3:16 G3+B3:8 D3:8", 17: "G2:8 G3:8 F#3:8 F3:8", 18: "E3:8 D3:8 C3:4~", 19: "r:8 D3:8 E3:8 F#3:8",
    20: "G3:4t B2+B3:4t D3+D4:4t", 21: SOL, 22: "D2+D3:4t F#2:4t A2:4t", 23: "D2+D3:8. D3:16 F#3+C4:8 D3:8", "24a": "G2+G3:8. D3:16 G3+B3:8 D3:8", "24b": "G2+G3:8. D3:16 G2:8 r:8",
}
for _t in (MANO, BAJO): _t[13], _t[14], _t[15] = _t[9], _t[10], _t[11]
MANO[15] = "r:8 C5+E5:16 F#4+D5:16 C5+E5:8 D5:8"
BAJO[14] = "A2:8. D3:16 F#3+A3+C4:8 D3:8"
# a dos voces para los vientos: donde la partitura deja la melodía sola, su compañera
DUO = {**MANO, 3: "B4+D5:8t A4+C5:8t G4+B4:8t F#4+A4:8 D4+G4:8", 7: "C4+F#4+A4:8 G4+B4:16 F#4+A4:16 D4+G4:8 D4+F#4:8"}
# el acorde de cada compás, para quien acompaña; donde cruzan los tres golpes, el de cada golpe (None: ahí el bajo va solo)
G, D, D7 = ("G3", "B3", "D4"), ("A3", "D4", "F#4"), ("A3", "C4", "D4", "F#4")
ACORDE = {k: D7 if k in (7, 10, 11, 14, 15, 23) else ("G3", "C4", "E4") if k in (18, 19) else G for k in MANO}
GOLPES = {2: (G, G, G), 4: (G, G, G), 6: (D, D, D), "8a": (None, G, G), 20: (G, G, D), 22: (D, D, ("A3", "E4", "G4"))}
RASGUEO = {"8b": ((1, 80), (1.69, 58)), 17: ((.41, 60),), 18: ((.41, 60), (1, 74)), 19: ((.41, 56),)}      # donde la melodía roza el acorde, la guitarra espera
# DÓNDE CAE CADA FIGURA EN LA GRABACIÓN (96 compases medidos; en negras): la parrandera camina en seis aunque se escriba en dos
PASO = [(0, 0), (.25, .385), (1 / 3, .4), (.5, .41), (2 / 3, .655), (.75, .655), (1, 1), (1.5, 1.41), (2, 2)]
TRES = [(0, 0), (2 / 3, .7), (1, 1.03), (4 / 3, 1.39), (1.5, 1.53), (2, 2)]
CORRE = [(0, 0), (.5, .45), (1, 1), (1.25, 1.245), (1.5, 1.46), (1.75, 1.69), (2, 2)]
SEIS = (0, .41, .655, 1, 1.41, 1.69)                 # los seis golpes de la parrandera


def parrandera(L):
    figs = {round(d, 3) for _, d, _ in L}
    table = TRES if .667 in figs else CORRE if sum(1 for _, d, _ in L if d == .25) == 4 or len(L) == 4 and figs == {.5} else PASO
    def at(x):
        for (a, p), (b, q) in zip(table, table[1:]):
            if x <= b + 1e-9: return p + (q - p) * max(0, x - a) / (b - a)
        return x
    return at


def torito():
    s = Band("el_torito", 126, 50, 2, {7, 9, 11, 0, 2, 4, 6}); s.feel = parrandera
    hemi = lambda b: "4t" in BAJO[b]

    def bass(m, b, k=1.0):
        """La tuba lleva el bajo escrito; los acordes de la mano izquierda son de los trombones."""
        L = read(BAJO[b], 2); warp = s.feel(L)
        for at, d, n in L:
            a = warp(at); e = warp(min(2, at + d)) + max(0, at + d - 2)
            if len(n) == 1 or (n[0] - n[-1]) % 12 == 0:
                low = n[-1] - (12 if b in (17, 18, 19) else 0)
                s.note("tuba", m / 2, a, low, (e - a) * (.8 if d < 1 else .95), (102 if a == 0 else 92 if a < 1.3 else 98) * k)

    def chords(m, b, k=1.0, brass=True):
        """La guitarra va rasgando entre bajo y bajo; los trombones y el tenor dan el acorde del segundo tiempo."""
        pitch = lambda ch: sorted(midi(x) for x in ch)
        if hemi(b): strums = [(p, v, c) for p, v, c in zip((.35, 1.03, 1.69), (54, 60, 56), GOLPES[b]) if c]
        else: strums = [(p, v, ACORDE[b]) for p, v in RASGUEO.get(b, ((.41, 56), (1, 80), (1.69, 58)))]
        for p, v, c in strums:
            ch = pitch(c)
            for i, n in enumerate(ch[:3] if v > 70 else ch[::-1][:3]): s.note("guitar", m / 2, p + i * .018, n + (12 if n < 55 else 0), .3, (v - 3 * i) * k, loose=.003)
        if not brass or b in (17, 18, 19, "24b"): return
        for p, v, d, c in [(p, v, d, c) for p, v, d, c in zip((0, .7, 1.39), (88, 92, 98), (.26, .26, .34), GOLPES[b]) if c] if hemi(b) else [(1, 84, .26, ACORDE[b])]:
            for who, n in zip(("tbn2", "tbn", "tenor"), pitch(c)[-3:]): s.note(who, m / 2, p, n, d, v * k)

    def drums(m, b, k=1.0, cym=True, fill=False, turn=0, rim=False):
        r = lambda p, key, v, d=.2: s.note("redob", m / 2, p, key, d, v * k, loose=.004)
        if fill:                                     # el redoble que avisa: aprieta y revienta en el compás que viene
            r(0, 50, 96); r(.41, 50, 60); s.roll(m, .655, 1.95, 50 * k, 108 * k)
            for p, v in ((0, 100), (1, 84), (1.41, 92), (1.69, 100)): s.note("bombo", m / 2, p, 49, .5, v * k)
        elif hemi(b):                                # los tres golpes cruzados, todos juntos
            for p, v in zip((0, .7, 1.39), (96, 100, 112)):
                r(p, 53 if rim else 52, v); s.note("bombo", m / 2, p, 49, .5, v * k)
                if cym: s.note("platos", m / 2, p, 79, .3, (v - 14) * k)
            for p, v in ((.35, 42), (1.03, 46), (1.69, 52), (1.85, 58)): r(p, 53 if rim else 50, v)
        else:
            A = ((96, 42, 72, 86, 108, 48), (98, 40, 70, 84, 106, 56), (94, 46, 76, 88, 110, 44), (96, 42, 74, 86, 108, 60))[turn % 4]
            for i, p in enumerate(SEIS):
                if rim: r(p, 55 if i % 3 else 53, A[i] * .9)
                elif i == 2 and turn % 2: r(p - .07, 50, 40); r(p, 48, A[i])
                elif i == 5 and turn % 4 == 3: r(p, 50, 58); r(1.85, 50, 66)
                else: r(p, 52 if i == 4 and k > .95 else 50, A[i])
            for p, v in ((0, 100), (1, 80), (1.41, 92)) if turn % 2 == 0 else ((0, 100), (1, 88)): s.note("bombo", m / 2, p, 49 if p == 0 else 61, .5, v * k)
            if cym:
                for p, v in ((0, 52), (1, 74)): s.note("platos", m / 2, p, 83 if p == 0 else 79, .3, v * k)

    def crash(m, at=0, v=100): s.note("platos", m / 2, at, 72, 2.4, v); s.note("platos", m / 2, at, 70, 2.4, v - 12)

    def part(m, bars, cast, k=1.0, brass=True, cym=True, rim=False, last_fill=True):
        """Una parte entera: `cast(i, b)` da quién canta cada compás: [(quién, voz, octava, fuerza)]; `marimba…` va con baquetas."""
        for i, b in enumerate(bars):
            bass(m + i, b, k); chords(m + i, b, k, brass); drums(m + i, b, k, cym, last_fill and i == len(bars) - 1, i, rim)
            for who, v, up, vel in cast(i, b):
                if who.startswith("marimba"): s.mallets(who, m + i, MANO[b], vel, up, n=v or 3)
                else: s.sing(who, m + i, DUO[b], vel, v, up, swell=(70, 127) if b == 17 else (96, 127) if b == 18 else None)

    PARTE_A = [1, 2, 3, 4, 5, 6, 7]; PARTE_B = list(range(9, 24))

    # LA ENTRADA: la primera nota es de la trompeta, sola y larga; el redoblante la va empujando y la banda cae con ella
    s.note("tpt1", 0, 0, 74, 5.75, 104, scoop=True, swell=(58, 127)); s.note("tpt2", 0, .02, 74, 5.7, 84, scoop=True, swell=(20, 120))
    s.roll(0, 1.5, 5.8, 22, 104)
    for p, v in ((2, 56), (4, 74), (5, 84), (5.41, 92)): s.note("bombo", 0, p, 49, .5, v)
    for p, v in ((6, 104), (6.7, 110)):
        for who, n in (("tpt1", 78), ("tpt2", 74), ("alto", 78), ("clar", 81), ("tbn", 62), ("tbn2", 57), ("tenor", 60), ("tuba", 38)): s.note(who, 0, p, n, .46, v)
        s.note("redob", 0, p, 52, .2, v); s.note("bombo", 0, p, 49, .5, v); s.note("platos", 0, p, 79, .3, v - 10)
    for who, n, v in (("marimba", 74, 90), ("marimba2", 62, 84), ("clar", 74, 84), ("tpt1", 74, 96)): s.note(who, 0, 7.39, n, .5, v)
    s.roll(0, 7.39, 7.95, 60, 88)

    crash(4, 0, 92)
    # A — la marimba sola con su tema, como en la grabación; los bajos de la banda apenas marcan
    part(4, PARTE_A + ["8a"], lambda i, b: [("marimba", 3, 0, 96), ("marimba2", 1, 1, 78)] + ([("clar", 0, 0, 62)] if i >= 4 else []), k=.8, cym=False)
    # A otra vez — entran las trompetas a dos voces, los saxos las visten y la marimba sube
    crash(12, 0, 100)
    part(12, PARTE_A + ["8b"], lambda i, b: [("tpt1", 0, 0, 104), ("tpt2", 1, 0, 92), ("alto", 0, 0, 84), ("tenor", 1, 0, 78), ("clar", 0, 1, 76), ("marimba", 3, 1, 84), ("marimba2", 3, 0, 80)])
    # B — preguntan los saxos y contestan las trompetas; en el 17, la nota larga de la trompeta
    def b_uno(i, b):
        if b == 17: return [("tpt1", 0, 0, 112), ("tpt2", 0, 0, 88)]
        if b in (9, 10, 13, 14): return [("alto", 0, 0, 100), ("tenor", 1, 0, 90), ("clar", 0, 0, 84), ("marimba", 3, 0, 84)]
        if b in (11, 12, 15, 16): return [("tpt1", 0, 0, 104), ("tpt2", 1, 0, 94), ("alto", 2, 0, 80), ("marimba2", 3, 0, 80)]
        return [("tpt1", 0, 0, 104), ("tpt2", 1, 0, 94), ("alto", 0, 0, 88), ("tenor", 1, 0, 80), ("clar", 0, 1, 76), ("marimba", 3, 0, 88), ("marimba2", 2, 1, 76)]
    def b_dos(i, b):
        if b == 17: return [("tpt1", 0, 0, 114), ("tpt2", 0, 0, 92)]
        if b in (9, 10): return [("marimba", 3, 0, 98), ("marimba2", 2, 1, 84), ("flute", 0, 1, 74)]
        if b in (11, 12): return [("marimba", 3, 0, 98), ("marimba2", 2, 1, 84), ("flute", 0, 1, 74), ("clar", 1, 0, 78)]
        if b in (13, 14): return [("tbn", 0, -1, 104), ("tenor", 0, -1, 92), ("tbn2", 1, -1, 90), ("marimba2", 3, 0, 78)]
        if b in (15, 16): return [("tpt1", 0, 0, 104), ("tpt2", 1, 0, 94), ("tbn", 1, -1, 92), ("marimba2", 3, 0, 80)]
        return [("tpt1", 0, 0, 106), ("tpt2", 1, 0, 96), ("alto", 0, 0, 90), ("tenor", 1, 0, 82), ("clar", 0, 1, 80), ("picc", 0, 1, 76), ("marimba", 3, 0, 86), ("marimba2", 2, 1, 78)]
    def paseo(m):
        """El 17: la trompeta se queda, la marimba y el clarinete suben corriendo por debajo y los bajos bajan de paseo."""
        run = "r:4 A4:16 B4:16 C5:16 D5:16"
        for who, k, up, v in (("clar", 0, 1, 88), ("alto", 0, 0, 84)): s.sing(who, m, run, v, k, up)
        s.mallets("marimba", m, run, 92, 1); s.mallets("marimba2", m, "r:4 F#4+A4:16 G4+B4:16 A4+C5:16 B4+D5:16", 84)
        for who, v in (("tbn", 92), ("tbn2", 78)):
            for j, b in enumerate((17, 18, 19)): s.sing(who, m + j, BAJO[b], v, 0, 0, gate=.9)
    def segunda(m, cast, end):
        crash(m, 0, 98)
        part(m, PARTE_B + [end], lambda i, b: [c for c in cast(i, b)] if b not in (17,) else [], last_fill=end == "24a")
        h = m + 8                                    # la blanca dura el compás entero y se apoya en el que sigue
        for who, k, up, v in cast(8, 17): s.note(who, h / 2, 0, 67, 1.96, v, scoop=True, swell=(64, 127))
        paseo(h); s.roll(h, 1, 1.95, 40, 92); crash(h + 1, 0, 88)
    segunda(20, b_uno, "24a"); segunda(36, b_dos, "24a")
    # otra vuelta: la banda entera, con el pícolo arriba…
    crash(52, 0, 108)
    part(52, PARTE_A + ["8a"], lambda i, b: [("tpt1", 0, 0, 108), ("tpt2", 1, 0, 98), ("alto", 0, 0, 90), ("tenor", 1, 0, 84), ("clar", 0, 1, 84), ("picc", 0, 1, 80), ("marimba", 3, 1, 86), ("marimba2", 3, 0, 82)], k=1.04)
    # …y se calla todo para que la marimba se luzca: palmas, aro y tuba
    part(60, PARTE_A + ["8b"], lambda i, b: [("marimba", 3, 0, 100), ("marimba2", 3, 1, 88)] + ([("flute", 0, 1, 66)] if i >= 4 else []), k=.84, brass=False, cym=False, rim=True)
    for i, b in enumerate(PARTE_A + ["8b"]):
        for p in ((0, .7, 1.39) if hemi(b) else (.41, 1.41)):
            s.note("claps", (60 + i) / 2, p, 39, .2, 84); s.note("claps", (60 + i) / 2, p + .025, 39, .2, 62)
    segunda(68, b_uno, "24a"); segunda(84, lambda i, b: b_dos(i, b) if b in (11, 12, 13, 14) else b_uno(i, b) if b != 9 and b != 10 else b_dos(0, 20), "24b")
    # el último golpe, el del acento de la partitura
    for who, n in (("picc", 91), ("tuba", 31), ("tbn", 62), ("tbn2", 55), ("tenor", 59), ("marimba", 79), ("marimba2", 91)): s.note(who, 99 / 2, 1, n, .42, 112)
    s.note("bombo", 99 / 2, 1, 49, .8, 118); s.note("redob", 99 / 2, 1, 52, .3, 118); crash(99, 1, 116)
    return s


# ---- «La Avispa» ------------------------------------------------------------------------------------------------------------
# Las frases de la secuencia, a dos voces escritas juntas; el bajo camina en negras y el acorde cambia en cada compás: do séptima, fa
AVISPA = {
    "i1": "D4+F4:16 D4+F4:8 D4+F4:16 D4+F4:8 C4+E4:8 E4+G4:16 E4+G4:8 E4+G4:16 E4+G4:8 D4+F4:8", "i2": "G4+Bb4:8. F4+A4:2._16",
    "a1": "G4+Bb4:8. E4+G4:8 C4+E4:16 A3+C4:8 G4+Bb4:8. E4+G4:8 C4+E4:16 A3+C4:8", "a2": "F4+A4:8. D4+F4:8 Bb3+D4:16 A3+C4:2_8",
    "b1": "G4+Bb4:4. A4+C5:8 Bb4+D5:8 Bb4+D5:8 A4+C5:8 G4+Bb4:8", "b2": "A4+C5:1",
    "c1": "r:16 E4:8 G4:16 E4:8 C4:8 r:2", "c2": "r:8. F4:8. E4:8 D4:8 F4:8 E4:8 D4:8", "c4": "r:8t " + "F4:8t " * 9 + "r:4t",
    "d1": "C5:2. Db5:4", "d2": "D5:2_8 F5:8 E5:8 D5:8", "d3": "C5:1", "d4": "r:16 C5:8 C5:16 D5:8 C5:8 D5:8 C5:8 D5:8 C5:8", "d5": "r:4 F5:4 E5:4 D5:4",
    "remate": "r:16 E4+G4:8 G4+Bb4:16 E4+G4:8 D4+E4:8 C4:4. r:8",
}


def avispa():
    s = Band("la_avispa", 100, 52, 4, {5, 7, 9, 10, 0, 2, 4})
    C7, FA = (48, 52, 55, 58), (53, 57, 60)
    chord = lambda bar: C7 if bar % 2 == 0 else FA

    def groove(bar, k=1.0, brass=True, cym=True, fill=False, soft=False):
        ch = chord(bar); r = lambda p, key, v, d=.15: s.note("redob", bar, p, key, d, v * k, loose=.003)
        for i, n in enumerate((36, 43, 36, 43) if ch is C7 else (41, 36, 41, 36)): s.note("tuba", bar, i, n, .8, (104 if i % 2 == 0 else 92) * k)
        for i in range(4):                           # «chá-ca»: el acorde cae después del tiempo
            for p, d, v in ((.5, .16, 80), (.75, .2, 74)):
                for j, n in enumerate((ch[1], ch[2], ch[-1] if ch is C7 else 65)):
                    s.note("guitar", bar, i + p + j * .012, n + (12 if n < 55 else 0), d, (v - 3 * j) * k, loose=.003)
                    if brass: s.note(("tbn2", "tbn", "tenor")[j], bar, i + p, n, d, v * k)
                s.note("bell", bar, i + p, 56, .15, (72 if p == .5 else 52) * k)
            s.note("bombo", bar, i, 49 if i % 2 == 0 else 61, .5, (102 if i % 2 == 0 else 84) * k)
            if cym: s.note("platos", bar, i + .5, 83, .2, 66 * k)
            if fill and i >= 2: continue
            hit = 53 if soft else 50
            # el redoblante va con el cencerro —«tac, ca-tac»—, sin rellenar: así camina como cumbia y no corre
            r(i, hit, 50); r(i + .5, hit if soft else 52 if i % 2 else 50, 92); r(i + .75, hit, 64)
            if i == 3 and bar % 4 == 1 and not soft: r(3.25, 50, 44); r(3.875, 50, 60)
        for p, key, v in ((0, 63, 58), (.5, 62, 78), (1.5, 63, 74), (1.75, 64, 82), (2.5, 62, 78), (3.5, 63, 76), (3.75, 64, 84)):
            if not (fill and p >= 2): s.note("congas", bar, p, key, .2, v * k)
        if fill:
            for j in range(8): r(2 + j / 4, 52 if j in (0, 3, 6) else 50, 62 + 6 * j)
            for p, v in ((2, 84), (2.75, 92), (3.5, 104)): s.note("bombo", bar, p, 49, .5, v * k)

    def crash(bar, v=100, at=0): s.note("platos", bar, at, 72, 3, v); s.note("platos", bar, at, 70, 3, v - 12)
    def cast(bar, key, who):
        for w, k, up, vel in who:
            if w.startswith("marimba"): s.mallets(w, bar, AVISPA[key], vel, up, n=k or 2)
            else: s.sing(w, bar, AVISPA[key], vel, k, up, swell=(74, 127) if key in ("b2", "a2") else None)

    def riff(bar, tutti):                            # la frase de la avispa, cuatro vueltas
        for t in range(4):
            for j, key in enumerate(("a1", "a2")):
                b = bar + 2 * t + j; groove(b, 1.03 if tutti else .9 if t < 2 else 1, brass=tutti or t >= 2, cym=tutti or t >= 2, fill=t == 3 and j == 1)
                if not tutti and t < 2: cast(b, key, [("alto", 0, 0, 98), ("tenor", 1, 0, 90), ("marimba", 2, 0, 90)] + ([("clar", 0, 1, 74)] if t else []))
                else:
                    cast(b, key, [("tpt1", 0, 0, 106), ("tpt2", 1, 0, 96), ("alto", 0, 0, 86), ("tenor", 1, 0, 80), ("marimba", 2, 1, 84), ("marimba2", 2, 0, 80), ("clar", 0, 1, 80)] + ([("picc", 0, 2, 78)] if tutti else []))
                if key == "a2" and t % 2:            # en la nota larga contesta la marimba
                    for i, n in enumerate((69, 72, 77, 81, 77, 72)): s.note("marimba2", b, 2 + i / 4, n, .3, 76 + 2 * i); s.note("clar", b, 2 + i / 4, n, .22, 66 + 2 * i)

    def climb(bar, tutti):                           # la que sube, a cuatro vueltas; en lo largo, los bajos pasean
        for t in range(4):
            for j, key in enumerate(("b1", "b2")):
                b = bar + 2 * t + j; groove(b, 1.03 if tutti else 1, fill=t == 3 and j == 1)
                big = tutti or t >= 2
                cast(b, key, [("tpt1", 0, 0, 108), ("tpt2", 1, 0, 98), ("alto", 1, 0, 88), ("tenor", 1, -1, 84), ("marimba", 2, 0, 84)] + ([("clar", 0, 1, 84), ("marimba2", 2, 1, 78)] if big else []) + ([("picc", 0, 1, 80)] if tutti else []))
                if key == "b2" and t < 3:
                    for i, n in enumerate((53, 57, 60, 62, 60, 57)) if t % 2 == 0 else enumerate((65, 62, 60, 57, 55, 53)): s.note("tbn", b, 1 + i / 2, n, .4, 92 + i); s.note("tenor", b, 1 + i / 2, n, .4, 80 + i)

    # la entrada: la fanfarria a dos voces, sola; el redoblante y el bombo caen en el segundo compás
    big = [("tpt1", 0, 0, 112), ("tpt2", 1, 0, 100), ("alto", 0, 0, 88), ("tenor", 1, 0, 84), ("tbn", 0, -1, 92), ("clar", 0, 1, 82)]
    cast(0, "i1", big); cast(1, "i2", big)
    for p in (0, .25, .75, 1, 1.5, 2, 2.25, 2.75, 3, 3.5): s.note("redob", 0, p, 50, .15, 74 if p % 1 else 90)
    for p in (0, 1, 2, 3): s.note("bombo", 0, p, 49, .5, 92)
    for p, key, v in ((0, 49, 100), (.75, 49, 108), (1.25, 61, 84), (1.5, 73, 84), (2.25, 61, 88), (2.5, 73, 90), (2.75, 73, 92), (3, 61, 98), (3.25, 49, 104), (3.5, 49, 110)): s.note("bombo", 1, p, key, .5, v)
    s.roll(1, .75, 3.95, 40, 112); crash(1, 104, .75); s.note("tuba", 1, 0, 36, .6, 104); s.note("tuba", 1, .75, 41, 2.4, 104)
    crash(2, 96); riff(2, False)
    crash(10, 104); climb(10, False)
    # EL ZUMBIDO: los metales se callan; el clarinete y la flauta trinan la nota larga y la marimba sigue picando
    for i, key in enumerate(("d1", "d2", "d1", "d2", "d3", "d4", "d4", "d5")):
        b = 18 + i; groove(b, .78, brass=False, cym=False, soft=True, fill=i == 7)
        s.sing("clar", b, AVISPA[key], 88, 0, 0, trill=1); s.sing("flute", b, AVISPA[key], 82, 0, 1, trill=1)
        if i >= 4: s.sing("alto", b, AVISPA[key], 82, 1)
        for q in range(4):
            ch = [n + 12 for n in (chord(b)[1:] if chord(b) is C7 else chord(b))]
            for p, v in ((.5, 78), (.75, 70)): [s.note("marimba", b, q + p, n + (12 if n < 64 else 0), .24, v - 3 * j) for j, n in enumerate(ch[:2])]
            s.note("marimba2", b, q, ch[0], .3, 74)
    cast(25, "d5", [("tpt1", 0, 0, 96), ("tpt2", 1, 0, 88)])
    # EL PIQUETE: llaman los trombones, contestan saxos y marimba, y la avispa pica nueve veces
    for t in range(2):
        for j, key in enumerate(("c1", "c2", "c1", "c4")):
            b = 26 + 4 * t + j; sting = key == "c4"
            groove(b, .95, brass=False, cym=not sting, fill=False)
            if key == "c1": cast(b, key, [("tbn", 0, 0, 108), ("tenor", 0, 0, 94), ("tbn2", 0, -1, 92)])
            elif key == "c2": cast(b, key, [("alto", 0, 0, 98), ("clar", 0, 1, 88), ("marimba", 1, 1, 92), ("marimba2", 1, 0, 84)] + ([("tpt2", 0, 0, 92)] if t else []))
            else:
                for i in range(9):
                    at, v = (i + 1) / 3, 84 + 4 * i
                    for who, n in (("tpt1", 77), ("tpt2", 72), ("alto", 69), ("clar", 77), ("picc", 89), ("tbn", 65), ("marimba", 77), ("marimba2", 65)): s.note(who, b, at, n, .2, v, loose=.003)
                    s.note("redob", b, at, 52, .15, v)
                s.note("bombo", b, 3.33, 49, .5, 108); s.roll(b, 3.33, 3.95, 60, 104)
    crash(34, 110); riff(34, True)
    crash(42, 110); climb(42, True)
    # el final: la fanfarria otra vez y los dos golpes de la banda
    groove(50, 1.0, brass=False); cast(50, "i1", big + [("picc", 0, 2, 82), ("marimba", 2, 1, 84)])
    for at, d, top in ((0, .5, False), (.75, .7, True), (2, 1.9, True)):
        for who, n in (("tpt1", 81 if at == 2 else 72 if top else 70), ("tpt2", 72 if at == 2 else 69 if top else 67), ("alto", 69 if top else 67), ("tenor", 60 if top else 58), ("tbn", 57 if top else 58), ("tbn2", 53 if top else 52), ("clar", 77 if top else 76), ("picc", 89 if top else 88), ("marimba", 77 if top else 76), ("marimba2", 69 if top else 67), ("tuba", 29 if at == 2 else 41 if top else 36)):
            s.note(who, 51, at, n, d, 112, scoop=at == 2 and who in WIND, fall=at == 2 and who.startswith("tpt"))
        s.note("bombo", 51, at, 49, .8, 116); s.note("redob", 51, at, 52, .3, 116)
    crash(51, 100, .75); crash(51, 118, 2)
    return s


SCORES = {"el_torito": torito, "la_avispa": avispa}
