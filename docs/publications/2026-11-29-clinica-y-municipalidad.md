# La Municipalidad y la Clínica San Rafael

Reel de dos cuadras de Puntarenas, grabado dentro del juego en una sola toma después de la intro.

## Texto (Facebook e Instagram)

```text
🏍️ Si sos del puerto, estas dos cuadras te van a sonar.

La Municipalidad de Puntarenas y la Clínica San Rafael llegan a La Ruta del Churchill. ¿Cuál reconociste primero?

👀 Fijate en el túnel. Ahí se asoma el 3D que vamos a empezar a pulir.

💛 Dale like si alguna vez pasaste por ahí y compartí este reel con alguien que se sabe Puntarenas de memoria.

🎮 Jugá en churchill.jcampos.dev (enlace en el perfil).

#LaRutaDelChurchill #Puntarenas #CostaRica
```

## Guion de 31,3 segundos

| Tiempo | Imagen y audio |
| --- | --- |
| 00:00–00:04.33 | Intro original de «Cómo entrar y recorrer» con la marca de Pacific Code Labs y el barco de carga. |
| 00:04.33–00:10.17 | La moto gira desde Calle 11 y entra al túnel. La cámara baja de la cenital a una vista detrás de la moto y vuelve a subir al salir a Avenida 2. Suena la música de bits de la mañana. |
| 00:10.17–00:21.23 | La misma toma sigue por Avenida 2, Calle 13, el Paseo y de nuevo Avenida 2. El cielo pasa por el atardecer y el tecno entra al encenderse el alumbrado. |
| 00:21.23–00:28.27 | Vuelta nocturna por Calle 11 detrás de la Municipalidad, Avenida Centenario y Calle 9 frente a la Municipalidad y la Clínica. |
| 00:28.27–00:31.33 | La moto llega al giro hacia la izquierda en el Paseo. La ola de «Documentando El Cocal» entra mientras la moto sigue avanzando y revela «Nos vemos en el puerto». |

## Fuentes

- La composición [ClinicaMunicipalidad30](source/2026-11-29-clinica-y-municipalidad/reel-30.jsx) combina los primeros 130 cuadros de «Cómo entrar y recorrer» con 770 cuadros de una sola captura del juego. El cierre de 92 cuadros empieza sobre el giro y cubre la pantalla antes de que termine la captura.
- La [captura](source/capture-clinica-municipalidad.mjs) usa la toma `recorrido-continuo` en Vite local. Agregá `--check` como cuarto argumento para verificar la calzada, el orden de los cruces y la hora de encendido de las luces sin exportar imágenes.
- En el proyecto de Remotion, guardá `intro-recorrer.mp4` y `recorrido-continuo.mp4` en `public/video/reel-30/`. La intro conserva sus primeros 130 cuadros y su propio audio. Extraé el audio de los segundos 31,10 a 36 de `Reel_El_Cocal_Documental.mp4` a `public/musica/cierre-cocal-completo.wav`. La composición toma los temas de `public/musica/radio-8bit.m4a` y `public/musica/techno.wav`.
