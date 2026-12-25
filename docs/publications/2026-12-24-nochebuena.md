# Nochebuena: el nacimiento en el Puerto

## Texto (Facebook, Instagram y WhatsApp)

```text
💛 De parte de La Ruta del Churchill, te deseamos una muy feliz Navidad a vos y a toda tu familia. ¡Gracias por recorrer el Puerto con nosotros este año!

🔔 Hoy a las 8 de la noche suenan las campanas de la Catedral y nace el Niño en la Villa Navideña, con música y pólvora. Y al final te podés tomar una foto con Jesús, María y José en el Faro. ¡Va a estar pura vida!

🎁 Escaneá el código de la imagen y llevate una vuelta gratis en el carrusel.

📱 Jugá gratis en churchill.jcampos.dev

¡Feliz Navidad, Puntarenas! 🎄

#LaRutaDelChurchill #Puntarenas #FelizNavidad
```

## La pieza

- **Afiche con código QR** (1080 × 1350): `img/2026-12-24-nochebuena/afiche-qr.jpg`. El código abre `https://churchill.jcampos.dev/?qr=feliz-navidad`: quien es nuevo crea su nombre y su personaje, y de ahí va directo a la villa. Comprobado leyéndolo de la imagen terminada, también reducida. **Compartilo cuando esta versión ya esté en `main`**: antes, el código abre la portada.
- **Saludo sin código** (1080 × 1350): `img/2026-12-24-nochebuena/saludo.jpg`. El mismo mensaje de agradecimiento, con el logo y la dirección abajo (`afiche.mjs … sin-qr`).
- **Reel vertical** (1080 × 1920, 30 fps, 34 s), sin código: la función completa grabada dentro del juego, con su música y sus campanas, y el enlace al final. El video no va en el repositorio.
- **La música**: «Hacia Belén va una burra», popular andaluza, en arreglo propio para la banda de la villa (`audio.json → villa.songs.burra`) a partir de una partitura coral.
- **Cómo se repite**: `tools/nacimiento/grabar.mjs` graba los cuadros, `montar.mjs` pone la música y el cierre, y `afiche.mjs` hace la imagen con un cuadro de `tools/shot-nativity.mjs`.
- No salen el estero, las lanchas ni el Tren al Puerto.
