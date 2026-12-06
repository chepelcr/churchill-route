# Parque Mora y Cañas

Reel vertical de 35 s, grabado dentro del juego en una sola toma y todo en 3D: la vista del juego desde arriba, el dron
por el parque —el tanque, el piso, la pasada lenta por los bustos, el tuktuk en la Avenida 3, el Palacio— y la vuelta a
la vista de arriba. Reemplaza al carrusel de fotos `instagram-06` del sitio de publicaciones.

## Texto (Facebook e Instagram)

```text
🏍️ Entrá al Parque Mora y Cañas como nunca lo habías visto.

Desde arriba, la moto llega por la Avenida 1 y la cámara baja en 3D, en una sola toma: rodea el tanque, con sus portones de hierro y su cúpula, mira el adoquín del piso y pasa despacio frente a los bustos de Cañas y de Mora y al monumento de 1918. En la Avenida 3 se cruza con un tuktuk que sale de detrás del Antiguo Palacio Municipal, gira hacia el Palacio —sus pisos escalonados, sus franjas celestes y su cerca— y sube hasta ver el parque entero desde arriba.

👀 Es el mundo de La Ruta del Churchill en 3D, grabado dentro del juego. La moto, el tuktuk y la bici los podés manejar.

💛 Etiquetá a alguien que se sentaba en las bancas del parque.

🎮 Jugá en churchill.jcampos.dev (enlace en el perfil).

#LaRutaDelChurchill #Puntarenas #ParqueMoraYCañas #CostaRica
```

## La pieza

- **Dónde está**: el proyecto editable vive en Churchill Tráiler, `publicaciones/parque-mora-y-canas/reel/`
  (rama `ccr-0c515e92-vcvcph` de chepelcr/churchill-trailer): montaje en Remotion (`src/index.jsx`), coreografía
  de la moto y plan de vuelo del dron (`captura/`), música, y las tomas y el MP4 terminado partidos en
  `publicaciones/entregables/`.
- **Revisión del juego grabada**: `a5fe25234da5221c629357c8740d72091207717c` (anotada en `juego.json` del proyecto).
- **Cómo se hizo**: el vehículo sigue una ruta por calle y adoquín del parque (`captura/ruta.py`), comprobada contra la
  superficie del juego, y cambia de moto a tuktuk y de tuktuk a bici sólo cuando sale del cuadro del dron (`swaps`); la
  cámara es el dron del juego (`src/game/drone.js`) con su piloto automático, que sigue un plan escrito por
  `captura/vuelo.py` con velocidades que el dron puede cumplir. El juego corre con el mundo en 3D (`?render=3d`), así que
  el dron despega de la vista de arriba del juego y vuelve a ella sin fundido; la escena 3D sale de los mismos pintores
  del lienzo (`src/render/sink3d.js`). Cada cuadro se pinta a mano desde el reloj de la toma, así que es reproducible.
- **Música**: la emisora 8-bit del juego (140 BPM), mezclada a 36 s con fundido de salida; el reel la funde otra vez
  a los 35 s, y el cierre de la casa entra como una ola sobre la toma, sin un cuadro vacío entre las dos.
