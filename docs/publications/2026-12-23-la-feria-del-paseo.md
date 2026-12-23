# La feria del Paseo

## Texto (Facebook e Instagram)

```text
🎡 ¿A cuál juego te montás primero en la feria del Paseo?

🎢 Viaje a Iriria sube el cerro entre los árboles, cae y pasa frente a la cascada.
🔨 El Martillo te da la vuelta entera.
☕ Las tazas locas giran alrededor de un chorreador que humea.
🐂 El carrusel lleva carretas pintadas, cada una con su buey.
🐙 Y también están la rueda, el pulpo, el barco y los carritos chocones.

🎧 De fondo suena DJ Urtech con cinco canciones. Acercate a la tarima, que ahí la gente está bailando.

🎮 Entrá por Recorrer → La feria en churchill.jcampos.dev (enlace en el perfil).

#LaRutaDelChurchill #Puntarenas #PaseoDeLosTuristas #CostaRica #Videojuegos
```

## Texto del afiche con código QR

```text
📲 Escaneá el código y ya estás en la feria del Paseo.

🎡 La rueda, 🎢 la montaña rusa, ☕ las tazas locas y 🎧 DJ Urtech te esperan en La Ruta del Churchill. Se juega en el navegador, en el teléfono o en la compu.

Pasáselo a quien se monta en todo. 😎

🎮 churchill.jcampos.dev (enlace en el perfil)

#LaRutaDelChurchill #Puntarenas #CostaRica #Videojuegos
```

## La pieza

- **Reel vertical** (1080 × 1920, 30 fps, 55 s), grabado dentro del juego con el dron de la cámara libre, de noche. Nueve tomas: la entrada, Viaje a Iriria, el Martillo, el barco, la rueda, las tazas locas, el carrusel, el pulpo y, al final, DJ Urtech en su tarima.
- **La música es la del juego**: las cinco canciones del set de DJ Urtech, cada una con sus tomas (Bajamar, Mar de leva, Barrio El Carmen, La luz del faro y Zinc caliente). Los cortes caen en el compás.
- **Cómo se repite**: las tomas y las canciones están en `tools/feria-reel/plan.js`; `node tools/feria-reel/record.mjs <carpeta> 1080` graba los cuadros, `tools/render-dj.mjs` saca la música con `MIX` y `node tools/feria-reel/montar.mjs <carpeta> <musica.wav> <salida.mp4>` pone los rótulos, el cierre y la copia liviana.
- **Afiche con QR** (1080 × 1350): una captura del juego y el código a `https://churchill.jcampos.dev/`, comprobado leyéndolo de la imagen terminada. Se repite con `python3 tools/feria-reel/afiche.py`. La imagen es `img/2026-12-23-la-feria/afiche-qr.jpg`.
- No salen el estero, las lanchas ni el Tren al Puerto.
- Los videos no van en el repositorio.
