# Parque Mora y Cañas

Reel vertical de 36 s, grabado dentro del juego en una sola toma: la vista de siempre, la caída a 3D, el dron por el
parque y la vuelta a la vista del juego. Reemplaza al carrusel de fotos `instagram-06` del sitio de publicaciones.

## Texto (Facebook e Instagram)

```text
🏍️ Entrá al Parque Mora y Cañas como nunca lo habías visto.

La moto llega por Avenida 1, entra al parque y la cámara despega en 3D: pasa junto al tanque, con sus portones de hierro y su cúpula, saluda a los bustos de Mora y Cañas y al monumento de 1918, gira hacia el Antiguo Palacio Municipal… y se topa de frente con la moto que baja por la diagonal. Al final la moto se va por la salida en diagonal, junto a los bustos, hacia la Avenida 3.

👀 Es el mundo de La Ruta del Churchill en 3D, grabado dentro del juego.

💛 Etiquetá a alguien que se sentaba en las bancas del parque.

🎮 Jugá en churchill.jcampos.dev (enlace en el perfil).

#LaRutaDelChurchill #Puntarenas #ParqueMoraYCañas #CostaRica
```

## La pieza

- **Dónde está**: el proyecto editable vive en Churchill Tráiler, `publicaciones/parque-mora-y-canas/reel/`
  (rama `ccr-0c515e92-vcvcph` de chepelcr/churchill-trailer): montaje en Remotion (`src/index.jsx`), coreografía
  de la moto y plan de vuelo del dron (`captura/`), música, y las tomas y el MP4 terminado partidos en
  `publicaciones/entregables/`.
- **Revisión del juego grabada**: `7cf3e98cc405cbdbea4fc287fb2236c71de40311` (anotada en `juego.json` del proyecto).
- **Cómo se hizo**: la moto sigue una ruta por calle y adoquín del parque, comprobada contra la superficie del
  juego; la cámara es el dron del juego (`src/game/drone.js`) con su piloto automático, que despega desde la pose
  equivalente a la vista del juego y vuelve a ella; la escena 3D sale de los mismos pintores del lienzo
  (`src/render/sink3d.js`). Cada cuadro se pinta a mano desde el reloj de la toma, así que es reproducible.
- **Música**: la emisora 8-bit del juego (140 BPM), mezclada a 36 s con fundido de salida.
