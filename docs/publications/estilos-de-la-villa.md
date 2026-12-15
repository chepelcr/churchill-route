# Dos formas de filmar la Villa Navideña

## Captura del juego para «Seguí el tambor»

La edición de diciembre usa el mapa jugable de Mora y Cañas. La caminata, el tambor, los pasajeros, la entrega de la carta, el encendido y el pesebre se dibujan con el motor del juego. La cámara de rodaje dirige a los personajes entre cortes y oculta la interfaz. El recorrido de la campana usa la misma función de cámara y el mismo reloj de luces que la partida. Sus primeros 18,72 segundos se condensan en 12,5 segundos para el reel.

Desde la raíz de `churchill-route`, con Node 24, pnpm y Chromium de Playwright instalados, se pueden revisar encuadres antes de grabar todo.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
node tools/villa-reel/record.mjs /tmp/villa-previa 360 35 156 227 301 370 458 536 675 768 975 1117
```

El guion carga la respuesta de prueba pública de la villa en un navegador local. Así se ve la cuna vacía. Para filmar el adelanto de Navidad se necesita acceso al catálogo de temporada con la figura. La opción de grabación le entrega ese dato únicamente a la página de prueba. En una partida normal, la API libera la figura a partir de la medianoche del 25 de diciembre, hora de Costa Rica. Si el sitio se sirve sin API de temporadas, la fecha de la respuesta HTTP del sitio controla la aparición.

```sh
VILLA_CATALOG=../churchill-route-backend/content/navidad-mora-2026.json \
  node tools/villa-reel/record.mjs /tmp/villa-tomas 1080 0-1139
ffmpeg -framerate 30 -i /tmp/villa-tomas/%04d.jpg -an -c:v libx264 -crf 15 -pix_fmt yuv420p -movflags +faststart /tmp/villa-limpia.mp4
```

Los rangos son inclusivos y se piden en orden ascendente. Para retomar un render interrumpido, usá `SKIP=1` con la misma versión del código y del catálogo. Si cambiás de tamaño o de temporada, usá otra carpeta. El comando produce un montaje limpio. Los rótulos y la pista de audio se incorporan en la edición.

| Tomas | Cuadros a 30 fps | Contenido |
| --- | --- | --- |
| P01–P03 | 0–62, 63–123, 124–184 | Golpe de tambor, caminata y parque |
| P04–P06 | 185–245, 246–337, 338–398 | Farol, carta y entrada del carrusel |
| P07–P09 | 399–434, 435–550, 551–672 | Campana, corona del tanque y túneles |
| P10–P11 | 673–779, 780–809 | Guirnaldas del sendero y estrella |
| P12–P13 | 810–886, 887–947 | Subida al pesebre y llegada del tamborilero |
| P14–P15 | 948–1019, 1020–1139 | Niño Dios, apertura a la familia y cierre |

En el montaje vertical de 1080 × 1920, los títulos usan Bungee y Space Grotesk sobre un degradado azul marino. Reservá la parte baja para la interfaz de Instagram. El primer rótulo pregunta «¿Oís eso, Puntarenas?». El tercer plano identifica el parque. P14 indica «Adelanto · 25 de diciembre». El cierre lleva el nombre de la villa y la dirección del juego. Las quince tomas limpias se pueden sustituir por separado en la composición de Remotion. La mezcla se mantiene continua entre cortes.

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
