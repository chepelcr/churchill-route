# La Municipalidad y la Clínica San Rafael

Reel de dos cuadras de Puntarenas, grabado dentro del juego en una sola toma después de la intro.

## Texto (Facebook e Instagram)

```text
🏍️ De la mañana a la noche, una sola vuelta por el puerto.

En el próximo recorrido de La Ruta del Churchill, la moto baja desde Calle 11 por el túnel que imaginamos bajo la Municipalidad, en el antiguo OIJ. Sale a Avenida 2 y cruza los tres portones corredizos de la Clínica San Rafael.

Con las luces encendidas, seguimos por detrás de la Municipalidad y volvemos por Calle 9, frente a las dos fachadas. La radio pasa de música de bits a tecno y cerramos junto al Paseo con el sonido de las olas.

¿Cuál parte del recorrido reconociste primero? 👇

Recorré el puerto en churchill.jcampos.dev (enlace en el perfil).

#LaRutaDelChurchill #Puntarenas #PuertoDePuntarenas #CostaRica #HechoEnCostaRica
```

## Guion de 30 segundos

| Tiempo | Imagen y audio |
| --- | --- |
| 00:00–00:04.33 | Intro original de «Cómo entrar y recorrer» con la marca de Pacific Code Labs y el barco de carga. |
| 00:04.33–00:10.17 | La moto gira desde Calle 11 y entra al túnel. La cámara baja de la cenital a una vista detrás de la moto y vuelve a subir al salir a Avenida 2. Suena la música de bits de la mañana. |
| 00:10.17–00:21.23 | La misma toma sigue por Avenida 2, Calle 13, el Paseo y de nuevo Avenida 2. El cielo pasa por el atardecer y el tecno entra al encenderse el alumbrado. |
| 00:21.23–00:27.20 | Vuelta nocturna por Calle 11 detrás de la Municipalidad, Avenida Centenario y Calle 9 frente a la Municipalidad y la Clínica. |
| 00:27.20–00:30 | La moto dobla al Paseo y la cámara abre hacia la costa. Entra la ola animada de «Cómo entrar y recorrer» junto con su oleaje original. |

## Fuentes

- La composición [ClinicaMunicipalidad30](source/2026-11-29-clinica-y-municipalidad/reel-30.jsx) combina los primeros 130 cuadros de «Cómo entrar y recorrer» con 770 cuadros de una sola captura del juego.
- La [captura](source/capture-clinica-municipalidad.mjs) usa la toma `recorrido-continuo` en Vite local. Agregá `--check` como cuarto argumento para verificar la calzada, el orden de los cruces y la hora de encendido de las luces sin exportar imágenes.
- En el proyecto de Remotion, guardá `intro-recorrer.mp4` y `recorrido-continuo.mp4` en `public/video/reel-30/`. La intro conserva sus primeros 130 cuadros y su propio audio. Guardá los últimos 2,8 s de `public/radio.m4a` del Reel 03 como `public/musica/olas-recorrer.wav`. La composición toma los temas de `public/musica/radio-8bit.m4a` y `public/musica/techno.wav`.
