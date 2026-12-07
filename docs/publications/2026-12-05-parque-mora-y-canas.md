# Parque Mora y Cañas

Reel vertical de 45 s, grabado dentro del juego en una sola toma y todo en 3D: la vista del juego desde arriba con la
moto entrando al parque, el dron por el parque —el tanque, el piso, la pasada lenta por los bustos, el tuktuk en la
Avenida 3, la subida despacio por detrás del Palacio, todo el parque desde atrás— y la vuelta a la vista de arriba,
centrada en el tanque, hasta ver la cuadra entera. Reemplaza al carrusel de fotos `instagram-06` del sitio de
publicaciones.

## Texto (Facebook e Instagram)

```text
🌳 El Parque Mora y Cañas: si sos de Puntarenas, lo conocés.

Está en el centro del puerto, con el tanque y sus murales, los bustos de Juan Rafael Mora y José María Cañas, héroes de la Campaña Nacional de 1856, y el Antiguo Palacio Municipal al lado. Ahora también está en La Ruta del Churchill, en 3D, para recorrerlo en moto, en tuktuk o en bici.

💛 ¿Qué recuerdo te trae? Etiquetá a alguien que se sentaba en sus bancas.

🎮 Jugá en churchill.jcampos.dev (enlace en el perfil).

#LaRutaDelChurchill #Puntarenas #ParqueMoraYCañas #CostaRica
```

## La pieza

- **Dónde está**: el proyecto editable vive en Churchill Tráiler, `publicaciones/parque-mora-y-canas/reel/`
  (rama `ccr-0c515e92-vcvcph` de chepelcr/churchill-trailer): montaje en Remotion (`src/index.jsx`), coreografía
  de la moto y plan de vuelo del dron (`captura/`), música, y las tomas y el MP4 terminado partidos en
  `publicaciones/entregables/`.
- **Revisión del juego grabada**: `04201ac428949486198a73e653c18f1121f5e7dc` (anotada en `juego.json` del proyecto).
- **Cómo se hizo**: el vehículo sigue una ruta por calle y adoquín del parque (`captura/ruta.py`), comprobada contra la
  superficie del juego, y cambia de moto a tuktuk y de tuktuk a bici sólo cuando sale del cuadro del dron (`swaps`); la
  cámara es el dron del juego (`src/game/drone.js`) con su piloto automático, que sigue un plan escrito por
  `captura/vuelo.py` con velocidades que el dron puede cumplir. El juego corre con el mundo en 3D (`?render=3d`), así que
  el dron despega de la vista de arriba del juego y vuelve a ella sin fundido: arranca más abajo (`droneStart`) y el paso
  del director lleva la cámara de una pose a la otra, girando; al final, la vista de arriba sube sobre el tanque y gira
  hasta dejar el norte arriba. La escena 3D sale de los mismos pintores del lienzo (`src/render/sink3d.js`). Cada cuadro
  se pinta a mano desde el reloj de la toma, así que es reproducible.
- **Música**: la emisora 8-bit del juego (140 BPM), mezclada a 45,3 s con fundido de salida; el reel la funde otra vez
  a los 44,7 s, y el cierre de la casa entra como una ola sobre la toma, sin un cuadro vacío entre las dos.
