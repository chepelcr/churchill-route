# La feria del Paseo

## Texto (Facebook e Instagram)

```text
🎡 ¿A cuál juego te montás primero en la feria del Paseo?

🎢 Viaje a Iriria recorre la isla, te pone de cabeza y cruza una cascada de luz.
🪵 La Tuca Loca te tira en un tronco a la laguna.
🚡 El teleférico entra a una montaña llena de gemas.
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

🎟️ Entrás con un pase gratis para cada juego: la montaña rusa, la Tuca Loca, el teleférico, la rueda y los demás. DJ Urtech pone la música. 🎧

📱 Se juega en el navegador, en el teléfono o en la compu.

Pasáselo a quien se monta en todo. 😎

🎮 churchill.jcampos.dev (enlace en el perfil)

#LaRutaDelChurchill #Puntarenas #CostaRica #Videojuegos
```

## La pieza

- **Reel vertical** (1080 × 1920, 30 fps, 1 min 6 s), grabado dentro del juego con el dron de la cámara libre, de noche. Doce tomas: la entrada, Viaje a Iriria en la cascada de luz y en la vuelta de cabeza, la Tuca Loca, el teleférico, el Martillo, el barco, la rueda, las tazas locas, el carrusel, el pulpo y, al final, DJ Urtech en su tarima.
- **La música es la del juego**: las cinco canciones del set de DJ Urtech, cada una con sus tomas (Bajamar, Mar de leva, Barrio El Carmen, La luz del faro y Zinc caliente). Los cortes caen en el compás.
- **Cómo se repite**: las tomas y las canciones están en `tools/feria-reel/plan.js`; `node tools/feria-reel/record.mjs <carpeta> 1440` graba los cuadros, `tools/render-dj.mjs` saca la música con `MIX` y `node tools/feria-reel/montar.mjs <carpeta> <musica.wav> <salida.mp4>` pone los rótulos, el cierre y la copia liviana.
- **Afiche con QR** (1080 × 1350): un cuadro del reel y el código a `https://churchill.jcampos.dev/?qr=urtech`, comprobado leyéndolo de la imagen terminada, también reducida. Lleva directo a la feria y da un pase gratis por juego, una sola vez. Se repite con `node tools/feria-reel/afiche.mjs <cuadro.jpg> <salida.jpg>`. La imagen es `img/2026-12-23-la-feria/afiche-qr.jpg`. **Compartilo cuando esta versión del juego ya esté en `main`**: antes, el código abre la portada.
- No salen el estero, las lanchas ni el Tren al Puerto.
- Los videos no van en el repositorio.
