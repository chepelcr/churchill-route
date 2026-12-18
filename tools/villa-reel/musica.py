#!/usr/bin/env python3
"""La música de «Seguí el tambor»: el arreglo de la Radio del Puerto, regrabado para los 42 s del reel.

    python3 tools/villa-reel/musica.py El_Tamborilero.mid TimGM6mb.sf2 salida.wav [--midi arreglo.mid]

Hacen falta numpy, ffmpeg y FluidSynth (`brew install fluid-synth`). `El_Tamborilero.mid` viene en
`Radio_del_Puerto_01_Tamborilero.zip`; TimGM6mb.sf2, en el paquete fuente `timgm6mb-soundfont_1.3.orig.tar.gz` de
Debian (SHA-256 af8f3a00e416dfb262bcaa904a1c84df04a51b72bbc1313aed012bc754bdf99b, según su .dsc firmado).

QUÉ SUENA. La mezcla de 38 s del reel anterior era el comienzo de este mismo arreglo grabado con FluidSynth y
TimGM6mb, como dice la ficha del pack: el pulso de la introducción, la melodía de campanas, esa melodía otra vez
desde la campana y «El camino que lleva a Belén», cortado con un fundido a los 38 s. Medido contra esa mezcla, el
render de este script coincide en timbre (correlación de 0,977 a 0,990 por tramo) y en nivel compás por compás
(0,4 dB de desvío). Hasta el segundo 32 suena lo mismo. Donde la mezcla anterior se apagaba, ésta termina como la
canción: «ro po pom pom» y «el Niño Dios», reorquestados como la introducción (ver CIERRE), con el acorde final
apagándose solo hasta el último cuadro.

EL TEMPO SIGUE AL TAMBORILERO Y A LA CAMPANA (`TEMPO`). El arreglo va a 118. El tamborilero del reel no:
`shots.js` le pinta las baquetas con `cuadro / 15`, un golpe cada medio segundo, a 120. Mientras está en cuadro
(los primeros 4 s y desde que toca junto al pesebre) la música va a 120, y cada tiempo cae un cuadro después de un
golpe de baqueta (`OFFSET_S`). Entre medio va a 115,9, un 1,8 % más lenta que el pack: así la melodía de campanas
vuelve a entrar cuando la vecina golpea la campana (cuadro 431; la música, a 0,7 cuadros) y «ro po pom pom» llega
otra vez sobre los golpes, a los 33 s. El último golpe del tamborilero (cuadro 1110) cae con «el Niño», y «Dios»,
con la reverencia y el rótulo final. Como esto se graba desde el MIDI, el tempo no toca la afinación ni el timbre.

LA DINÁMICA Y EL COLOR SON LOS DE LA MEZCLA DE 38 S. Aquella pasó por `loudnorm` a -16 LUFS en modo dinámico, que
aplanó el crescendo de CC11 de la introducción. Aquí se graba sin ese crescendo y se le aplica la curva de nivel
medida en la mezcla vieja (`NIVEL`) y su balance de frecuencias (`ECUALIZACION`). Después, una sola ganancia fija
hasta un pico verdadero de -2 dBTP, el mismo de aquella mezcla.
"""
import argparse
import os
import struct
import subprocess
import sys
import tempfile

import numpy as np

SR = 48000
FPS = 30
FRAMES = 1262                          # la composición PlanoSecuencia
LENGTH = FRAMES * SR // FPS            # 2 019 200 muestras = 42,0667 s
OFFSET_S = 1 / FPS                     # un cuadro detrás de cada golpe; la mezcla anterior iba dos
# (compás del reel, BPM) desde ese compás. Del 4 al 31 los 28 compases llenan de los 4 s a los 33 s.
TEMPO = [(0, 120.0), (4, 120 * 28 / 29), (32, 120.0)]

# (compás inicial, compás final sin incluir, nombre, qué suena, sobre qué escena). Compases de 2/4 del MIDI del
# pack (marcadores: Introducción 2, Estrofa 1 en 16, Cierre en 160). Los tramos van seguidos desde el cuadro 1.
# Un tramo cuyo compás final es None suena hasta que se apaga.
TRAMOS = [
    (2, 16, "Pulso y campanas", "el pulso de la introducción y la melodía de campanas, flauta y caja de música",
     "el tamborilero da el primer golpe (0 s), el farol y la postal"),
    (6, 16, "Campanas otra vez", "la melodía de campanas otra vez, que entra más baja y crece, como en la mezcla de 38 s",
     "entra con el golpe de la campana (cuadro 431) y sigue en el vuelo por el tanque, el carrusel y los túneles"),
    (16, 24, "El camino que lleva a Belen", "«El camino que lleva a Belén» y dos compases de pulso",
     "la estrella, el parque desde arriba con su rótulo y la bajada al pesebre"),
    (46, 50, "Ro po pom pom", "«ro po pom pom, ro po pom pom»",
     "el Niño en primer plano y la apertura hacia la familia, con el tamborilero tocando"),
    (160, None, "El Nino Dios", "«el Niño Dios»: el acorde final y su caída",
     "el tambor calla con «el Niño» (cuadro 1110); «Dios» llega con la reverencia y el rótulo final"),
]

# Nivel relativo (dB) por compás del reel, medido contra la mezcla de 38 s y alisado: (compás, dB) en el centro de
# cada compás. La repetición de las campanas entra 3,6 dB más abajo (`SALTO`), como en aquella mezcla.
NIVEL = [(0, -2.5), (1, -2.3), (2, -0.15), (3, 0.35), (4, -1.1), (6, -1.1), (8, -0.6), (10, -0.1), (13, 0.2),
         (14, -3.6), (15, -2.6), (16, -2.0), (17, -1.5), (18, -0.9), (20, -0.1), (23, 0.2), (24, 0.0)]
SALTO = 14
# Balance de frecuencias de la mezcla de 38 s frente al render crudo (Hz, dB), medido en sus 32 s comunes.
ECUALIZACION = [(20, -7.0), (32, -5.1), (40, -3.8), (50, -2.9), (63, -1.6), (80, -1.5), (100, -1.2), (125, -1.3),
                (160, -1.6), (200, -0.9), (250, -0.6), (315, 0.0), (6300, 0.0), (8000, -1.3), (10000, -2.9),
                (12500, -2.8), (16000, -1.2), (24000, -1.5)]
PICO_DBTP = -2.0
FUNDIDO_S = 0.2                        # la cola ya está a -70 dB: sólo evita cortar en seco el último cuadro

# EL CIERRE SUENA COMO LA INTRODUCCIÓN. En el pack, «ro po pom pom» y «el Niño Dios» van con la orquesta entera: la
# calíope y el coro a dos voces doblan a la flauta, las cuerdas sostienen un acorde y en «Dios» todo se sostiene
# casi tres segundos. Contra la introducción del reel eso sonaba cargado. Desde el compás CIERRE del reel se usa la
# receta de la introducción: el bajo, las cuerdas y la trompa dan un golpe corto por compás (PULSO), la flauta va
# más suave, las campanas tubulares doblan a la caja de música y no suenan la calíope, el coro ni el acorde de las
# cuerdas. «Dios» (compás FINAL) queda como el primer acorde de las campanas: campana y caja de música en sol, la
# flauta, una sola voz de coro y un golpe grave. La campana suena CAMPANA_FINAL tiempos y la flauta y el coro
# SOSTENER, mientras su expresión baja a EXPRESION_FINAL en los tiempos APAGAR: el acorde se apaga solo, contra el
# último cuadro, en vez de cortarse. El cierre queda al nivel de las campanas del inicio (-20,6 contra -20,4 dB).
CIERRE, FINAL = 32, 37                 # compases del reel: «ro po pom pom» y «Dios»
PULSO, GOLPE_FINAL = 0.39, 1.0         # tiempos: un golpe del pulso de la introducción, y el último
VOZ_FLAUTA, VOZ_FLAUTA_FINAL = 0.85, 0.8
VOZ_CORO_FINAL, VOZ_CAMPANAS, CAMPANA_MAX = 60, 85, 2.5
SOSTENER, CAMPANA_FINAL = 5.0, 6.0     # «Dios» llega a los 38 s: quedan 4 s de reel para que se apague
APAGAR, EXPRESION_FINAL = (0.5, 5.0), 40
# qué toca cada pista, por su programa General MIDI (contado desde 0); el canal 10 son los cascabeles
ROLES = {73: "flauta", 34: "bajo", 48: "cuerdas", 82: "caliope", 60: "trompa", 14: "campanas", 52: "coro",
         10: "caja"}


def segundo(compas):
    """En qué segundo de la música (sin OFFSET_S) empieza un compás del reel, según TEMPO. Un compás son dos
    negras: 120/BPM segundos."""
    t, desde, bpm = 0.0, TEMPO[0][0], TEMPO[0][1]
    for b, siguiente in TEMPO[1:]:
        if compas <= b:
            break
        t += (b - desde) * 120 / bpm
        desde, bpm = b, siguiente
    return t + (compas - desde) * 120 / bpm


# --- MIDI estándar, lo justo para leer el pack y escribir el arreglo -------------------------------------------

def _vlq(b, i):
    v = 0
    while True:
        c = b[i]
        i += 1
        v = (v << 7) | (c & 0x7F)
        if not c & 0x80:
            return v, i


def leer_midi(path):
    b = open(path, "rb").read()
    if b[:4] != b"MThd":
        raise SystemExit(f"{path} no es un MIDI")
    _, ntrk, div = struct.unpack(">HHH", b[8:14])
    i, pistas = 8 + struct.unpack(">I", b[4:8])[0], []
    for _ in range(ntrk):
        fin = i + 8 + struct.unpack(">I", b[i + 4:i + 8])[0]
        j, tick, corrido, eventos = i + 8, 0, None, []
        while j < fin:
            d, j = _vlq(b, j)
            tick += d
            st = b[j]
            if st == 0xFF:
                tipo = b[j + 1]
                n, k = _vlq(b, j + 2)
                eventos.append((tick, "meta", tipo, b[k:k + n]))
                j = k + n
            elif st in (0xF0, 0xF7):
                n, k = _vlq(b, j + 1)
                j = k + n
            else:
                if st & 0x80:
                    corrido = st
                    j += 1
                else:
                    st = corrido
                n = 1 if st & 0xF0 in (0xC0, 0xD0) else 2
                eventos.append((tick, "ch", st, b[j:j + n]))
                j += n
        pistas.append(eventos)
        i = fin
    return div, pistas


def _vlq_bytes(n):
    out = [n & 0x7F]
    n >>= 7
    while n:
        out.append(0x80 | (n & 0x7F))
        n >>= 7
    return bytes(reversed(out))


def escribir_midi(path, div, pistas):
    out = b"MThd" + struct.pack(">IHHH", 6, 1, len(pistas), div)
    for eventos in pistas:
        cuerpo, antes = b"", 0
        for tick, clase, st, data in eventos:
            ev = bytes([0xFF, st]) + _vlq_bytes(len(data)) + data if clase == "meta" else bytes([st]) + data
            cuerpo += _vlq_bytes(tick - antes) + ev
            antes = tick
        cuerpo += b"\x00\xff\x2f\x00"
        out += b"MTrk" + struct.pack(">I", len(cuerpo)) + cuerpo
    open(path, "wb").write(out)


def notas_de(eventos):
    """Las notas de una pista como [inicio, fin, canal, nota, velocidad]."""
    abiertas, notas = {}, []
    for tick, clase, st, data in eventos:
        if clase != "ch" or st & 0xF0 not in (0x80, 0x90):
            continue
        clave = (st & 0x0F, data[0])
        if st & 0xF0 == 0x90 and data[1]:
            abiertas.setdefault(clave, []).append((tick, data[1]))
        elif abiertas.get(clave):
            t0, vel = abiertas[clave].pop(0)
            notas.append([t0, tick, st & 0x0F, data[0], vel])
    return notas


def rol_de(eventos):
    canales = {st & 0x0F for _, clase, st, _ in eventos if clase == "ch"}
    if 9 in canales:
        return "cascabeles"
    programa = next((data[0] for _, clase, st, data in eventos if clase == "ch" and st & 0xF0 == 0xC0), None)
    return ROLES.get(programa)


def cerrar(notas, roles, div):
    """Reorquesta desde el compás CIERRE con la receta de la introducción (ver arriba). Devuelve la bajada de
    expresión de la flauta y el coro, por pista."""
    a, f = CIERRE * 2 * div, FINAL * 2 * div
    pista = {r: i for i, r in enumerate(roles) if r}
    originales = [list(map(list, ns)) for ns in notas]
    for ti, ns in enumerate(originales):
        rol, queda = roles[ti], []
        for n in ns:
            t0, t1, ch, nota, vel = n
            fin = t0 >= f
            if t0 < a:
                queda.append(n)
            elif rol == "caliope":
                continue
            elif rol == "coro":
                if fin and nota == max(m[3] for m in ns if m[0] == t0):
                    queda.append([t0, t0 + round(SOSTENER * div), ch, nota, VOZ_CORO_FINAL])
            elif rol == "cuerdas" and (nota != min(m[3] for m in ns if abs(m[0] - t0) <= div // 8) if fin
                                       else t1 - t0 > 0.6 * div):
                continue                                  # el acorde sostenido; queda la nota del pulso
            elif rol in ("bajo", "cuerdas", "trompa"):
                queda.append([t0, t0 + round((GOLPE_FINAL if fin else PULSO) * div), ch, nota, vel])
            elif rol == "flauta":
                queda.append([t0, t0 + round(SOSTENER * div) if fin else t1, ch, nota,
                              round(vel * (VOZ_FLAUTA_FINAL if fin else VOZ_FLAUTA))])
            elif rol == "campanas" and fin:
                queda.append([t0, t0 + round(CAMPANA_FINAL * div), ch, nota, vel])
            else:
                queda.append(n)
        notas[ti] = queda
    # las campanas doblan a la caja de música, con la duración de la voz alta de la flauta que entra con cada nota
    cp, flauta = pista["campanas"], originales[pista["flauta"]]
    canal = next((n[2] for n in originales[cp]), 5)
    for t0, _, _, nota, _ in originales[pista["caja"]]:
        if a <= t0 < f:
            alta = [m for m in flauta if m[0] == t0]
            dur = max(alta, key=lambda m: m[3])[1] - t0 if alta else div // 2
            notas[cp].append([t0, t0 + min(dur, round(CAMPANA_MAX * div)), canal, nota, VOZ_CAMPANAS])
    rampas = {}
    for rol in ("flauta", "coro"):
        ti = pista[rol]
        canal = next((n[2] for n in originales[ti]), None)
        t_a, t_b, pasos = f + round(APAGAR[0] * div), f + round(APAGAR[1] * div), 24
        rampas[ti] = [(t_a + (t_b - t_a) * i // pasos, "ch", 0xB0 | canal,
                       bytes([11, round(127 + (EXPRESION_FINAL - 127) * i / pasos)])) for i in range(pasos + 1)]
    return rampas


def arreglar(div, pistas):
    """Los TRAMOS seguidos, a BPM fijo y sin el crescendo de CC11, con el cierre reorquestado. Una nota que pasa
    del final de su tramo se corta ahí, salvo en el último, que suena hasta que se apaga."""
    compas = 2 * div
    cabeceras, notas, roles = [], [], []
    for ti, eventos in enumerate(pistas):
        cabecera = []
        for tick, clase, st, data in eventos:          # nombre, programa, volumen, paneo, efectos
            if tick or (clase == "meta" and st in (0x51, 0x06)) or (clase == "ch" and (
                    st & 0xF0 in (0x80, 0x90) or (st & 0xF0 == 0xB0 and data[0] == 11))):
                continue
            cabecera.append((0, clase, st, data))
        if ti == 0:
            cabecera += [(b * compas, "meta", 0x51, round(60_000_000 / bpm).to_bytes(3, "big")) for b, bpm in TEMPO]
        canales = sorted({st & 0x0F for _, clase, st, _ in eventos if clase == "ch"})
        cabecera += [(0, "ch", 0xB0 | ch, bytes([11, 127])) for ch in canales]
        propias, en = [], 0
        for a, b, nombre, *_ in TRAMOS:
            if ti == 0:
                cabecera.append((en * compas, "meta", 0x06, nombre.encode("latin-1")))
            for t0, t1, ch, nota, vel in notas_de(eventos):
                if t0 < a * compas or (b is not None and t0 >= b * compas):
                    continue
                n1 = en * compas + t1 - a * compas
                if b is not None:
                    n1 = min(n1, en * compas + (b - a) * compas)
                propias.append([en * compas + t0 - a * compas, n1, ch, nota, vel])
            if b is not None:
                en += b - a
        cabeceras.append(cabecera)
        notas.append(propias)
        roles.append(rol_de(eventos))
    rampas = cerrar(notas, roles, div)
    # en un mismo tick: metas, controles, apagados y después los encendidos
    orden = lambda e: (e[0], 0 if e[1] == "meta" else 1 if e[2] & 0xF0 in (0xB0, 0xC0) else
                       2 if e[2] & 0xF0 == 0x80 else 3)
    salida = []
    for ti, cabecera in enumerate(cabeceras):
        eventos = cabecera + rampas.get(ti, [])
        for t0, t1, ch, nota, vel in notas[ti]:
            eventos += [(t0, "ch", 0x90 | ch, bytes([nota, vel])), (t1, "ch", 0x80 | ch, bytes([nota, 0]))]
        salida.append(sorted(eventos, key=orden))
    return salida


# --- audio --------------------------------------------------------------------------------------------------

def cargar(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "2",
                          "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)


def ecualizar(x):
    """La curva ECUALIZACION, de fase cero, aplicada de una vez en frecuencia."""
    N = 1 << int(np.ceil(np.log2(len(x) + 8192)))
    f = np.log10(np.maximum(np.fft.rfftfreq(N, 1 / SR), 1))
    H = 10 ** (np.interp(f, np.log10([p for p, _ in ECUALIZACION]), [g for _, g in ECUALIZACION]) / 20)
    return np.stack([np.fft.irfft(np.fft.rfft(x[:, c], N) * H, N)[:len(x)] for c in range(2)], axis=1)


def nivel(n):
    """La curva NIVEL en el tiempo del reel: lineal en dB entre centros de compás, con el SALTO a la repetición
    hecho en los 50 ms anteriores a su primer tiempo."""
    t = np.arange(n) / SR - OFFSET_S
    centro = lambda b: (segundo(b) + segundo(b + 1)) / 2
    antes = [(centro(b), g) for b, g in NIVEL if b < SALTO]
    despues = [(centro(b), g) for b, g in NIVEL if b >= SALTO]
    salto = segundo(SALTO)
    g = np.where(t < salto, np.interp(t, *zip(*antes)), np.interp(t, *zip(*despues)))
    rampa = (t > salto - 0.05) & (t < salto)
    g0, g1 = np.interp(salto - 0.05, *zip(*antes)), despues[0][1]
    g[rampa] = g0 + (g1 - g0) * (t[rampa] - (salto - 0.05)) / 0.05
    return 10 ** (g / 20)


def sonoridad(x):
    """Sonoridad integrada (LUFS) y pico verdadero (dBTP) según ffmpeg, EBU R128."""
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
                        "-af", "ebur128=peak=true", "-f", "null", "-"],
                       input=np.ascontiguousarray(x, dtype=np.float32).tobytes(), capture_output=True)
    s = p.stderr.decode()
    s = s[s.rfind("Summary:"):]
    return float(s.split("I:")[1].split("LUFS")[0]), float(s.split("Peak:")[1].split("dBFS")[0])


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("midi", help="El_Tamborilero.mid del pack de la Radio del Puerto")
    ap.add_argument("soundfont", help="TimGM6mb.sf2")
    ap.add_argument("salida", help="WAV de 48 kHz y 24 bits, 42,0667 s")
    ap.add_argument("--midi", dest="midi_salida", help="guarda también el arreglo como MIDI")
    args = ap.parse_args()

    div, pistas = leer_midi(args.midi)
    arreglo = arreglar(div, pistas)
    with tempfile.TemporaryDirectory() as tmp:
        mid = args.midi_salida or os.path.join(tmp, "arreglo.mid")
        escribir_midi(mid, div, arreglo)
        crudo = os.path.join(tmp, "crudo.wav")
        subprocess.run(["fluidsynth", "-ni", "-q", "-F", crudo, "-r", str(SR), "-O", "float", args.soundfont, mid],
                       check=True)
        x = cargar(crudo)
    x = np.concatenate([np.zeros((int(round(OFFSET_S * SR)), 2)), x])[:LENGTH]
    if len(x) < LENGTH:
        x = np.pad(x, ((0, LENGTH - len(x)), (0, 0)))
    x = ecualizar(x) * nivel(LENGTH)[:, None]
    _, pico = sonoridad(x)
    x *= 10 ** ((PICO_DBTP - pico) / 20)
    k = int(FUNDIDO_S * SR)
    x[-k:] *= (np.cos(np.linspace(0, np.pi / 2, k)) ** 2)[:, None]
    lufs, pico = sonoridad(x)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
                    "-c:a", "pcm_s24le", args.salida], input=np.ascontiguousarray(x, dtype=np.float32).tobytes(),
                   check=True)

    print(f"{'segundos':>13}  {'cuadros':>9}  {'compases':>8}  música / escena")
    en = 0
    for a, b, _, que, escena in TRAMOS:
        t0 = segundo(en) + OFFSET_S
        t1 = segundo(en + b - a) + OFFSET_S if b is not None else FRAMES / FPS
        print(f"{t0:6.2f}–{t1:6.2f}  {t0 * FPS:6.1f}–{min(t1 * FPS, FRAMES):6.1f}"
              f"  {a:3d}–{'fin' if b is None else b - 1:>3}  {que}\n{'':39}{escena}")
        en += (b - a) if b is not None else 0
    tiempo = lambda c: segundo(c) + OFFSET_S
    print(f"la campana de la música entra en el cuadro {tiempo(14) * FPS:.1f} (el golpe de la vecina, en el 431); "
          f"«el Niño», en el {tiempo(FINAL - 1) * FPS:.1f} (último golpe del tambor, 1110); «Dios», en el "
          f"{tiempo(FINAL) * FPS:.1f}")
    print(f"sonoridad {lufs:.1f} LUFS, pico verdadero {pico:.1f} dBTP; {LENGTH} muestras = {LENGTH / SR:.4f} s")
    print(f"{args.salida}")


if __name__ == "__main__":
    sys.exit(main())
