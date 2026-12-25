# Nochebuena: el nacimiento en el Puerto

## Texto (Facebook e Instagram)

```text
🔔 Hoy a las 8 de la noche van a sonar las campanas de la Catedral en todo el Puerto.

✨ Entrá a la Villa Navideña en La Ruta del Churchill y presenciá el nacimiento en el Parque Mora y Cañas, con luces de colores, campanas y música.

🌕 Al final te esperan Jesús, María y José en el Faro, bajo la luna llena. Ahí se quedan toda la temporada, para que pasés a verlos.

🔁 ¿Llegaste más tarde? Podés verlo cuando querás, junto al pesebre.

📱 Se juega en el navegador, en el teléfono o en la compu: churchill.jcampos.dev (enlace en el perfil).

💛 De parte de La Ruta del Churchill, ¡feliz Navidad, Puntarenas!

#LaRutaDelChurchill #Puntarenas #FelizNavidad #Nochebuena #CostaRica
```

## La pieza

- **Afiche con código QR** (1080 × 1350): `img/2026-12-24-nochebuena/afiche-qr.jpg`. El código abre `https://churchill.jcampos.dev/?qr=feliz-navidad`: quien es nuevo crea su nombre y su personaje, y de ahí va directo a la villa. Comprobado leyéndolo de la imagen terminada, también reducida. **Compartilo cuando esta versión ya esté en `main`**: antes, el código abre la portada.
- **Reel vertical** (1080 × 1920, 30 fps, 34 s), sin código: la función completa grabada dentro del juego, con su música y sus campanas, y el enlace al final. El video no va en el repositorio.
- **La música**: «Hacia Belén va una burra», popular andaluza, en arreglo propio para la banda de la villa (`audio.json → villa.songs.burra`) a partir de una partitura coral.
- **Cómo se repite**: `tools/nacimiento/grabar.mjs` graba los cuadros, `montar.mjs` pone la música y el cierre, y `afiche.mjs` hace la imagen con un cuadro de `tools/shot-nativity.mjs`.
- No salen el estero, las lanchas ni el Tren al Puerto.
