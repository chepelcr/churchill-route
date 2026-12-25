# Nochebuena: el nacimiento en el Puerto

## Texto (Facebook e Instagram)

```text
💛 De parte de La Ruta del Churchill, les deseamos una muy feliz Navidad.

Gracias por recorrer el Puerto con nosotros este año: por cada entrega, cada vuelta por el Paseo y cada mensaje. Hacer un Puntarenas para jugar ha sido un regalo, y ustedes son parte de él.

Por eso les preparamos algo con mucho cariño. 🔔 Hoy a las 8 de la noche suenan las campanas de la Catedral en todo el Puerto y nace el Niño en el pesebre del Parque Mora y Cañas, entre luces de colores y música.

🌕 Al final los esperan Jesús, María y José en el Faro, con la luna llena y el cielo lleno de pólvora 🎆. Pueden tomarse una foto junto a ellos, y ahí se quedan toda la temporada.

🎁 Escaneen el código de la imagen, o escriban FELIZ NAVIDAD en su perfil del juego, y llévense una vuelta gratis en el carrusel de la villa.

📱 Se juega en el navegador, en el teléfono o en la compu: churchill.jcampos.dev (enlace en el perfil).

Que esta noche no falten la familia, los abrazos y la paz. ¡Feliz Navidad, Puntarenas! 🎄

#LaRutaDelChurchill #Puntarenas #FelizNavidad #Nochebuena #CostaRica
```

## La pieza

- **Afiche con código QR** (1080 × 1350): `img/2026-12-24-nochebuena/afiche-qr.jpg`. El código abre `https://churchill.jcampos.dev/?qr=feliz-navidad`: quien es nuevo crea su nombre y su personaje, y de ahí va directo a la villa. Comprobado leyéndolo de la imagen terminada, también reducida. **Compartilo cuando esta versión ya esté en `main`**: antes, el código abre la portada.
- **Reel vertical** (1080 × 1920, 30 fps, 34 s), sin código: la función completa grabada dentro del juego, con su música y sus campanas, y el enlace al final. El video no va en el repositorio.
- **La música**: «Hacia Belén va una burra», popular andaluza, en arreglo propio para la banda de la villa (`audio.json → villa.songs.burra`) a partir de una partitura coral.
- **Cómo se repite**: `tools/nacimiento/grabar.mjs` graba los cuadros, `montar.mjs` pone la música y el cierre, y `afiche.mjs` hace la imagen con un cuadro de `tools/shot-nativity.mjs`.
- No salen el estero, las lanchas ni el Tren al Puerto.
