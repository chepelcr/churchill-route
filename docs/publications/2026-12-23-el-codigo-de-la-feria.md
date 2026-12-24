# El código que te lleva a la feria

## Texto (Facebook e Instagram)

```text
📲 Escaneás el código y ya estás en la feria del Paseo.

Sin descargar nada: se abre en el navegador, la cámara baja desde el cielo y caés a la par de la tarima de DJ Urtech. 🎧

🎟️ Entrás con un pase gratis para cada juego. Se gasta al montarte, así que escogé bien por cuál empezás: ¿la montaña rusa, la Tuca Loca o el teleférico?

Pasáselo a quien se monta en todo. 😎

🎮 churchill.jcampos.dev (enlace en el perfil)

#LaRutaDelChurchill #Puntarenas #PaseoDeLosTuristas #CostaRica #Videojuegos
```

## La pieza

- **Reel vertical** (1080 × 1920, 30 fps, 23 s): el código QR se desvanece en una ventana del navegador, la ventana se abre a pantalla completa y adentro ya está el juego: la invitación, la carga y la bajada a la feria. Cierra con el código otra vez, que se puede escanear desde el video.
- **Todo lo de adentro del navegador es el juego**, con su interfaz, grabado por la misma dirección del código (`/?qr=urtech`).
- **La música** es «Zinc caliente», del set de DJ Urtech; el golpe cae cuando la cámara empieza a bajar.
- **Cómo se repite**: `node tools/feria-reel/entrada-qr.mjs <carpeta>` contra `vite preview` graba la entrada, `tools/render-dj.mjs` saca la música con `QR_MIX` (`tools/feria-reel/plan.js`) y `node tools/feria-reel/montar-qr.mjs <carpeta> <fondo.jpg> <musica.wav> <salida.mp4>` monta el video y su copia liviana.
- **Compartilo cuando esta versión del juego ya esté en `main`**: antes, el código abre la portada.
- El video no va en el repositorio.
