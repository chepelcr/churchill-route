# Dos formas de filmar la Villa Navideña

## Captura del juego para «Seguí el tambor»

La edición del 18 de diciembre es un plano secuencia vertical de 1.262 cuadros, 1080 × 1920 a 30 fps. La cámara y los personajes siguen el reloj del juego. El avatar jugable y la vecina usan la misma posición de agarre y el mismo instante de impacto. La captura incluye la figura del Niño y su luz mediante un catálogo local fechado cinco minutos después de la aparición. El calendario del juego conserva el estreno del 25 de diciembre a medianoche en Costa Rica.

Las invitadas miden igual que el resto de la gente a pie (antes tenían 1,99 m fijos). Caminan a 1,5 m/s con arranque y llegada suaves (antes iban a 2,4–5,4 m/s); salen antes para llegar en el mismo cuadro de siempre (110, 278 y 411). Las barandas laterales del buzón llegan hasta el borde de la rampa y dos tramos al fondo cierran contra sus costados; también bloquean el paso.

Con Node 24, pnpm y Chromium de Playwright, desde la raíz del juego, se puede revisar la toma y luego grabarla entera.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
node tools/villa-reel/record.mjs /tmp/villa-previa 360 60 105 141 323 411 424 431 446 556 790 840 950 995 1139 1161 1215 1261
node tools/villa-reel/record.mjs /tmp/villa-tomas 1080 0-1261
ffmpeg -framerate 30 -i /tmp/villa-tomas/%04d.jpg -an -vf "eq=gamma=1.09:contrast=1.035:saturation=1.08,format=yuv420p" -c:v libx264 -crf 14 -preset veryfast -movflags +faststart /tmp/plano.mp4
```

Los rangos son inclusivos y deben ir en orden ascendente. Para retomar una grabación usá `SKIP=1` solo si no cambiaste el tamaño, el catálogo ni el código. La variable opcional `VILLA_CATALOG` permite sustituir la paleta de la figura por la del archivo de temporada del servidor. Si la figura falta, la grabación se detiene.

| Cuadros a 30 fps | Acción |
| --- | --- |
| 0–109 | El tamborilero da paso al taller. |
| 110–370 | Entrega del farol y envío de la postal. |
| 371–447 | La vecina se acerca, agarra la cuerda y la suelta. El golpe ocurre en el cuadro 431. |
| 448–744 | El vuelo pasa por el tanque, el carrusel, los túneles y la estrella. |
| 745–878 | Una sola vista aérea, con el parque en plano general entre los cuadros 773 y 855. |
| 879–1119 | Descenso al pesebre, primer plano del Niño y apertura hacia la familia. |
| 1120–1261 | El tamborilero inclina el torso hacia el Niño, mantiene la reverencia del cuadro 1157 al 1181 y se endereza en el 1222. La cámara se abre hasta incluir las alas y la aureola del ángel. |

### Rótulos y sonido

En el proyecto de Remotion de `churchill-trailer/publicaciones/villa-navidena/remotion`, colocar la toma limpia en `public/plano.mp4`. En la composición `PlanoSecuencia`, los rótulos usan estos valores de `from` y `durationInFrames`. El rótulo P03 se ubica sobre el cielo con el centro de «Parque» a 221 px y «Mora y Cañas» a 324 px del borde superior. Los tamaños de letra son 64 y 106 px. El degradado se desvanece desde arriba hasta el 27 % de la altura. La etiqueta del adelanto se centra a 196 px del borde superior, con 596 px de ancho.

| Rótulo | Inicio | Duración |
| --- | ---: | ---: |
| P01 · ¿Oís eso, Puntarenas? | 0 | 53 |
| P03 · Parque Mora y Cañas | 758 | 103 |
| P14 · Adelanto · 25 de diciembre | 920 | 120 |
| P15 · Villa Navideña del Puerto | 1100 | 162 |

La composición `PlanoSecuencia` dura 1262 cuadros. El último rótulo ubica «Villa Navideña» a 1426 px de altura, «Del Puerto» a 1521 px y el dominio a 1625 px.

La música es la de la mezcla de 38 s, extendida con su final verdadero. Aquella mezcla era el comienzo del arreglo de El Tamborilero de la Radio del Puerto (`El_Tamborilero.mid` de `Radio_del_Puerto_01_Tamborilero.zip`), grabado con FluidSynth y TimGM6mb como indica la ficha del pack. Sonaban el pulso de la introducción, la melodía de campanas, esa misma melodía otra vez desde la campana y «El camino que lleva a Belén», y a los 38 s se apagaba con un fundido. `tools/villa-reel/musica.py` regraba ese arreglo desde el MIDI. Hasta los 33 s suena igual que aquella mezcla: el timbre coincide de 0,977 a 0,990 por tramo y el nivel por compás tiene 0,5 dB de desvío. Después sigue con «ro po pom pom» y «el Niño Dios».

El cierre se reorquesta con la receta de la introducción. En el pack, esos compases llevan la orquesta entera: la calíope y el coro a dos voces doblan a la flauta, las cuerdas sostienen un acorde y en «Dios» todo se sostiene casi tres segundos. Contra la introducción sonaba cargado. Desde «ro po pom pom», el bajo, las cuerdas y la trompa dan un golpe corto por compás, como en el pulso del inicio. La flauta va más suave y las campanas tubulares doblan a la caja de música. No suenan la calíope, el coro ni el acorde de las cuerdas. «Dios» queda como el primer acorde de las campanas: campana y caja de música en sol, la flauta, una sola voz de coro y un golpe grave. La campana sigue sonando y la flauta y el coro bajan su expresión hasta apagarse con el último cuadro. El cierre queda al nivel de las campanas del inicio, −20,6 dB contra −20,4.

El tempo sigue al tamborilero y a la campana. El arreglo va a 118 BPM, pero el tamborilero de la captura pega cada 15 cuadros, es decir, a 120 BPM (`shots.js` pinta las baquetas con `cuadro / 15`). Mientras está en cuadro, los primeros 4 s y desde que toca junto al pesebre, la música va a 120 y cada tiempo cae un cuadro después de un golpe de baqueta. Entre medio va a 115,9, un 1,8 % más lenta que el pack. Así la melodía de campanas vuelve a entrar con el golpe de la vecina: el golpe es en el cuadro 431 y la música entra en el 431,7. Además, «ro po pom pom» llega otra vez sobre los golpes del tambor a los 33 s. El último golpe del tamborilero, en el cuadro 1110, cae con «el Niño», y «Dios» llega en el 1141, con la reverencia y el rótulo P15. Como la música se graba desde el MIDI, el tempo no cambia la afinación ni el timbre.

Aquella mezcla había pasado por `loudnorm` a −16 LUFS en modo dinámico, que aplanó el crescendo de la introducción. El script graba sin ese crescendo y le aplica la curva de nivel y el balance de frecuencias medidos en la mezcla de 38 s. Al final, una ganancia fija la deja con el mismo pico verdadero de −2 dBTP, en −16,3 LUFS.

| Segundos | Cuadros | Compases del MIDI del pack | Música | Escena |
| --- | --- | --- | --- | --- |
| 0–14,4 | 1–431 | 2–15 | Pulso de la introducción y melodía de campanas, flauta y caja de música | El primer golpe del tamborilero, el farol y la postal |
| 14,4–24,8 | 432–742 | 6–15 | La melodía de campanas otra vez. Entra 3,6 dB más baja y crece, como en la mezcla de 38 s. | El golpe de la campana y el vuelo por el tanque, el carrusel y los túneles |
| 24,8–33 | 743–990 | 16–23 | «El camino que lleva a Belén» y dos compases de pulso | La estrella, el parque desde arriba con el rótulo P03 y la bajada al pesebre |
| 33–37 | 991–1110 | 46–49 | «ro po pom pom, ro po pom pom», con la orquestación de la introducción | El Niño en primer plano y la apertura hacia la familia, con el tamborilero tocando |
| 37–42,07 | 1111–1261 | 160 al final | «el Niño Dios», con la orquestación de la introducción | El último golpe del tambor con «el Niño». «Dios» llega con la reverencia y el rótulo P15, y se apaga en el último cuadro. |

Hacen falta FluidSynth (`brew install fluid-synth`) y TimGM6mb.sf2. La fuente de sonido viene en el paquete `timgm6mb-soundfont_1.3.orig.tar.gz` de deb.debian.org, con SHA-256 `af8f3a00e416dfb262bcaa904a1c84df04a51b72bbc1313aed012bc754bdf99b` según su `.dsc` firmado. Desde la raíz del juego:

```sh
python3 tools/villa-reel/musica.py /ruta/al/pack/El_Tamborilero.mid /ruta/a/TimGM6mb.sf2 /tmp/Segui_el_tambor_42s.wav
ffmpeg -i /tmp/plano-rotulado.mp4 -i /tmp/Segui_el_tambor_42s.wav -map 0:v -map 1:a -c:v copy \
  -c:a aac -b:a 256k -movflags +faststart Reel_Segui_el_tambor.mp4
```

El script imprime cada tramo con sus cuadros y su escena, y también la sonoridad y el pico verdadero. Con `--midi` guarda además el arreglo como MIDI. El plano rotulado se exporta sin sonido y se une con la pista sin tocar el video. La versión web usa H.264 a 4100 kb/s en dos pasadas y `-movflags +faststart`. El reproductor y la descarga usan el mismo MP4.

## Cómo repetir la estética cinematográfica del primer reel

La primera versión se filmó en una escena independiente de Three.js. Partía de las figuras, los materiales y las recetas de objetos del juego. El entorno, las luces y la actuación se prepararon para esos encuadres. Para repetirla en otra campaña conviene guardar aparte el decorado y las trayectorias de cámara.

1. Armá una maqueta en metros con islas bajas, senderos, palmeras y fachadas de pocas caras. Distribuí el fondo con una semilla fija, 519 en esta pieza, para evitar saltos entre cuadros. Sobre los senderos, usá manchas de luz ámbar y sombras de contacto bajo los pies.
2. Usá una cámara en perspectiva de 53° como punto de partida, planos de recorte de 0,026 y 350 m y antialiasing. Grabá a paso fijo de un treintavo de segundo. Interpolá cada desplazamiento con `t*t*(3-2*t)`, con t limitado a 0–1. Mové el objetivo y la cámara por separado.
3. Iluminá los volúmenes con materiales Lambert de color por vértice. Para las bombillas usá un material de color constante. El cielo es azul `#142440` con niebla exponencial cuadrática `#183358`. La densidad normal de 0,020 baja a 0,0052 en las panorámicas y sube a 0,036 al acercarse al pesebre.
4. En las farolas, combiná un poste verde, un globo blanco y un remate rojo. Colgá cables verdes entre postes de 3,7 m separados 5 m, con 0,9 m de caída sinusoidal. Repetí tonos miel, marfil y turquesa. Superponé halos radiales aditivos con prueba de profundidad para que las paredes oculten la luz.
5. Animá las manos con objetivos de alcance para mantener el contacto con la carta, el farol y el tambor. En la pieza anterior se coreografiaron los gestos y la inclinación del músico. El juego usa la marcha y las poses propias del avatar.
6. Para el acabado cálido, aplicá las curvas de abajo, aislá altas luces desde 183/255 a un cuarto de resolución y sumá dos desenfoques gaussianos. El estrecho usa sigma 2,45 y peso 0,38. El ancho usa sigma 11 y peso 0,26. Cerrá con una viñeta de hasta 24 % en las esquinas. La nueva captura conserva el color que entrega el juego.

| Luz | Color e intensidad | Posición |
| --- | --- | --- |
| Hemisférica | Cielo `#fff3f3`, suelo `#b9b3da`, 1,53 | Sobre la escena |
| Principal | `#ffe1b0`, 1,82 | (6, 10, 6) |
| Contraluz | `#73ceff`, 1,45 | (−4, 5, −8) |
| Puntual móvil | `#ffcb78`, 13 | Sigue la acción, alcance 8 m, decaimiento 1,5 |

| Canal | Negro | Sombras | Medios | Luces | Blanco |
| --- | ---: | ---: | ---: | ---: | ---: |
| Entrada | 0 | 36 | 120 | 205 | 255 |
| Rojo | 4 | 31 | 124 | 221 | 255 |
| Verde | 5 | 37 | 123 | 210 | 255 |
| Azul | 12 | 44 | 124 | 207 | 251 |

Para comparar ambos estilos, revisá los mismos tres momentos en el teléfono. La cara del tamborilero debe quedar legible bajo el sombrero, los focos deben distinguirse al cruzar el túnel y la luz del Niño debe alcanzar la paja sin borrar los ojos.
