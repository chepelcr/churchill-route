# Parque Mora y Cañas

Reel vertical de 36 s, grabado dentro del juego en una sola toma: la vista de siempre, la caída a 3D, el dron por el
parque y la vuelta a la vista del juego. Reemplaza al carrusel de fotos `instagram-06` del sitio de publicaciones.

## Texto (Facebook e Instagram)

```text
🏍️ Entrá al Parque Mora y Cañas como nunca lo habías visto.

La moto llega por la Avenida 1, entra al parque y la cámara despega en 3D: pasa junto al tanque, con sus portones de hierro y su cúpula, y saluda a los bustos de Mora y Cañas y al monumento de 1918. En la Avenida 3 se topa de frente con un tuktuk que viene por detrás del Antiguo Palacio Municipal, y sube por el Palacio —sus pisos escalonados, sus franjas celestes y su cerca— mientras una bici vuelve a entrar al parque por la diagonal de los bustos.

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
- **Revisión del juego grabada**: `1ffbf44bab56786b4230dd0de4fff888456a22a0` (anotada en `juego.json` del proyecto).
- **Cómo se hizo**: el vehículo sigue una ruta por calle y adoquín del parque (`captura/ruta.py`), comprobada contra la
  superficie del juego, y cambia de moto a tuktuk y de tuktuk a bici sólo cuando sale del cuadro del dron (`swaps`); la cámara es el dron del juego (`src/game/drone.js`) con su piloto automático, que despega desde la pose
  equivalente a la vista del juego y vuelve a ella; la escena 3D sale de los mismos pintores del lienzo
  (`src/render/sink3d.js`). Cada cuadro se pinta a mano desde el reloj de la toma, así que es reproducible.
- **Música**: la emisora 8-bit del juego (140 BPM), mezclada a 36 s con fundido de salida.
