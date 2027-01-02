"""LA CIMARRONA — «El Torito» y «La Avispa», escritas nota por nota para la banda del pueblo con marimba; y «Sopa de Caracol», para la orquesta entera.

Se graban con `orquesta.py` (`pnpm audio:orchestra el_torito,la_avispa,sopa_de_caracol`), con sus mismos instrumentos y su misma sala. Aquí están los PAPELES:

* «El Torito» es la partitura popular guanacasteca para piano (sol mayor, 2/4), copiada compás por compás: `MANO` es la mano derecha y `BAJO` la
  izquierda. La partitura escribe en dos lo que la marimba toca en seis; en una grabación vieja de marimba se midió dónde cae de verdad cada
  figura (`PASO`), y así la toca la banda. La primera nota larga es de la trompeta: la anacrusa, que arranca sola, y la blanca del compás 17.
* «La Avispa» sale de una secuencia MIDI, con su tempo y su paso de cumbia, un semitono abajo (fa mayor, que es donde soplan cómodos los metales).
* «Sopa de Caracol» también: la punta hondureña con su tempo, su bajo, su tumbao de piano y la llamada de sus metales; lo que se canta lo llevan la
  marimba, los saxos, los trombones y las trompetas, por turnos.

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


# ---- «Sopa de Caracol» --------------------------------------------------------------------------------------------------------
# La secuencia, con las voces de cada sección escritas juntas. Los compases pares van en mi bemol y los nones en si bemol séptima; cada frase entra en el tercer tiempo
# y termina en el compás que sigue. `m`: la llamada de los metales; `c`: el coro; `r`: lo que le contestan; `v`: la estrofa
_LA, _LB = "G4+Bb4:16 G4+Bb4:8 G4+Bb4:16 Ab4+C5:8 G4+Bb4:8", "D4+Bb4:16 D4+Bb4:8 D4+Bb4:16 Eb4+C5:8 D4+Bb4:8"
_CORO, _EA, _EB = " ".join(["Bb4+Eb5+G5:8"] * 4), "G4+Bb4:16 G4+Bb4:8 G4+Bb4:16 Ab4+C5:8 Ab4+C5:16 G4+Bb4:16", "F4+Bb4:16 F4+Bb4:8 F4+Bb4:16 Ab4+C5:8 Ab4+C5:16 F4+Bb4:16"
SOPA = {
    "m0": "r:2 " + _LA, "m1": "Bb4+D5:8 D5+F5:8 r:4 " + _LB, "m2": "G4+Eb5:8 Bb4+G5:8 r:4 " + _LA, "m4": "G4+Eb5:8 Bb4+G5:8 r:2.",
    "m9": "r:2 D4+Bb4:16 D4+Bb4:8 D4+Bb4:8 Eb4+C5:16 Ab4+D5:8",
    "c1": "r:2 " + _CORO, "c2": "Bb4+D5+F5:8 Bb4+D5+F5:8 r:4 D4+F4+Bb4:16 D4+F4+Bb4:8 D4+F4+Bb4:16 D4+F4+Bb4:8. G4+Bb4+Eb5:16",
    "c3": "r:16 G4+Bb4+Eb5:8 Eb4+Ab4+C5:16 Eb4+G4+Bb4:4 " + _CORO, "c4": "Bb4+D5+F5:8. Bb4+D5+F5:16_8. r:16 D4+F4+Bb4:8 D4+F4+Bb4:4 D4+F4+Bb4:16 G4+Bb4+Eb5:16",
    "c5": "G4+Bb4+Eb5:8 r:4. " + _CORO, "c9": "r:16 G4+Bb4+Eb5:8 G4+Bb4+Eb5:16 G4+Bb4+Eb5:8. r:16 r:2",
    "r2": "r:2 D4+F4+Bb4:8 F4+Bb4+D5:8 D4+F4+Bb4:8 F4+Bb4+D5:8", "r3": "G4+Bb4+Eb5:16 G4+Bb4+Eb5:8 G4+Bb4+Eb5:8 r:8. r:2",
    "v1": "r:2 " + _EA, "v2": "r:16 F4+Bb4:8 F4+Ab4:16_8 r:8 " + _EB, "v3": "r:16 G4+Bb4:8 Eb4+G4:16_8 r:8 " + _EA,
    "v5": "r:16 G4+Bb4:8 Eb4+G4:16_8 r:8 G4+Bb4:16 G4+Bb4:8 G4+Bb4:8 Ab4+C5:16 G4+Bb4:8", "v6": "F4+D5:4 r:4 F4+Bb4:16 F4+Bb4:8 F4+Bb4:8 Ab4+C5:16 Ab4+D5:8",
}


def sopa():
    s = Band("sopa_de_caracol", 127, 61, 4, {3, 5, 7, 8, 10, 0, 2})
    # los golpes de la banda entera: el acorde abierto de arriba abajo, en mi bemol y en si bemol séptima
    GOLPE = {"tpt1": (70, 70), "tpt2": (67, 65), "alto": (63, 62), "clar": (75, 74), "tenor": (58, 56), "tbn": (55, 53), "tbn2": (51, 50)}

    def groove(bar, k=1.0, bass=True, piano=True, full=False, fill=False, upto=4):
        """La base de la punta: el bombo y el cencerro en los cuatro tiempos, el tambor que empuja («..ta ta, tum») y el tumbao del piano."""
        mi = bar % 2 == 0; n = lambda who, at, key, d, v, **o: at < upto and s.note(who, bar, at, key, d, v * k, **o)
        if bass:
            for at, p, d, v in zip((0, .75, 2, 2.5, 3, 3.5), (39, 39, 39, 43, 46, 43) if mi else (46, 46, 46, 50, 53, 50), (.5, .46, .44, .4, .52, .36), (108, 100, 106, 96, 102, 92)): n("ebass", at, p, d, v)
        if piano:
            lo, mid = (63, 67) if mi else (62, 65)
            for h in (0, 2):
                for at, ps, v in ((0, (lo,), 66), (.25, (mid,), 60), (.5, (60, 72), 86), (1, (lo,), 64), (1.25, (mid,), 60), (1.5, (58, 70), 88)):
                    for p in ps: n("piano", h + at, p, .22, v, loose=.003)
            for p in (58, 70): n("piano", 3.75, p, .2, 76)
        ch = (67, 70, 75) if mi else (65, 68, 74)
        for q in range(4):
            n("kit", q, 36, .4, 98 if q % 2 == 0 else 88); n("bell", q, 56, .2, 74 if q % 2 == 0 else 64)
            for at, key, d, v in ((0, 74, .4, 90), (.5, 73, .15, 62), (.75, 73, .15, 74)): n("guiro", q + at, key, d, v)
            for j, p in enumerate(ch): n("guitar", q + .5 + j * .012, p, .16, 66 - 4 * j, loose=.003)      # el rasgueo seco de la guitarra, a contratiempo
            if full:
                for at, v in ((0, 52), (.25, 34), (.5, 64), (.75, 40)): n("shakers", q + at, 70, .15, v, loose=.003)
        for h in (0, 2):
            # el tambor garífuna: dos abajo y el que contesta arriba; la caja lo sigue de cerca
            for at, key, v in ((.75, 64, 92), (1, 64, 104), (1.5, 63, 98), (1.5, 62, 70), (.25, 62, 40), (1.75, 62, 46)):
                if not (fill and h + at >= 2): n("congas", h + at, key, .25, v)
            for at, v in ((.75, 46), (1, 74), (1.5, 62)):
                if not (fill and h + at >= 2): n("kit", h + at, 38 if full else 37, .2, v if full else v + 8)
        if fill:                                     # el repique que avisa
            for i, key in enumerate((66, 66, 65, 66, 65, 65, 66, 65)): n("timbal", 2 + i / 4, key, .2, 70 + 7 * i)
            for i in range(10): n("cymbal", 2.4 + i / 6.3, 49 if i % 2 else 57, .3, 18 + 5 * i, loose=.002)

    def crash(bar, v=100, at=0): s.note("cymbal", bar, at, 49, 3, v)
    def cast(bar, key, who, gate=None):
        for w, k, up, vel in who:
            if w.startswith("marimba"): s.mallets(w, bar, SOPA[key], vel, up, n=k or 2)
            else: s.sing(w, bar, SOPA[key], vel, k, up, gate=gate)
    def hit(bar, at, d, v, high=False, long=False):
        i = bar % 2
        for who, ps in GOLPE.items(): s.note(who, bar, at, ps[i] + (12 if high and who in ("tpt1", "tpt2", "alto", "clar") else 0), d, v - (0 if who.startswith("tpt") else 8), scoop=long and who in WIND, fall=long and who.startswith("tpt"))
        for who, ps in (("marimba", (70, 75, 79) if i == 0 else (70, 74, 77)), ("marimba2", (63, 67) if i == 0 else (62, 65))):
            for p in ps: s.note(who, bar, at, p + (12 if high and who == "marimba" else 0), max(d, .3), v - 16)
        if high: s.note("picc", bar, at, 94 if i == 0 else 89, d, v - 26)

    def call(bar, k, big):
        """La llamada de los metales, ocho compases, y los golpes que la cierran."""
        brass = [("tpt1", 0, 0, 108), ("tpt2", 1, 0, 98), ("tbn", 0, -1, 100), ("tenor", 1, 0, 88), ("alto", 0, 0, 88)] + ([("clar", 0, 1, 84), ("picc", 0, 1, 80), ("marimba", 2, 0, 88), ("marimba2", 2, 1, 80)] if big else [("marimba2", 2, 0, 78)])
        for i, key in enumerate(("m0", "m1", "m2", "m1", "m4")): cast(bar + i, key, brass, gate=.66)
        for b, ats in ((4, (2, 3)), (5, (0, .25, .75, 2, 3)), (6, (0, .25, .75, 2, 3)), (7, (0, .25, .75, 2, 3) if not big else (0, .25, .75))):
            for at in ats: hit(bar + b, at, .2 if at in (0, .25) else .36, (100 if b < 6 else 108) + 2 * (b - 4), high=b == 6 and at >= 2 or b == 7)
        for b in range(1 if not big else 0, 8): groove(bar + b, k, full=big, fill=b == 7 and not big, upto=2 if b == 7 and big else 4)

    def chorus(bar, lead, answer, k, full, tail=True, first="c1"):
        """El coro: la misma frase dos veces; en medio de cada una contestan los metales."""
        for i, key in enumerate((first, "c2", "c3", "c4", "c1", "c2", "c3", "c4")):
            b = bar + i; groove(b, k * (1 + .012 * i), full=full, fill=i == 7)
            cast(b, key, lead(i) if callable(lead) else lead)
            if key in ("c2", "c4"): cast(b, "r2", answer, gate=.6); cast(b + 1, "r3", answer, gate=.62)
        if tail: cast(bar + 8, "c9", lead(7) if callable(lead) else lead)

    def verse(bar, lead, rise, k, full=False):
        """La estrofa: cuatro frases iguales y las dos que suben al coro."""
        for i, key in enumerate(("v1", "v2", "v3", "v2", "v5", "v6")):
            b = bar + i; groove(b, k * (1 + .02 * i), full=full or i >= 4, fill=i == 5)
            cast(b, key, lead if i < 4 else rise)
            if 1 <= i < 5:                           # la marimba contesta en el hueco
                for j, p in enumerate((79, 75, 70) if b % 2 == 0 else (77, 74, 68)): s.note("marimba", b, 1.25 + j / 4, p, .24, 84 - 3 * j, loose=.003); s.note("marimba2", b, 1.25 + j / 4, p - 12, .24, 72, loose=.003)

    # LA ENTRADA: el tambor solo medio compás y encima la llamada de los metales
    for at, key, v in ((0, 64, 96), (.25, 62, 52), (.75, 64, 92), (1, 64, 106), (1.5, 63, 102), (2.75, 64, 84), (3, 64, 98), (3.5, 63, 96)): s.note("congas", 0, at, key, .25, v)
    for at, v in ((0, 92), (1, 84), (2, 96), (3, 90)): s.note("kit", 0, at, 36, .4, v); s.note("bell", 0, at, 56, .2, v - 22)
    for i, key in enumerate((66, 65, 66, 65)): s.note("timbal", 0, 1 + i / 4, key, .2, 72 + 9 * i)
    call(0, .96, False); crash(1, 92)
    for at, d in ((0, .24), (1, .5)): hit(8, at, d, 116, high=True); s.note("timbal", 8, at, 66, .3, 104)
    crash(8, 104, 1)
    # el coro lo canta primero la marimba; la segunda vuelta la visten el clarinete y el alto
    chorus(8, lambda i: [("marimba", 2, 0, 102), ("marimba2", 1, 1, 84)] + ([("clar", 0, 0, 78), ("alto", 1, 0, 74)] if i >= 4 else []), [("tbn", 0, -1, 92), ("tenor", 1, 0, 82), ("tpt2", 0, 0, 74)], .86, False)
    # la estrofa es de los saxos; al subir entran trompetas y trombones
    verse(16, [("alto", 0, 0, 102), ("tenor", 1, 0, 94), ("clar", 0, 1, 72)], [("tpt1", 0, 0, 104), ("tpt2", 1, 0, 94), ("alto", 0, 0, 88), ("tenor", 1, 0, 82), ("tbn", 0, -1, 92)], .88)
    hit(22, 1, .5, 112, high=True); crash(22, 104, 1)
    chorus(22, [("tpt1", 0, 0, 108), ("tpt2", 1, 0, 98), ("alto", 2, 0, 84), ("clar", 0, 0, 78), ("marimba", 2, 0, 86), ("marimba2", 1, 1, 80)], [("tbn", 0, -1, 102), ("tbn2", 1, -1, 92), ("tenor", 1, 0, 88)], 1.0, True, first="c5")
    # A MOVERLA: se callan los metales y quedan el tambor, las palmas y la marimba con el tumbao; el bajo vuelve a la mitad
    for i in range(8):
        b, mi = 30 + i, i % 2 == 0; lo, mid = (75, 79) if mi else (74, 77)
        groove(b, .84 + .02 * i, bass=i >= 4, piano=i >= 4, full=True, fill=i == 7)
        for h in (0, 2):
            for at, ps, v in ((0, (lo,), 84), (.25, (mid,), 76), (.5, (72, 84), 100), (1, (lo,), 82), (1.25, (mid,), 76), (1.5, (70, 82), 102)):
                for p in ps: s.note("marimba", b, h + at, p, .24, v, loose=.003)
            if i >= 2:
                for at, p in ((.5, 60), (.75, 63 if mi else 62), (1.5, 58), (1.75, 67 if mi else 65)): s.note("marimba2", b, h + at, p + 12, .24, 80, loose=.003)
        for p in (70, 82): s.note("marimba", b, 3.75, p, .2, 88)
        if i < 4:                                    # el tambor primero, que conversa con quien baila
            for j, c in enumerate(("x.ox.xo.x.ox.xox", "x.xo.xo.xxo.oxo.", "xoxo.xo.x.ox.xox", "xxoxxoxxoxxoxoxo")[i]):
                if c != ".": s.note("congas", b, j / 4, 62 if c == "x" else 63, .2, (84 if c == "x" else 98) + (8 if j % 4 == 0 else 0))
        for at in (1, 3): s.note("claps", b, at, 39, .2, 92); s.note("claps", b, at + .02, 39, .2, 66)
        if i >= 4:                                   # el clarinete y la flauta repican el coro arriba; los trombones van entrando
            cast(b, f"c{i - 3}", [("clar", 0, 0, 84), ("flute", 0, 1, 78)])
            if not mi: cast(b, "r2", [("tbn", 0, -1, 84 + 4 * i), ("tenor", 1, 0, 76 + 3 * i)], gate=.6)
            elif i == 6: cast(b, "r3", [("tbn", 0, -1, 100), ("tenor", 1, 0, 92)], gate=.62)
    cast(38, "c9", [("clar", 0, 0, 86), ("flute", 0, 1, 80)]); cast(38, "r3", [("tbn", 0, -1, 104), ("tenor", 1, 0, 94)], gate=.62); crash(38, 92)
    # la segunda estrofa baja a los trombones; suben todos
    verse(38, [("tbn", 0, -1, 108), ("tbn2", 1, -1, 96), ("tenor", 0, -1, 92), ("flute", 0, 1, 74)], [("tpt1", 0, 0, 108), ("tpt2", 1, 0, 98), ("alto", 0, 0, 92), ("tenor", 1, 0, 86), ("tbn", 0, -1, 98), ("clar", 0, 1, 82), ("picc", 0, 1, 76)], .94, True)
    hit(44, 1, .5, 116, high=True); crash(44, 110, 1)
    chorus(44, [("tpt1", 0, 0, 112), ("tpt2", 1, 0, 102), ("alto", 2, 0, 90), ("clar", 0, 1, 84), ("picc", 0, 1, 80), ("marimba", 2, 1, 84), ("marimba2", 2, 0, 82)], [("tbn", 0, -1, 106), ("tbn2", 1, -1, 96), ("tenor", 1, 0, 90)], 1.04, True, tail=False, first="c5")
    # EL FINAL: la llamada otra vez, con todos, la corridita que sube y los dos golpes
    for who, p in (("tbn", 55), ("tenor", 58), ("clar", 75), ("marimba", 75)): s.note(who, 52, 0, p, .3, 100)
    crash(52, 104); call(52, 1.06, True)
    cast(59, "m9", [("tpt1", 0, 0, 112), ("tpt2", 1, 0, 102), ("alto", 0, 0, 92), ("tenor", 1, 0, 90), ("tbn", 0, -1, 104), ("clar", 0, 1, 88), ("picc", 0, 1, 84), ("marimba", 2, 1, 90), ("marimba2", 2, 0, 88)], gate=.7)
    for at, p, v in ((2, 46, 100), (2.25, 46, 96), (2.75, 46, 102), (3.25, 48, 102), (3.5, 50, 106)):
        s.note("ebass", 59, at, p, .3, v); s.note("kit", 59, at, 36, .3, v); s.note("timbal", 59, at, 66, .2, v); s.note("congas", 59, at, 63, .2, v - 8)
    for at, d, v in ((0, .34, 114), (1, .9, 120)):
        hit(60, at, d, v, high=True, long=at == 1); s.note("ebass", 60, at, 51 if at == 0 else 39, d, v - 4)
        s.note("kit", 60, at, 36, .5, v); s.note("kit", 60, at, 38, .3, v); s.note("timbal", 60, at, 66, .3, v - 6); s.note("congas", 60, at, 64, .3, v - 8)
        for p in (51, 58, 63, 67, 70, 75): s.note("piano", 60, at, p, d, v - 22)
    crash(60, 120, 1); s.note("cymbal", 60, 1, 57, 3, 104)
    return s


# ---- «La Pollera Colorá» ------------------------------------------------------------------------------------------------------
# La secuencia, bajada un tono a si bemol —el de la partitura—, y de la partitura sus secciones A, B y C. Allá va en compás partido: cada negra de aquí es
# una blanca de allá, y cada compás de aquí son dos. `a`: el clarinete de la entrada (`m`, como lo toca la secuencia, a contratiempo); `v`: la estrofa, a
# dos voces; `g`: el piano que la acompaña, que aquí lo llevan las marimbas; `b`: el tema de los trombones; `c`: el coro y `k`, lo que le contesta el clarinete
POLLERA = {
    "a0": "r:2 r:16 Bb4:16 D5:16 F5:16 Bb5:16 A5:16 G5:16 F5:16", "a1": "C6:8. A5:16 Bb5:16 A5:16 G5:16 F5:16 D5:16 Bb4:16 D5:16 F5:16 Bb5:16 A5:16 G5:16 F5:16",
    "a9": "C6:8. A5:16 Bb5:16 A5:16 G5:16 F5:16 D5:4 r:4",
    "m1": "G5:16 F5:16 C6:8. A5:8 F5:8 Eb5:16 D5:16 Bb4:16 D5:16 F5:16 Bb5:16 A5:16", "m2": "G5:16 F5:16 C6:8. A5:8 Bb5:8 C6:16 Bb5:16 Bb4:16 D5:16 F5:16 Bb5:16 A5:16",
    "m9": "G5:16 F5:16 C6:8. A5:8 Bb5:8 C6:16 Bb5:8 r:4",
    "st": "r:8. A4+C5+F5:16 A4+C5+F5:16 A4+C5+F5:16 A4+C5+F5:8 r:8. Bb4+D5+F5:16 Bb4+D5+F5:16 Bb4+D5+F5:16 Bb4+D5+F5:8",
    "v0": "r:2. Bb4+D5:16 Bb4+D5:16 D5+F5:16 D5+F5:16",
    "v1": "D5+F5:16 D5+F5:16 Eb5+G5:8. C5+Eb5:8 A4+C5:8 Bb4+D5:8 r:16 F4+Bb4:16 F4+Bb4:16 Bb4+D5:16 Bb4+D5:16",
    "v2": "Bb4+D5:16 Bb4+D5:16 C5+Eb5:8. F4+C5:8 F4+A4:8 F4+Bb4:8 r:16 Bb4+D5:16 Bb4+D5:16 D5+F5:16 D5+F5:16",
    "v3": "Bb4+D5:16 D5+F5:16 Eb5+G5:8. C5+Eb5:8 A4+C5:8 Bb4+D5:8 r:16 F4+Bb4:16 F4+Bb4:16 Bb4+D5:16 Bb4+D5:16",
    "v4": "F4+Bb4:16 Bb4+D5:16 C5+Eb5:8. F4+C5:8 F4+A4:8 F4+Bb4:8 r:16 Bb4+D5+F5:16 Bb4+D5+F5:16 Bb4+D5+F5:8",
    "g1": "Ab5:8 A5:16 C5:16 Eb5:16 G5:8 C5+Eb5:8 Bb5:8 D5:16 F5:16 A5:8 D5:16", "g2": "F5:16 Bb5:16 A5:16 C5:16 Eb5:16 G5:8 C5+Eb5:8 G5:8 Bb4:16 D5:16 G5:16 F5:16 F#5:16",
    "g3": "G5:16 Ab5:16 A5:16 C5:16 F5:16 G5:8 C5+F5:8 Bb5:8 D5:16 F5:16 Bb5:16 A5:16 D5:16", "g4": "F5:16 Bb5:16 A5:16 C5:16 Eb5:16 G5:8 A5:8 Bb5:16 r:8 Bb4+D5:16 Bb4+D5:16 D5+F5:8",
    "s1": "r:2. A4+C5:8 Bb4+D5:8", "s2": "C5+Eb5:8 D5+F5:8 D5+F5:8 Eb5+G5:8 F5+A5:8 D5+F5+Bb5:8 r:4",
    "b0": "r:2. D5:8 F5:8", "b1": "C5:4 Eb5:8 G5:8 C5:8. Eb5:16 G5:8 F5:16 D5:16", "b2": "Bb4:4 D5:8 F5:8 Bb4:4 D5:8 F5:8", "b4": "Bb4:4 F4:4 r:2",
    "h1": "F4+A4:8 r:16 Eb4:16 F4+A4:4 F4+A4:8 r:16 Eb4:16 F4+A4:4", "h2": "D4+F4:8 r:16 D4:16 D4+F4:4 D4+F4:8 r:16 D4:16 D4+F4:4",
    "c0": "r:4 Bb5:4_16 Bb5:8 A5:16 C6:8 F5:16 F5:16", "c1": "G5:8 C5:8 r:4_16 F5:8 F5:16 G5:8 F5:16 Eb5:16", "c2": "F5:8 Bb4:8 r:4_16 D5:8 F5:16 A5:8 G5:16 F5:16",
    "c3": "G5:8 C5:8 r:4_16 F5:8 F5:16 G5:16 G5:16 F5:16 Eb5:16", "c9": "F5:8 Bb4:8 r:2.",
    "k1": "r:8 C5:16 Eb5:16 G5:16 Eb5:16 C5:4. r:4", "k2": "r:8 Bb4:16 D5:16 F5:16 D5:16 Bb4:4. r:4",
    "y1": "r:4. F5+A5:8 A4+C5:4. r:8", "y2": "r:4. D5+F5:8 F4+Bb4:4. r:8",
}


def pollera():
    s = Band("la_pollera_colora", 105, 56, 4, {10, 0, 2, 3, 5, 7, 9})
    FA = dict(bass=(36, 29), walk=(29, 36, 41), piano=(53, 60, 63, 69, 72), guitar=(69, 72, 75), low=(45, 51), mid=(57, 63))       # fa séptima
    SI = dict(bass=(34, 29), walk=(29, 34, 41), piano=(53, 58, 62, 70, 74), guitar=(70, 74, 77), low=(46, 50), mid=(58, 62))       # si bemol

    def groove(bar, ch, k=1.0, bass=1, piano=True, guitar=True, full=False, ride=False, fill=False, upto=4):
        """La base de la cumbia, un acorde por cada dos tiempos (`ch`): el bombo a contratiempo, la guacharaca «chiqui-chá», el llamador y el bajo que se adelanta."""
        n = lambda who, at, key, d, v, **o: at < upto and s.note(who, bar, at, key, d, v * k, **o)
        for h, C in zip((0, 2), ch):
            for at, p, d, v in (((0, C["bass"][0], .55, 106), (1.5, C["bass"][1], .42, 98)) if bass == 1 else ((0, C["walk"][0], .42, 104), (.5, C["walk"][1], .8, 100), (1.5, C["walk"][2], .4, 94)) if bass else ()): n("ebass", h + at, p, d, v)
            if piano:
                for p in C["piano"]: n("piano", h + 1, p, .24, 78, loose=.003)
            for q in (0, 1):
                n("kit", h + q + .5, 36, .4, 100); n("kit", h + q, 36, .3, 66)
                for at, key, v in ((0, 73, 70), (.25, 73, 58), (.5, 74, 90)): n("guiro", h + q + at, key, .2 if key == 73 else .4, v)
                for at, v in ((.25, 50), (.5, 74)): n("bell", h + q + at, 56, .2, v)
                if guitar:
                    for j, p in enumerate(C["guitar"]): n("guitar", h + q + .5 + j * .012, p, .18, 68 - 4 * j, loose=.003)
                if full:
                    for at, v in ((0, 40), (.25, 34), (.5, 66), (.75, 38)): n("shakers", h + q + at, 70, .15, v, loose=.003)
                if fill and h + q >= 2: continue
                # la batería: el plato de la estrofa marca los tiempos; en lo demás, el contratiempo cerrado y la caja con el canto
                if ride: n("kit", h + q, 53, .3, 62); n("kit", h + q + .5, 51, .3, 46)
                else: n("kit", h + q, 42, .2, 50); n("kit", h + q + .5, 42, .2, 72); n("kit", h + q + .75, 42, .2, 38)
            if not (fill and h == 2):
                n("kit", h + 1, 38 if full else 37, .2, 84 if full else 78)
                for at, key, v in ((0, 62, 58), (.5, 63, 82), (1, 62, 54), (1.25, 64, 80), (1.5, 64, 96)): n("congas", h + at, key, .25, v)
        if fill:                                     # el repique que avisa: de la caja a los toms
            for i, key in enumerate((38, 38, 48, 48, 47, 45, 43, 43)): n("kit", 2 + i / 4, key, .2, 72 + 6 * i)
            for i, key in enumerate((63, 63, 64, 63, 62, 63, 64, 64)): n("congas", 2 + i / 4, key, .2, 70 + 4 * i)

    def crash(bar, v=100, at=0): s.note("cymbal", bar, at, 49, 3, v)
    def cast(bar, key, who, gate=None, swell=None):
        for w, k, up, vel in who:
            if w.startswith("marimba"): s.mallets(w, bar, POLLERA[key], vel, up, n=k or 2)
            else: s.sing(w, bar, POLLERA[key], vel, k, up, gate=gate, swell=swell)
    def hit(bar, at, C, d, v, high=False):
        """La banda entera en un golpe, el acorde abierto de arriba abajo."""
        fa = C is FA
        for who, p in (("tpt1", 77), ("tpt2", 72 if fa else 74), ("alto", 69 if fa else 70), ("clar", 81 if fa else 82), ("tenor", 63 if fa else 65), ("tbn", 57 if fa else 58), ("tbn2", 51 if fa else 50)):
            s.note(who, bar, at, p + (12 if high and who == "clar" and p + 12 < 90 else 0), d, v - (0 if who.startswith("tpt") else 8), fall=high and d > .7 and who.startswith("tpt"))
        for p in ((77, 81) if fa else (77, 82)): s.note("marimba", bar, at, p, max(d, .3), v - 16)
        for p in C["piano"]: s.note("piano", bar, at, p, d, v - 24)
        for who, key in (("kit", 36), ("kit", 38), ("congas", 64), ("timbal", 66)): s.note(who, bar, at, key, .3, v - 8)
    HALF, EVEN, ODD = (FA, SI), (FA, FA), (SI, SI)
    STAB = lambda v: [("tpt1", 0, 0, v), ("tpt2", 1, 0, v - 10), ("alto", 2, 0, v - 16), ("tbn", 0, -1, v - 6), ("tbn2", 1, -1, v - 14), ("tenor", 2, -1, v - 14)]

    def verse(bar, lead, gua, k, full, last):
        """La estrofa, cuatro compases: la melodía a dos voces y las marimbas con el piano de la secuencia."""
        for i, (v, g) in enumerate((("v1", "g1"), ("v2", "g2"), ("v3", "g3"), ("v4" if last else "v2", "g4" if last else "g2"))):
            b = bar + i; groove(b, HALF, k * (1 + .015 * i), bass=2, piano=False, guitar=True, full=full, ride=True, upto=3 if last and i == 3 else 4)
            cast(b, v, lead, gate=.8); cast(b, g, gua)
        if last:
            for at, d, v in ((3, .2, 104), (3.25, .2, 104), (3.5, .42, 114)): hit(bar + 3, at, SI, d, v * k); s.note("ebass", bar + 3, at, 34, d, 108)

    def rise(bar, k, high):
        """La subida: la banda se calla, el tambor sigue y todos suben de a dos hasta el si bemol."""
        groove(bar, (SI, SI), k * .9, bass=1, piano=False, guitar=False); crash(bar, 90 * k)
        for p in (58, 62, 65, 70): s.note("accordion", bar, .5, p, 2.2, 74, swell=(100, 50)); s.note("piano", bar, .5, p, 2, 70)
        who = lambda v: [("tpt1", 0, 0, v), ("tpt2", 1, 0, v - 10), ("alto", 0, 0, v - 12), ("tenor", 1, 0, v - 14), ("tbn", 0, -1, v - 4), ("tbn2", 1, -1, v - 12), ("clar", 0, 1 if high else 0, v - 16), ("marimba", 2, 0, v - 14), ("marimba2", 2, 0, v - 20), ("accordion", 0, 0, v - 20)]
        cast(bar, "s1", who(88 * k), gate=.72); cast(bar + 1, "s2", who(104 * k), gate=.72)
        for i, p in enumerate((36, 34, 29, 31, 33, 34)): s.note("ebass", bar + 1, i * .5, p, .36, 96 + 4 * i)
        for i in range(6):
            s.note("kit", bar + 1, i * .5, 36, .3, 92 + 4 * i); s.note("kit", bar + 1, i * .5, 38, .2, 70 + 7 * i); s.note("congas", bar + 1, i * .5, 63 if i % 2 else 64, .2, 84 + 5 * i); s.note("timbal", bar + 1, i * .5, 65, .2, 66 + 6 * i)
            for at, key, v in ((0, 73, 70), (.25, 73, 58)): s.note("guiro", bar + 1, i * .5 + at, key, .2, v)
        crash(bar + 1, 104 * k, 2.5)
        for i, key in enumerate((48, 47, 45, 43)): s.note("kit", bar + 1, 3 + i / 4, key, .2, 88 + 7 * i)

    # LA ENTRADA: la guacharaca y el tambor, la banda entera en dos golpes y el clarinete que arranca
    for b in (0, 1): groove(b, HALF, .84 + .08 * b, bass=0, piano=False, guitar=False, upto=2 if b else 4)
    hit(1, 2, FA, .3, 108); s.note("ebass", 1, 2, 29, .4, 104); crash(1, 92, 2)
    for i, key in enumerate((48, 48, 47, 45, 43, 43)): s.note("kit", 1, 2.5 + i / 4, key, .2, 70 + 5 * i)
    cast(1, "a0", [("clar", 0, 0, 108)])
    # el clarinete con la pura base; la segunda vuelta lo dobla la marimba y los metales contestan
    for i in range(8):
        b, two = 2 + i, i >= 4; groove(b, HALF, .84 + .02 * i, full=two, fill=i == 3)
        cast(b, "a9" if i == 7 else "a1", [("clar", 0, 0, 110)] + ([("marimba", 1, 0, 92), ("alto", 0, -1, 74)] if two else []))
        if two: cast(b, "st", STAB(86 + 2 * i), gate=.62)
        elif i % 2:                                  # el acordeón sostiene debajo
            for p in (57, 60, 63): s.note("accordion", b, 0, p, 1.8, 60)
            for p in (58, 62, 65): s.note("accordion", b, 2, p, 1.8, 60)
    crash(2, 96); crash(6, 100)
    # LA ESTROFA: primero los saxos, después las trompetas
    G = [("marimba", 2, 0, 88), ("marimba2", 2, -1, 78)]
    cast(9, "v0", [("alto", 0, 0, 98), ("tenor", 1, 0, 90)], gate=.8)
    verse(10, [("alto", 0, 0, 104), ("tenor", 1, 0, 96)], G, .9, False, False)
    verse(14, [("tpt1", 0, 0, 106), ("tpt2", 1, 0, 96), ("tenor", 1, -1, 78)], G, .96, True, True); crash(14, 98)
    rise(18, .96, False)
    # EL TEMA DE LOS TROMBONES, con los demás picando arriba y el clarinete metiéndose en los huecos
    low = [("tbn", 0, -1, 110), ("tbn2", 0, -1, 92), ("tenor", 0, -1, 94)]
    cast(19, "b0", low)
    for i, key in enumerate(("b1", "b2", "b1", "b4")):
        b = 20 + i; ch = EVEN if i % 2 == 0 else ODD; groove(b, ch, .94, bass=2, full=True, fill=i == 3)
        cast(b, key, low); cast(b, "h1" if i % 2 == 0 else "h2", [("tpt1", 0, 0, 78), ("tpt2", 1, 0, 72), ("alto", 0, 0, 70), ("marimba2", 2, 0, 76)], gate=.6)
        if i == 1: s.sing("clar", b, "r:2 D5:16 Bb4:16 D5:16 F5:16 Bb5:16 A5:16 G5:16 F5:16", 88)
        if i == 2: s.sing("clar", b, "r:4. G5:16 A5:16 C6:4 r:4", 84)
    crash(20, 98)
    # EL CORO: el acordeón con el alto y el clarinete que le contesta; la segunda vuelta la gritan las trompetas
    cast(23, "c0", [("accordion", 0, 0, 104), ("alto", 0, -1, 90)])
    for i, key in enumerate(("c1", "c2", "c3", "c2", "c1", "c2", "c3", "c9")):
        b, two = 24 + i, i >= 4; ch = EVEN if i % 2 == 0 else ODD; groove(b, ch, .92 + .015 * i, bass=2, full=two, fill=i in (3, 7))
        cast(b, key, [("tpt1", 0, 0, 108), ("tpt2", 1, 0, 98), ("accordion", 0, 0, 84)] if two else [("accordion", 0, 0, 104), ("alto", 0, -1, 90)], gate=.82)
        if i < 7: cast(b, "k1" if i % 2 == 0 else "k2", [("clar", 0, 1 if two else 0, 92), ("marimba", 2, 1, 86), ("marimba2", 2, 0, 76)] + ([("flute", 0, 1, 76), ("tenor", 0, -1, 84)] if two else []))
        for who, p in (("tbn", ch[0]["mid"][1]), ("tbn2", ch[0]["mid"][0] if two else None)):
            if p: s.note(who, b, 0, p, .3, 84); s.note(who, b, 1.75, p, .2, 74); s.note(who, b, 2, p, 1.1, 82)
    crash(24, 92); crash(28, 104)
    # A MOVER LA POLLERA: se queda el tambor solo, las palmas, y el clarinete llama
    for i in range(4):
        b = 32 + i; groove(b, EVEN if i % 2 == 0 else ODD, .84 + .03 * i, bass=2 if i >= 2 else 0, piano=False, guitar=i >= 2, full=True, upto=2.25 if i == 3 else 4)
        for j, c in enumerate(("x.ox.xo.x.ox.xox", "x.xo.xo.xxo.oxo.", "xoxo.xo.x.ox.xox", "xxoxxoxx........")[i]):
            if c != ".": s.note("congas", b, j / 4, 62 if c == "x" else 63, .2, (82 if c == "x" else 98) + (8 if j % 4 == 0 else 0))
        for at in (1, 3):
            if i < 3 or at < 2: s.note("claps", b, at, 39, .2, 92); s.note("claps", b, at + .02, 39, .2, 64)
        if i in (1, 2): s.sing("clar", b, ("r:2 r:16 Bb4:16 D5:16 F5:16 Bb5:8. F5:16", "G5:8 r:4. r:16 C5:16 Eb5:16 G5:16 C6:8 A5:8")[i - 1], 96)
    crash(32, 96); cast(35, "a0", [("clar", 0, 0, 112), ("marimba", 1, 0, 96), ("accordion", 0, 0, 84)])
    for i, key in enumerate((48, 48, 47, 47, 45, 45, 43)): s.note("kit", 35, 2.25 + i / 4, key, .2, 76 + 6 * i)
    # LA VUELTA GRANDE: la entrada con todos; los últimos cuatro, a contratiempo como en la secuencia
    for i in range(8):
        b = 36 + i; groove(b, HALF, 1.0 + .008 * i, full=True, fill=i == 3)
        key = ("a1", "a1", "a1", "a1", "m1", "m2", "m1", "m9")[i]
        cast(b, key, [("clar", 0, 0, 112), ("picc", 0, 0 if i < 4 else 1, 84), ("marimba", 1, 0, 98), ("accordion", 0, 0, 88), ("alto", 0, -1, 82)]); cast(b, "st", STAB(104 + i), gate=.62)
    crash(36, 108); crash(40, 104)
    cast(43, "v0", [("tpt1", 0, 0, 104), ("tpt2", 1, 0, 94), ("alto", 0, 0, 84)], gate=.8)
    verse(44, [("tpt1", 0, 0, 110), ("tpt2", 1, 0, 100), ("alto", 0, 0, 86), ("tenor", 1, 0, 80), ("accordion", 0, 0, 74)], [("marimba", 2, 0, 96), ("marimba2", 2, -1, 88)], 1.02, True, True); crash(44, 106)
    for i in range(3):                               # los trombones caminan por dentro
        for at, p, d in ((0, 63, 1.6), (2, 62, .9), (3, 58, .9)): s.note("tbn", 44 + i, at, p, d, 88); s.note("tbn2", 44 + i, at, p - (6 if at == 0 else 4), d, 78)
    rise(48, 1.04, True)
    # LOS LLAMADOS: los metales arriba, el piano que pica y el clarinete que no se quiere ir
    for i in range(4):
        b = 50 + i; C = FA if i % 2 == 0 else SI; groove(b, (C, C), 1.0, bass=2, full=True)
        cast(b, "y1" if C is FA else "y2", [("tpt1", 0, 0, 108), ("tpt2", 1, 0, 98), ("alto", 0, 0, 90), ("tenor", 1, 0, 86), ("tbn", 0, -1, 100), ("tbn2", 1, -1, 90)], swell=(96, 120))
        s.sing("clar", b, ("G5:16 A5:16 C6:8 A5:16 F5:16 r:8 r:4. C6:8", "Bb5:16 F5:16 D5:16 Bb4:16 D5:16 F5:16 r:8 r:4. F5:16 G5:16", "A5:16 C6:16 Eb6:8 C6:16 A5:16 r:8 r:4. C6:8", "D6:16 Bb5:16 F5:16 D5:16 F5:16 Bb5:16 r:8 r:2")[i], 96)
        cast(b, "y1" if C is FA else "y2", [("marimba", 2, 0, 90)])
    crash(50, 104)
    # EL FINAL: los cinco golpes en fa séptima, los cinco en si bemol, y ya
    for b, C in ((54, FA), (55, SI)):
        groove(b, (C, C), 1.02, bass=0, piano=False, guitar=False, full=True, upto=1.5)
        s.note("ebass", b, 0, 29 if C is FA else 34, .8, 108)
        s.sing("clar", b, "C6:16 A5:16 G5:16 F5:16 Eb5:16 C5:16 r:8 r:2" if C is FA else "D6:16 Bb5:16 A5:16 G5:16 F5:16 D5:16 r:8 r:2", 104); s.mallets("marimba", b, "C6:16 A5:16 G5:16 F5:16 Eb5:16 C5:16 r:8 r:2" if C is FA else "D6:16 Bb5:16 A5:16 G5:16 F5:16 D5:16 r:8 r:2", 90)
        for at, d, v in ((1.5, .2, 106), (1.75, .2, 106), (2, .2, 112), (2.25, .2, 112), (2.5, .4 if b == 54 else 1.1, 122)):
            hit(b, at, C, d, v, high=at == 2.5); s.note("ebass", b, at, (29 if C is FA else 34) if at < 2.5 or b == 54 else 34, d, v)
        if b == 54:
            for i, key in enumerate((48, 47, 45, 43)): s.note("kit", b, 3 + i / 4, key, .2, 90 + 6 * i)
        crash(b, 104, 1.5)
    crash(55, 122, 2.5); s.note("cymbal", 55, 2.5, 57, 3, 108)
    return s


SCORES = {"el_torito": torito, "la_avispa": avispa, "sopa_de_caracol": sopa, "la_pollera_colora": pollera}
